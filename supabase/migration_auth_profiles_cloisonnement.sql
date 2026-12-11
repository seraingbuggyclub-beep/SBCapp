-- ==============================================================================
-- Migration Lot 1 : Cloisonnement des Rôles, Validation Humaine & RPC Buvette
-- Date : 2026-12-11
-- Seraing Buggy Club (ASBL)
-- ==============================================================================

-- 1. S'assurer que les valeurs de rôle attendues existent dans public.sbc_role
DO $$
BEGIN
    ALTER TYPE public.sbc_role ADD VALUE IF NOT EXISTS 'member';
    ALTER TYPE public.sbc_role ADD VALUE IF NOT EXISTS 'daily_member';
    ALTER TYPE public.sbc_role ADD VALUE IF NOT EXISTS 'visitor';
    ALTER TYPE public.sbc_role ADD VALUE IF NOT EXISTS 'referent';
    ALTER TYPE public.sbc_role ADD VALUE IF NOT EXISTS 'admin';
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN undefined_object THEN null;
END $$;

-- 2. Ajout de buvette_status sur public.sbc_members & assainissement des données
ALTER TABLE public.sbc_members
    ADD COLUMN IF NOT EXISTS buvette_status text NOT NULL DEFAULT 'pending'
    CHECK (buvette_status IN ('pending', 'active', 'suspended'));

-- Activer la buvette pour les membres annuels/staff déjà payés
UPDATE public.sbc_members
SET buvette_status = 'active'
WHERE role::text IN ('member', 'referent', 'admin')
  AND payment_status = 'paid';

-- Révoquer l'auto-validation 'paid' des comptes visitor / daily_member sans cotisation annuelle payée
UPDATE public.sbc_members m
SET payment_status = 'pending'
WHERE m.role::text IN ('visitor', 'daily_member')
  AND m.payment_status = 'paid'
  AND NOT EXISTS (
      SELECT 1
      FROM public.membership_payments mp
      WHERE mp.user_id = m.id
        AND mp.status = 'paid'
        AND mp.year = EXTRACT(YEAR FROM CURRENT_DATE)::integer
  );

-- 3. Ajout du suivi de paiement & validation humaine sur public.sbc_event_registrations
ALTER TABLE public.sbc_event_registrations
    ADD COLUMN IF NOT EXISTS amount_due numeric(10, 2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS payment_status text NOT NULL DEFAULT 'pending'
        CHECK (payment_status IN ('pending', 'paid', 'cancelled')),
    ADD COLUMN IF NOT EXISTS payment_method text
        CHECK (payment_method IN ('virement', 'cash', 'autre')),
    ADD COLUMN IF NOT EXISTS validated_by uuid REFERENCES public.sbc_members(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS validated_at timestamptz;

-- Rétrocompatibilité des inscriptions existantes déjà réglées
UPDATE public.sbc_event_registrations
SET amount_due = total_paid,
    payment_status = 'paid'
WHERE total_paid > 0
  AND payment_status = 'pending';

CREATE INDEX IF NOT EXISTS idx_event_registrations_payment_status
    ON public.sbc_event_registrations(event_id, payment_status);

-- 4. Durcissement du trigger sbc_protect_sensitive_member_columns (INSERT & UPDATE)
CREATE OR REPLACE FUNCTION public.sbc_protect_sensitive_member_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    -- Autoriser les opérations système (service_role / RPC SECURITY DEFINER) et les admins
    IF auth.uid() IS NULL OR public.is_sbc_admin() THEN
        RETURN NEW;
    END IF;

    IF TG_OP = 'INSERT' THEN
        IF NEW.role::text NOT IN ('member', 'daily_member', 'visitor') THEN
            RAISE EXCEPTION 'Accès refusé : rôle non autorisé à l''inscription.';
        END IF;

        -- Forcer les statuts et soldes initiaux côté base (aucune auto-validation possible)
        NEW.payment_status := 'pending';
        NEW.buvette_status := 'pending';
        NEW.wallet_balance := 0.00;
        NEW.tab_balance := 0.00;
        NEW.permissions := NULL;
        RETURN NEW;
    END IF;

    IF TG_OP = 'UPDATE' THEN
        IF NEW.role IS DISTINCT FROM OLD.role
           OR NEW.permissions IS DISTINCT FROM OLD.permissions
           OR NEW.referent_permissions IS DISTINCT FROM OLD.referent_permissions
           OR NEW.payment_status IS DISTINCT FROM OLD.payment_status
           OR NEW.buvette_status IS DISTINCT FROM OLD.buvette_status
           OR NEW.wallet_balance IS DISTINCT FROM OLD.wallet_balance
           OR NEW.tab_balance IS DISTINCT FROM OLD.tab_balance THEN
            RAISE EXCEPTION 'Accès refusé : modification des rôles, statuts ou soldes réservée aux administrateurs.';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sbc_protect_sensitive_member_columns ON public.sbc_members;
CREATE TRIGGER trg_sbc_protect_sensitive_member_columns
BEFORE INSERT OR UPDATE ON public.sbc_members
FOR EACH ROW
EXECUTE FUNCTION public.sbc_protect_sensitive_member_columns();

-- 5. Restriction du code cadenas aux membres annuels payés, référents et admins
CREATE OR REPLACE FUNCTION public.get_club_lock_code()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_uid uuid := auth.uid();
    v_authorized boolean := false;
    v_lock_code text;
BEGIN
    IF v_uid IS NULL THEN
        RETURN NULL;
    END IF;

    SELECT EXISTS (
        SELECT 1
        FROM public.sbc_members m
        WHERE m.id = v_uid
          AND (
              m.role::text IN ('admin', 'referent')
              OR (m.role::text = 'member' AND m.payment_status = 'paid')
          )
    ) INTO v_authorized;

    IF NOT v_authorized THEN
        RETURN NULL;
    END IF;

    SELECT c.lock_code
    INTO v_lock_code
    FROM public.sbc_club_config c
    LIMIT 1;

    RETURN v_lock_code;
END;
$$;

REVOKE ALL ON FUNCTION public.get_club_lock_code() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_club_lock_code() TO authenticated;

-- 6. RLS sbc_presence : règle piste normale vs jour de course
DROP POLICY IF EXISTS "Insertion de presence pour les membres payants" ON public.sbc_presence;
DROP POLICY IF EXISTS "Insertion de presence selon role et jour de course" ON public.sbc_presence;

CREATE POLICY "Insertion de presence selon role et jour de course"
ON public.sbc_presence
FOR INSERT
TO authenticated
WITH CHECK (
    auth.uid() = member_id
    AND EXISTS (
        SELECT 1
        FROM public.sbc_members m
        WHERE m.id = auth.uid()
          AND (
              m.role::text IN ('admin', 'referent')
              OR (
                  CASE
                      WHEN EXISTS (
                          SELECT 1
                          FROM public.sbc_events e
                          WHERE e.event_date = CURRENT_DATE
                            AND e.status = 'open'
                            AND e.event_type IN ('sbc_race', 'belgian_championship')
                      ) THEN
                          m.role::text IN ('member', 'daily_member')
                          AND EXISTS (
                              SELECT 1
                              FROM public.sbc_event_registrations r
                              JOIN public.sbc_events e ON e.id = r.event_id
                              WHERE r.member_id = auth.uid()
                                AND e.event_date = CURRENT_DATE
                                AND e.status = 'open'
                                AND e.event_type IN ('sbc_race', 'belgian_championship')
                                AND r.payment_status <> 'cancelled'
                          )
                      ELSE
                          m.role::text = 'member'
                          AND m.payment_status = 'paid'
                  END
              )
          )
    )
);

-- 7. RLS sbc_event_registrations : bloquer 'visitor', encadrer INSERT / UPDATE
DROP POLICY IF EXISTS "Les membres peuvent s'inscrire aux evenements" ON public.sbc_event_registrations;
DROP POLICY IF EXISTS "Inscription aux evenements pour pilotes autorises" ON public.sbc_event_registrations;

CREATE POLICY "Inscription aux evenements pour pilotes autorises"
ON public.sbc_event_registrations
FOR INSERT
TO authenticated
WITH CHECK (
    auth.uid() = member_id
    AND EXISTS (
        SELECT 1
        FROM public.sbc_members m
        WHERE m.id = auth.uid()
          AND (
              m.role::text IN ('admin', 'referent', 'daily_member')
              OR (m.role::text = 'member' AND m.payment_status = 'paid')
          )
    )
    AND (
        public.is_sbc_admin()
        OR (payment_status = 'pending' AND validated_by IS NULL AND validated_at IS NULL)
    )
);

DROP POLICY IF EXISTS "Les pilotes peuvent modifier leur propre inscription" ON public.sbc_event_registrations;
CREATE POLICY "Les pilotes peuvent modifier leur propre inscription"
ON public.sbc_event_registrations
FOR UPDATE
TO authenticated
USING (
    public.is_sbc_admin()
    OR (auth.uid() = member_id AND payment_status = 'pending')
)
WITH CHECK (
    public.is_sbc_admin()
    OR (
        auth.uid() = member_id
        AND payment_status = 'pending'
        AND validated_by IS NULL
        AND validated_at IS NULL
    )
);

-- 8. RPC atomique Buvette Self-Service (zéro découvert pour daily_member & visitor)
CREATE OR REPLACE FUNCTION public.submit_bar_self_service_order(p_items jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_uid uuid := auth.uid();
    v_member record;
    v_item_input jsonb;
    v_item_id uuid;
    v_qty integer;
    v_db_item record;
    v_total numeric(10, 2) := 0.00;
    v_new_balance numeric(10, 2);
    v_order_id uuid;
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Authentification requise.';
    END IF;

    IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
        RAISE EXCEPTION 'Le panier est vide.';
    END IF;

    SELECT id, role::text AS role_text, payment_status, buvette_status, wallet_balance
    INTO v_member
    FROM public.sbc_members
    WHERE id = v_uid
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Compte membre introuvable.';
    END IF;

    IF NOT (
        v_member.role_text IN ('admin', 'referent')
        OR (v_member.role_text = 'member' AND v_member.payment_status = 'paid')
        OR (v_member.role_text IN ('daily_member', 'visitor') AND v_member.buvette_status = 'active')
    ) THEN
        RAISE EXCEPTION 'Compte buvette en attente de validation par un administrateur.';
    END IF;

    -- Calcul du total et contrôle des stocks
    FOR v_item_input IN SELECT * FROM jsonb_array_elements(p_items)
    LOOP
        v_item_id := (v_item_input->>'item_id')::uuid;
        v_qty := (v_item_input->>'quantity')::integer;

        IF v_item_id IS NULL OR v_qty IS NULL OR v_qty <= 0 THEN
            RAISE EXCEPTION 'Article ou quantité invalide.';
        END IF;

        SELECT id, name, selling_price, cost_price, stock_quantity, is_active
        INTO v_db_item
        FROM public.bar_items
        WHERE id = v_item_id
        FOR UPDATE;

        IF NOT FOUND OR NOT v_db_item.is_active THEN
            RAISE EXCEPTION 'Article indisponible.';
        END IF;

        IF v_db_item.stock_quantity < v_qty THEN
            RAISE EXCEPTION 'Stock insuffisant pour %.', v_db_item.name;
        END IF;

        v_total := v_total + (v_db_item.selling_price * v_qty);
    END LOOP;

    -- Règle zéro découvert pour daily_member et visitor
    IF v_member.role_text IN ('daily_member', 'visitor')
       AND COALESCE(v_member.wallet_balance, 0.00) < v_total THEN
        RAISE EXCEPTION 'Solde insuffisant. Recharge requise avant commande.';
    END IF;

    v_new_balance := ROUND(COALESCE(v_member.wallet_balance, 0.00) - v_total, 2);

    UPDATE public.sbc_members
    SET wallet_balance = v_new_balance,
        updated_at = now()
    WHERE id = v_uid;

    INSERT INTO public.bar_orders (buyer_id, channel, total_amount, payment_method, payment_status)
    VALUES (v_uid, 'SELF_SERVICE', v_total, 'WALLET', 'PAID')
    RETURNING id INTO v_order_id;

    -- Insertion des lignes, mouvements de stock et décrémentation
    FOR v_item_input IN SELECT * FROM jsonb_array_elements(p_items)
    LOOP
        v_item_id := (v_item_input->>'item_id')::uuid;
        v_qty := (v_item_input->>'quantity')::integer;

        SELECT id, selling_price, cost_price, stock_quantity
        INTO v_db_item
        FROM public.bar_items
        WHERE id = v_item_id;

        INSERT INTO public.bar_order_items (order_id, item_id, quantity, unit_price, total_price)
        VALUES (v_order_id, v_item_id, v_qty, v_db_item.selling_price, v_db_item.selling_price * v_qty);

        UPDATE public.bar_items
        SET stock_quantity = GREATEST(0, v_db_item.stock_quantity - v_qty),
            updated_at = now()
        WHERE id = v_item_id;

        INSERT INTO public.bar_stock_movements (item_id, type, quantity, cost_price_at_time, reason)
        VALUES (v_item_id, 'SALE_SELF', -v_qty, v_db_item.cost_price, 'Frigo Libre-service #' || LEFT(v_order_id::text, 8));
    END LOOP;

    RETURN jsonb_build_object(
        'order_id', v_order_id,
        'total_amount', v_total,
        'new_balance', v_new_balance
    );
END;
$$;

REVOKE ALL ON FUNCTION public.submit_bar_self_service_order(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_bar_self_service_order(jsonb) TO authenticated;
