-- ==============================================================================
-- Migration : Multi-caisses Buvette (5 caisses), Stocks, Dérives & Ponctions
-- Seraing Buggy Club (ASBL) — Script idempotent
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Table des 5 caisses espèces (1 Admin + 4 Référents aux noms éditables)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.bar_registers (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    code text NOT NULL UNIQUE CHECK (code IN ('ADMIN', 'REF_1', 'REF_2', 'REF_3', 'REF_4')),
    name text NOT NULL,
    is_admin_register boolean NOT NULL DEFAULT false,
    current_float numeric(10, 2) NOT NULL DEFAULT 0.00,
    is_active boolean NOT NULL DEFAULT true,
    updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.bar_registers (code, name, is_admin_register)
VALUES
    ('ADMIN', 'Caisse Administrateurs', true),
    ('REF_1', 'Caisse Référent 1', false),
    ('REF_2', 'Caisse Référent 2', false),
    ('REF_3', 'Caisse Référent 3', false),
    ('REF_4', 'Caisse Référent 4', false)
ON CONFLICT (code) DO NOTHING;

-- Attribution d'une caisse précise sur sbc_members
ALTER TABLE public.sbc_members
    ADD COLUMN IF NOT EXISTS assigned_register_id uuid NULL
    REFERENCES public.bar_registers(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_sbc_members_assigned_register
    ON public.sbc_members(assigned_register_id)
    WHERE assigned_register_id IS NOT NULL;

-- Helper RLS sans récursion : caisse assignée de l'utilisateur connecté
CREATE OR REPLACE FUNCTION public.sbc_my_assigned_register_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT assigned_register_id
    FROM public.sbc_members
    WHERE id = auth.uid()
    LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.sbc_my_assigned_register_id() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sbc_my_assigned_register_id() TO authenticated;

-- ------------------------------------------------------------------------------
-- 2. Colonnes register_id & backfill sans casse vers la caisse ADMIN
-- ------------------------------------------------------------------------------
ALTER TABLE public.bar_sessions
    ADD COLUMN IF NOT EXISTS register_id uuid NULL REFERENCES public.bar_registers(id) ON DELETE RESTRICT;
ALTER TABLE public.bar_orders
    ADD COLUMN IF NOT EXISTS register_id uuid NULL REFERENCES public.bar_registers(id) ON DELETE SET NULL;
ALTER TABLE public.bar_account_movements
    ADD COLUMN IF NOT EXISTS register_id uuid NULL REFERENCES public.bar_registers(id) ON DELETE SET NULL;
ALTER TABLE public.bar_stock_movements
    ADD COLUMN IF NOT EXISTS register_id uuid NULL REFERENCES public.bar_registers(id) ON DELETE SET NULL;
ALTER TABLE public.accounting_transactions
    ADD COLUMN IF NOT EXISTS register_id uuid NULL REFERENCES public.bar_registers(id) ON DELETE SET NULL;

DO $$
DECLARE
    v_admin_reg_id uuid;
BEGIN
    SELECT id INTO v_admin_reg_id FROM public.bar_registers WHERE code = 'ADMIN' LIMIT 1;

    UPDATE public.bar_sessions SET register_id = v_admin_reg_id WHERE register_id IS NULL;
    UPDATE public.bar_orders SET register_id = v_admin_reg_id WHERE register_id IS NULL AND channel = 'POS';
    UPDATE public.bar_account_movements SET register_id = v_admin_reg_id WHERE register_id IS NULL;
    UPDATE public.bar_stock_movements
        SET register_id = v_admin_reg_id
        WHERE register_id IS NULL AND type IN ('SALE_POS', 'LOSS');
    UPDATE public.accounting_transactions
        SET register_id = v_admin_reg_id
        WHERE register_id IS NULL AND source_type = 'BAR_SESSION';
END $$;

ALTER TABLE public.bar_sessions ALTER COLUMN register_id SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_bar_sessions_one_open_per_register
    ON public.bar_sessions(register_id)
    WHERE status = 'OPEN';

CREATE INDEX IF NOT EXISTS idx_bar_sessions_register ON public.bar_sessions(register_id);
CREATE INDEX IF NOT EXISTS idx_bar_orders_register ON public.bar_orders(register_id);
CREATE INDEX IF NOT EXISTS idx_bar_account_movements_register ON public.bar_account_movements(register_id);
CREATE INDEX IF NOT EXISTS idx_bar_stock_movements_register ON public.bar_stock_movements(register_id);
CREATE INDEX IF NOT EXISTS idx_accounting_transactions_register ON public.accounting_transactions(register_id);

-- ------------------------------------------------------------------------------
-- 3. Mouvements espèces par caisse (fond de caisse, ponctions banque, ajustements)
--    Anti-litige : compté à 2 avec témoin référent ou admin seul
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.bar_register_cash_movements (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    register_id uuid NOT NULL REFERENCES public.bar_registers(id) ON DELETE RESTRICT,
    session_id uuid NULL REFERENCES public.bar_sessions(id) ON DELETE SET NULL,
    type text NOT NULL CHECK (type IN ('FLOAT_IN', 'SKIM_OUT', 'ADJUSTMENT')),
    amount numeric(10, 2) NOT NULL CHECK (amount > 0),
    counted_with_referent boolean NOT NULL DEFAULT false,
    witness_member_id uuid NULL REFERENCES public.sbc_members(id) ON DELETE SET NULL,
    note text,
    accounting_transaction_id uuid NULL REFERENCES public.accounting_transactions(id) ON DELETE SET NULL,
    created_by uuid NULL REFERENCES public.sbc_members(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_bar_reg_cash_mvts_register
    ON public.bar_register_cash_movements(register_id, created_at DESC);

-- Réconciliation initiale : reporter cash_book_openings.opening_balance vers ADMIN
-- uniquement s'il n'existe pas encore de mouvement FLOAT_IN sur la caisse ADMIN.
DO $$
DECLARE
    v_admin_reg_id uuid;
    v_opening numeric(10, 2) := 0;
BEGIN
    SELECT id INTO v_admin_reg_id FROM public.bar_registers WHERE code = 'ADMIN' LIMIT 1;

    SELECT COALESCE(opening_balance, 0) INTO v_opening
    FROM public.cash_book_openings
    WHERE year = EXTRACT(YEAR FROM CURRENT_DATE)::integer;

    IF v_opening > 0 AND NOT EXISTS (
        SELECT 1 FROM public.bar_register_cash_movements WHERE register_id = v_admin_reg_id
    ) THEN
        INSERT INTO public.bar_register_cash_movements (
            register_id, type, amount, counted_with_referent, note
        ) VALUES (
            v_admin_reg_id,
            'FLOAT_IN',
            v_opening,
            false,
            'Reprise solde ouverture livre de caisse ' || EXTRACT(YEAR FROM CURRENT_DATE)::text
        );

        UPDATE public.bar_registers
        SET current_float = v_opening, updated_at = now()
        WHERE id = v_admin_reg_id;
    END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 4. Extension des types de mouvements stock + Audits de dérive boissons
-- ------------------------------------------------------------------------------
DO $$
DECLARE
    v_constraint_name text;
BEGIN
    FOR v_constraint_name IN
        SELECT c.conname
        FROM pg_constraint c
        JOIN pg_class t ON t.oid = c.conrelid
        JOIN pg_namespace n ON n.oid = t.relnamespace
        WHERE n.nspname = 'public'
          AND t.relname = 'bar_stock_movements'
          AND c.contype = 'c'
          AND pg_get_constraintdef(c.oid) ILIKE '%type%'
    LOOP
        EXECUTE format('ALTER TABLE public.bar_stock_movements DROP CONSTRAINT IF EXISTS %I', v_constraint_name);
    END LOOP;

    ALTER TABLE public.bar_stock_movements
        ADD CONSTRAINT bar_stock_movements_type_check
        CHECK (type IN ('ENTRY', 'SALE_POS', 'SALE_SELF', 'LOSS', 'ADJUSTMENT', 'STAFF_PACK', 'INVENTORY_DRIFT'));
END $$;

CREATE TABLE IF NOT EXISTS public.bar_stock_audits (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    register_id uuid NULL REFERENCES public.bar_registers(id) ON DELETE SET NULL,
    counted_by uuid NULL REFERENCES public.sbc_members(id) ON DELETE SET NULL,
    counted_at timestamptz NOT NULL DEFAULT now(),
    notes text
);

CREATE TABLE IF NOT EXISTS public.bar_stock_audit_lines (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    audit_id uuid NOT NULL REFERENCES public.bar_stock_audits(id) ON DELETE CASCADE,
    item_id uuid NOT NULL REFERENCES public.bar_items(id) ON DELETE CASCADE,
    theoretical_qty integer NOT NULL,
    counted_qty integer NOT NULL CHECK (counted_qty >= 0),
    drift_qty integer GENERATED ALWAYS AS (counted_qty - theoretical_qty) STORED,
    unit_cost numeric(10, 2) NOT NULL DEFAULT 0.00,
    unit_price numeric(10, 2) NOT NULL DEFAULT 0.00
);

CREATE INDEX IF NOT EXISTS idx_bar_stock_audit_lines_audit
    ON public.bar_stock_audit_lines(audit_id);

-- ------------------------------------------------------------------------------
-- 5. Désactivation du libre-service (RPC révoquée pour les membres)
-- ------------------------------------------------------------------------------
DO $$
BEGIN
    IF to_regprocedure('public.submit_bar_self_service_order(jsonb)') IS NOT NULL THEN
        EXECUTE 'REVOKE ALL ON FUNCTION public.submit_bar_self_service_order(jsonb) FROM PUBLIC, anon, authenticated';
    END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 6. RLS strict (cloisonnement admin vs référent par caisse assignée)
-- ------------------------------------------------------------------------------
ALTER TABLE public.bar_registers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bar_register_cash_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bar_stock_audits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bar_stock_audit_lines ENABLE ROW LEVEL SECURITY;

-- bar_registers
DROP POLICY IF EXISTS "Gestion caisses par admins" ON public.bar_registers;
CREATE POLICY "Gestion caisses par admins" ON public.bar_registers
    FOR ALL TO authenticated
    USING (public.is_sbc_admin()) WITH CHECK (public.is_sbc_admin());

DROP POLICY IF EXISTS "Lecture caisse assignee referent" ON public.bar_registers;
CREATE POLICY "Lecture caisse assignee referent" ON public.bar_registers
    FOR SELECT TO authenticated
    USING (id = public.sbc_my_assigned_register_id());

-- bar_register_cash_movements
DROP POLICY IF EXISTS "Gestion mouvements caisse par admins" ON public.bar_register_cash_movements;
CREATE POLICY "Gestion mouvements caisse par admins" ON public.bar_register_cash_movements
    FOR ALL TO authenticated
    USING (public.is_sbc_admin()) WITH CHECK (public.is_sbc_admin());

DROP POLICY IF EXISTS "Lecture mouvements caisse assignee referent" ON public.bar_register_cash_movements;
CREATE POLICY "Lecture mouvements caisse assignee referent" ON public.bar_register_cash_movements
    FOR SELECT TO authenticated
    USING (register_id = public.sbc_my_assigned_register_id());

-- bar_sessions
DROP POLICY IF EXISTS "Gestion sessions bar par les admins" ON public.bar_sessions;
CREATE POLICY "Gestion sessions bar par les admins" ON public.bar_sessions
    FOR ALL TO authenticated
    USING (public.is_sbc_admin()) WITH CHECK (public.is_sbc_admin());

DROP POLICY IF EXISTS "Lecture sessions caisse assignee referent" ON public.bar_sessions;
CREATE POLICY "Lecture sessions caisse assignee referent" ON public.bar_sessions
    FOR SELECT TO authenticated
    USING (register_id = public.sbc_my_assigned_register_id());

DROP POLICY IF EXISTS "Ouverture session caisse assignee referent" ON public.bar_sessions;
CREATE POLICY "Ouverture session caisse assignee referent" ON public.bar_sessions
    FOR INSERT TO authenticated
    WITH CHECK (
        register_id = public.sbc_my_assigned_register_id()
        AND opened_by = auth.uid()
        AND EXISTS (
            SELECT 1 FROM public.sbc_members m
            WHERE m.id = auth.uid() AND m.role::text = 'referent'
              AND (
                  COALESCE((m.referent_permissions->>'can_pos_bar')::boolean, false) = true
                  OR COALESCE((m.referent_permissions->>'can_manage_bar')::boolean, false) = true
              )
        )
    );

-- bar_orders
DROP POLICY IF EXISTS "Lecture commandes bar" ON public.bar_orders;
CREATE POLICY "Lecture commandes bar" ON public.bar_orders
    FOR SELECT TO authenticated
    USING (
        public.is_sbc_admin()
        OR buyer_id = auth.uid()
        OR register_id = public.sbc_my_assigned_register_id()
    );

DROP POLICY IF EXISTS "Création commandes bar" ON public.bar_orders;
CREATE POLICY "Création commandes bar" ON public.bar_orders
    FOR INSERT TO authenticated
    WITH CHECK (
        public.is_sbc_admin()
        OR (
            channel = 'POS'
            AND seller_id = auth.uid()
            AND register_id = public.sbc_my_assigned_register_id()
            AND EXISTS (
                SELECT 1 FROM public.sbc_members m
                WHERE m.id = auth.uid() AND m.role::text = 'referent'
                  AND (
                      COALESCE((m.referent_permissions->>'can_manage_bar')::boolean, false) = true
                      OR COALESCE((m.referent_permissions->>'can_pos_bar')::boolean, false) = true
                  )
            )
        )
    );

-- bar_order_items (correction du USING (true) / WITH CHECK (true))
DROP POLICY IF EXISTS "Lecture lignes commandes bar" ON public.bar_order_items;
DROP POLICY IF EXISTS "Insertion lignes commandes bar" ON public.bar_order_items;

CREATE POLICY "Lecture lignes commandes bar" ON public.bar_order_items
    FOR SELECT TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.bar_orders o
            WHERE o.id = bar_order_items.order_id
              AND (
                  public.is_sbc_admin()
                  OR o.buyer_id = auth.uid()
                  OR o.register_id = public.sbc_my_assigned_register_id()
              )
        )
    );

CREATE POLICY "Insertion lignes commandes bar" ON public.bar_order_items
    FOR INSERT TO authenticated
    WITH CHECK (
        public.is_sbc_admin()
        OR EXISTS (
            SELECT 1 FROM public.bar_orders o
            WHERE o.id = bar_order_items.order_id
              AND o.seller_id = auth.uid()
              AND o.register_id = public.sbc_my_assigned_register_id()
        )
    );

-- bar_account_movements
DROP POLICY IF EXISTS "Lecture mouvements comptes bar" ON public.bar_account_movements;
CREATE POLICY "Lecture mouvements comptes bar" ON public.bar_account_movements
    FOR SELECT TO authenticated
    USING (
        public.is_sbc_admin()
        OR member_id = auth.uid()
        OR register_id = public.sbc_my_assigned_register_id()
    );

DROP POLICY IF EXISTS "Insertion mouvements comptes bar" ON public.bar_account_movements;
CREATE POLICY "Insertion mouvements comptes bar" ON public.bar_account_movements
    FOR INSERT TO authenticated
    WITH CHECK (
        public.is_sbc_admin()
        OR (
            register_id = public.sbc_my_assigned_register_id()
            AND EXISTS (
                SELECT 1 FROM public.sbc_members m
                WHERE m.id = auth.uid() AND m.role::text = 'referent'
                  AND (
                      COALESCE((m.referent_permissions->>'can_manage_bar')::boolean, false) = true
                      OR COALESCE((m.referent_permissions->>'can_pos_bar')::boolean, false) = true
                  )
            )
        )
    );

-- bar_stock_movements
DROP POLICY IF EXISTS "Gestion mouvements stock bar par admins" ON public.bar_stock_movements;
CREATE POLICY "Gestion mouvements stock bar par admins" ON public.bar_stock_movements
    FOR ALL TO authenticated
    USING (public.is_sbc_admin()) WITH CHECK (public.is_sbc_admin());

DROP POLICY IF EXISTS "Lecture mouvements stock caisse assignee referent" ON public.bar_stock_movements;
CREATE POLICY "Lecture mouvements stock caisse assignee referent" ON public.bar_stock_movements
    FOR SELECT TO authenticated
    USING (register_id = public.sbc_my_assigned_register_id());

-- bar_stock_audits & lines
DROP POLICY IF EXISTS "Gestion audits stock par admins" ON public.bar_stock_audits;
CREATE POLICY "Gestion audits stock par admins" ON public.bar_stock_audits
    FOR ALL TO authenticated
    USING (public.is_sbc_admin()) WITH CHECK (public.is_sbc_admin());

DROP POLICY IF EXISTS "Lecture audits stock caisse assignee referent" ON public.bar_stock_audits;
CREATE POLICY "Lecture audits stock caisse assignee referent" ON public.bar_stock_audits
    FOR SELECT TO authenticated
    USING (register_id = public.sbc_my_assigned_register_id());

DROP POLICY IF EXISTS "Gestion lignes audits stock par admins" ON public.bar_stock_audit_lines;
CREATE POLICY "Gestion lignes audits stock par admins" ON public.bar_stock_audit_lines
    FOR ALL TO authenticated
    USING (public.is_sbc_admin()) WITH CHECK (public.is_sbc_admin());

DROP POLICY IF EXISTS "Lecture lignes audits stock caisse assignee referent" ON public.bar_stock_audit_lines;
CREATE POLICY "Lecture lignes audits stock caisse assignee referent" ON public.bar_stock_audit_lines
    FOR SELECT TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.bar_stock_audits a
            WHERE a.id = bar_stock_audit_lines.audit_id
              AND (public.is_sbc_admin() OR a.register_id = public.sbc_my_assigned_register_id())
        )
    );

-- ------------------------------------------------------------------------------
-- 7. RPC atomiques multi-caisses
-- ------------------------------------------------------------------------------

-- 7a. Encaissement POS cloisonné par caisse
DROP FUNCTION IF EXISTS public.create_bar_pos_order(jsonb, text, uuid, uuid, numeric);
CREATE OR REPLACE FUNCTION public.create_bar_pos_order(
    p_items jsonb,
    p_payment_method text,
    p_session_id uuid DEFAULT NULL,
    p_buyer_id uuid DEFAULT NULL,
    p_cash_given numeric DEFAULT NULL,
    p_register_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_seller_id uuid := auth.uid();
    v_member record;
    v_register_id uuid;
    v_session record;
    v_buyer record;
    v_agg record;
    v_db_item record;
    v_total numeric(10, 2) := 0.00;
    v_payment_status text := 'PAID';
    v_change_due numeric(10, 2) := 0.00;
    v_new_balance numeric(10, 2) := 0.00;
    v_order_id uuid;
BEGIN
    IF v_seller_id IS NULL THEN
        RAISE EXCEPTION 'Authentification requise.';
    END IF;

    SELECT id, role::text AS role_text, referent_permissions, assigned_register_id
    INTO v_member
    FROM public.sbc_members
    WHERE id = v_seller_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Membre introuvable.';
    END IF;

    IF v_member.role_text = 'admin' THEN
        v_register_id := p_register_id;
        IF v_register_id IS NULL THEN
            SELECT id INTO v_register_id FROM public.bar_registers WHERE code = 'ADMIN' LIMIT 1;
        END IF;
    ELSIF v_member.role_text = 'referent'
          AND (
              COALESCE((v_member.referent_permissions->>'can_pos_bar')::boolean, false) = true
              OR COALESCE((v_member.referent_permissions->>'can_manage_bar')::boolean, false) = true
          ) THEN
        IF v_member.assigned_register_id IS NULL THEN
            RAISE EXCEPTION 'Aucune caisse ne vous est assignée. Contactez un administrateur.';
        END IF;
        IF p_register_id IS NOT NULL AND p_register_id <> v_member.assigned_register_id THEN
            RAISE EXCEPTION 'Accès refusé : vous ne pouvez encaisser que sur votre caisse assignée.';
        END IF;
        v_register_id := v_member.assigned_register_id;
    ELSE
        RAISE EXCEPTION 'Accès refusé : droits caisse buvette requis.';
    END IF;

    IF p_payment_method NOT IN ('CASH', 'PAYCONIQ', 'WALLET', 'TAB') THEN
        RAISE EXCEPTION 'Mode de paiement invalide.';
    END IF;

    IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
        RAISE EXCEPTION 'Le panier est vide.';
    END IF;

    IF p_session_id IS NOT NULL THEN
        SELECT id, status, register_id INTO v_session
        FROM public.bar_sessions
        WHERE id = p_session_id;

        IF NOT FOUND OR v_session.status <> 'OPEN' THEN
            RAISE EXCEPTION 'La session de caisse spécifiée est fermée ou introuvable.';
        END IF;
        IF v_session.register_id <> v_register_id THEN
            RAISE EXCEPTION 'La session ne correspond pas à la caisse sélectionnée.';
        END IF;
    END IF;

    FOR v_agg IN
        SELECT (el->>'item_id')::uuid AS item_id,
               SUM((el->>'quantity')::integer)::integer AS total_qty
        FROM jsonb_array_elements(p_items) AS el
        GROUP BY (el->>'item_id')::uuid
        ORDER BY (el->>'item_id')::uuid
    LOOP
        IF v_agg.total_qty <= 0 THEN
            RAISE EXCEPTION 'Quantité invalide.';
        END IF;

        SELECT id, name, selling_price, cost_price, stock_quantity, is_active
        INTO v_db_item
        FROM public.bar_items
        WHERE id = v_agg.item_id
        FOR UPDATE;

        IF NOT FOUND OR NOT v_db_item.is_active THEN
            RAISE EXCEPTION 'Article introuvable ou inactif.';
        END IF;

        IF v_db_item.stock_quantity < v_agg.total_qty THEN
            RAISE EXCEPTION 'Stock insuffisant pour % (% disponible, % demandé).',
                v_db_item.name, v_db_item.stock_quantity, v_agg.total_qty;
        END IF;

        v_total := v_total + (v_db_item.selling_price * v_agg.total_qty);
    END LOOP;

    v_total := ROUND(v_total, 2);

    IF p_payment_method = 'WALLET' THEN
        IF p_buyer_id IS NULL THEN
            RAISE EXCEPTION 'Un compte membre est requis pour le paiement par portefeuille.';
        END IF;
        SELECT id, wallet_balance INTO v_buyer FROM public.sbc_members WHERE id = p_buyer_id FOR UPDATE;
        IF NOT FOUND THEN RAISE EXCEPTION 'Membre introuvable.'; END IF;
        IF COALESCE(v_buyer.wallet_balance, 0) < v_total THEN
            RAISE EXCEPTION 'Solde portefeuille insuffisant (% € disponible pour % €).',
                ROUND(COALESCE(v_buyer.wallet_balance, 0), 2), v_total;
        END IF;
        v_new_balance := ROUND(COALESCE(v_buyer.wallet_balance, 0) - v_total, 2);
        UPDATE public.sbc_members SET wallet_balance = v_new_balance, updated_at = now() WHERE id = p_buyer_id;

    ELSIF p_payment_method = 'TAB' THEN
        IF p_buyer_id IS NULL THEN
            RAISE EXCEPTION 'Un compte membre est requis pour mettre sur ardoise.';
        END IF;
        SELECT id, role::text AS role_text, tab_balance INTO v_buyer FROM public.sbc_members WHERE id = p_buyer_id FOR UPDATE;
        IF NOT FOUND THEN RAISE EXCEPTION 'Membre introuvable.'; END IF;
        IF v_buyer.role_text IN ('visitor', 'daily_member') THEN
            RAISE EXCEPTION 'Ardoise refusée : règle zéro découvert active pour ce profil.';
        END IF;
        v_payment_status := 'PENDING_TAB';
        v_new_balance := ROUND(COALESCE(v_buyer.tab_balance, 0) + v_total, 2);
        UPDATE public.sbc_members SET tab_balance = v_new_balance, updated_at = now() WHERE id = p_buyer_id;

    ELSIF p_payment_method = 'CASH' THEN
        IF p_cash_given IS NOT NULL AND p_cash_given >= v_total THEN
            v_change_due := ROUND(p_cash_given - v_total, 2);
        END IF;
    END IF;

    INSERT INTO public.bar_orders (
        register_id, session_id, buyer_id, seller_id, channel, total_amount, payment_method, payment_status
    ) VALUES (
        v_register_id, p_session_id, p_buyer_id, v_seller_id, 'POS', v_total, p_payment_method, v_payment_status
    ) RETURNING id INTO v_order_id;

    FOR v_agg IN
        SELECT (el->>'item_id')::uuid AS item_id,
               SUM((el->>'quantity')::integer)::integer AS total_qty
        FROM jsonb_array_elements(p_items) AS el
        GROUP BY (el->>'item_id')::uuid
        ORDER BY (el->>'item_id')::uuid
    LOOP
        SELECT id, selling_price, cost_price, stock_quantity INTO v_db_item FROM public.bar_items WHERE id = v_agg.item_id;

        INSERT INTO public.bar_order_items (order_id, item_id, quantity, unit_price, total_price)
        VALUES (v_order_id, v_agg.item_id, v_agg.total_qty, v_db_item.selling_price, ROUND(v_db_item.selling_price * v_agg.total_qty, 2));

        UPDATE public.bar_items
        SET stock_quantity = v_db_item.stock_quantity - v_agg.total_qty, updated_at = now()
        WHERE id = v_agg.item_id;

        INSERT INTO public.bar_stock_movements (item_id, register_id, type, quantity, cost_price_at_time, reason, admin_id)
        VALUES (v_agg.item_id, v_register_id, 'SALE_POS', -v_agg.total_qty, v_db_item.cost_price, 'Vente POS #' || LEFT(v_order_id::text, 8), v_seller_id);
    END LOOP;

    RETURN jsonb_build_object(
        'order_id', v_order_id,
        'register_id', v_register_id,
        'total_amount', v_total,
        'change_due', v_change_due,
        'new_balance', v_new_balance
    );
END;
$$;

REVOKE ALL ON FUNCTION public.create_bar_pos_order(jsonb, text, uuid, uuid, numeric, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_bar_pos_order(jsonb, text, uuid, uuid, numeric, uuid) TO authenticated;

-- 7b. Clôture Z cloisonnée par caisse
CREATE OR REPLACE FUNCTION public.close_bar_session_atomic(
    p_session_id uuid,
    p_closing_cash_counted numeric,
    p_notes text DEFAULT NULL,
    p_breakdown jsonb DEFAULT '{}'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_uid uuid := auth.uid();
    v_now timestamptz := now();
    v_session record;
    v_reg_name text;
    v_authorized boolean := false;
    v_cash_sales numeric(10, 2) := 0;
    v_payconiq_sales numeric(10, 2) := 0;
    v_wallet_sales numeric(10, 2) := 0;
    v_tab_sales numeric(10, 2) := 0;
    v_cash_movements numeric(10, 2) := 0;
    v_payconiq_movements numeric(10, 2) := 0;
    v_bank_movements numeric(10, 2) := 0;
    v_orphan_count integer := 0;
    v_orphan_cash numeric(10, 2) := 0;
    v_orphan_payconiq numeric(10, 2) := 0;
    v_expected_cash numeric(10, 2);
    v_counted numeric(10, 2);
    v_cash_diff numeric(10, 2);
    v_total_sales numeric(10, 2);
    v_orphan_note text := '';
    v_final_notes text;
    v_short_id text := LEFT(p_session_id::text, 8);
BEGIN
    IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentification requise.'; END IF;
    IF p_closing_cash_counted IS NULL OR p_closing_cash_counted < 0 THEN
        RAISE EXCEPTION 'Montant de caisse compté invalide.';
    END IF;

    SELECT id, register_id, opening_cash, opened_at, status, notes
    INTO v_session
    FROM public.bar_sessions
    WHERE id = p_session_id
    FOR UPDATE;

    IF NOT FOUND THEN RAISE EXCEPTION 'Session introuvable.'; END IF;
    IF v_session.status <> 'OPEN' THEN RAISE EXCEPTION 'Cette session de caisse est déjà clôturée.'; END IF;

    SELECT EXISTS (
        SELECT 1 FROM public.sbc_members m
        WHERE m.id = v_uid
          AND (
              m.role::text = 'admin'
              OR (
                  m.role::text = 'referent'
                  AND m.assigned_register_id = v_session.register_id
                  AND (
                      COALESCE((m.referent_permissions->>'can_manage_bar')::boolean, false) = true
                      OR COALESCE((m.referent_permissions->>'can_pos_bar')::boolean, false) = true
                  )
              )
          )
    ) INTO v_authorized;

    IF NOT v_authorized THEN
        RAISE EXCEPTION 'Accès refusé : vous ne pouvez clôturer que votre caisse assignée.';
    END IF;

    SELECT name INTO v_reg_name FROM public.bar_registers WHERE id = v_session.register_id;

    SELECT
        COALESCE(SUM(CASE WHEN payment_method = 'CASH' THEN total_amount ELSE 0 END), 0),
        COALESCE(SUM(CASE WHEN payment_method = 'PAYCONIQ' THEN total_amount ELSE 0 END), 0),
        COALESCE(SUM(CASE WHEN payment_method = 'WALLET' THEN total_amount ELSE 0 END), 0),
        COALESCE(SUM(CASE WHEN payment_method = 'TAB' THEN total_amount ELSE 0 END), 0)
    INTO v_cash_sales, v_payconiq_sales, v_wallet_sales, v_tab_sales
    FROM public.bar_orders
    WHERE session_id = p_session_id;

    SELECT
        COALESCE(SUM(CASE WHEN payment_method = 'ESPECES' THEN amount ELSE 0 END), 0),
        COALESCE(SUM(CASE WHEN payment_method = 'PAYCONIQ' THEN amount ELSE 0 END), 0),
        COALESCE(SUM(CASE WHEN payment_method = 'BANQUE' THEN amount ELSE 0 END), 0)
    INTO v_cash_movements, v_payconiq_movements, v_bank_movements
    FROM public.bar_account_movements
    WHERE session_id = p_session_id;

    SELECT
        COUNT(*)::integer,
        COALESCE(SUM(CASE WHEN payment_method = 'CASH' THEN total_amount ELSE 0 END), 0),
        COALESCE(SUM(CASE WHEN payment_method = 'PAYCONIQ' THEN total_amount ELSE 0 END), 0)
    INTO v_orphan_count, v_orphan_cash, v_orphan_payconiq
    FROM public.bar_orders
    WHERE session_id IS NULL
      AND register_id = v_session.register_id
      AND channel = 'POS'
      AND created_at >= v_session.opened_at
      AND created_at <= v_now;

    v_expected_cash := ROUND(COALESCE(v_session.opening_cash, 0) + v_cash_sales + v_cash_movements, 2);
    v_counted := ROUND(p_closing_cash_counted, 2);
    v_cash_diff := ROUND(v_counted - v_expected_cash, 2);
    v_total_sales := ROUND(v_cash_sales + v_payconiq_sales + v_wallet_sales + v_tab_sales, 2);

    IF v_orphan_count > 0 THEN
        v_orphan_note := '[Alerte: ' || v_orphan_count || ' commande(s) POS sans session sur cette caisse — Cash '
            || to_char(v_orphan_cash, 'FM999990.00') || ' € / Payconiq '
            || to_char(v_orphan_payconiq, 'FM999990.00') || ' €]';
    END IF;

    v_final_notes := NULLIF(btrim(concat_ws(' | ',
        NULLIF(btrim(COALESCE(p_notes, v_session.notes, '')), ''),
        NULLIF(v_orphan_note, '')
    )), '');

    UPDATE public.bar_sessions
    SET status = 'CLOSED',
        closed_by = v_uid,
        closed_at = v_now,
        closing_cash_counted = v_counted,
        closing_cash_expected = v_expected_cash,
        closing_breakdown = COALESCE(p_breakdown, '{}'::jsonb),
        cash_difference = v_cash_diff,
        notes = v_final_notes
    WHERE id = p_session_id;

    INSERT INTO public.accounting_transactions (
        date, type, category, payment_method, amount,
        description, source_type, source_id, entry_key, register_id, author_id
    )
    SELECT v_now::date, 'RECETTE', 'BUVETTE', e.method, e.amount, e.descr, 'BAR_SESSION', p_session_id, e.ekey, v_session.register_id, v_uid
    FROM (VALUES
        ('ESPECES',  ROUND(v_cash_sales, 2),         'Recette Buvette Espèces (' || COALESCE(v_reg_name, 'Caisse') || ') - Z #' || v_short_id,         'POS_CASH'),
        ('PAYCONIQ', ROUND(v_payconiq_sales, 2),     'Recette Buvette Payconiq (' || COALESCE(v_reg_name, 'Caisse') || ') - Z #' || v_short_id,        'POS_PAYCONIQ'),
        ('ESPECES',  ROUND(v_cash_movements, 2),     'Recharges & Ardoises Espèces (' || COALESCE(v_reg_name, 'Caisse') || ') - Z #' || v_short_id,    'ACC_CASH'),
        ('PAYCONIQ', ROUND(v_payconiq_movements, 2), 'Recharges & Ardoises Payconiq (' || COALESCE(v_reg_name, 'Caisse') || ') - Z #' || v_short_id,   'ACC_PAYCONIQ'),
        ('BANQUE',   ROUND(v_bank_movements, 2),     'Recharges & Ardoises Virement (' || COALESCE(v_reg_name, 'Caisse') || ') - Z #' || v_short_id,   'ACC_BANK')
    ) AS e(method, amount, descr, ekey)
    WHERE e.amount > 0
    ON CONFLICT (source_type, source_id, entry_key)
    WHERE source_type = 'BAR_SESSION' AND source_id IS NOT NULL AND entry_key IS NOT NULL
    DO NOTHING;

    RETURN jsonb_build_object(
        'session_id', p_session_id,
        'register_id', v_session.register_id,
        'expected_cash', v_expected_cash,
        'cash_difference', v_cash_diff,
        'total_sales', v_total_sales,
        'orphan_orders_count', v_orphan_count
    );
END;
$$;

REVOKE ALL ON FUNCTION public.close_bar_session_atomic(uuid, numeric, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.close_bar_session_atomic(uuid, numeric, text, jsonb) TO authenticated;

-- 7c. Mouvement espèces admin sur caisse (fond de caisse / ponction / ajustement)
CREATE OR REPLACE FUNCTION public.register_cash_movement_atomic(
    p_register_id uuid,
    p_type text,
    p_amount numeric,
    p_counted_with_referent boolean DEFAULT false,
    p_witness_member_id uuid DEFAULT NULL,
    p_note text DEFAULT NULL,
    p_create_accounting boolean DEFAULT true,
    p_session_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_uid uuid := auth.uid();
    v_reg record;
    v_new_float numeric(10, 2);
    v_acc_id uuid := NULL;
    v_mvt_id uuid;
    v_witness_name text := '';
    v_desc text;
BEGIN
    IF v_uid IS NULL OR NOT public.is_sbc_admin() THEN
        RAISE EXCEPTION 'Action réservée aux administrateurs.';
    END IF;

    IF p_type NOT IN ('FLOAT_IN', 'SKIM_OUT', 'ADJUSTMENT') THEN
        RAISE EXCEPTION 'Type de mouvement de caisse invalide.';
    END IF;

    IF p_amount IS NULL OR p_amount <= 0 THEN
        RAISE EXCEPTION 'Le montant doit être strictement positif.';
    END IF;

    IF p_counted_with_referent AND p_witness_member_id IS NULL THEN
        RAISE EXCEPTION 'Veuillez sélectionner le référent témoin pour un comptage à deux.';
    END IF;

    SELECT id, name, current_float INTO v_reg
    FROM public.bar_registers
    WHERE id = p_register_id
    FOR UPDATE;

    IF NOT FOUND THEN RAISE EXCEPTION 'Caisse introuvable.'; END IF;

    IF p_witness_member_id IS NOT NULL THEN
        SELECT COALESCE(first_name || ' ' || last_name, '') INTO v_witness_name
        FROM public.sbc_members WHERE id = p_witness_member_id;
    END IF;

    IF p_type = 'FLOAT_IN' THEN
        v_new_float := ROUND(COALESCE(v_reg.current_float, 0) + p_amount, 2);
    ELSIF p_type = 'SKIM_OUT' THEN
        v_new_float := ROUND(GREATEST(0, COALESCE(v_reg.current_float, 0) - p_amount), 2);
    ELSE
        v_new_float := ROUND(p_amount, 2);
    END IF;

    UPDATE public.bar_registers
    SET current_float = v_new_float, updated_at = now()
    WHERE id = p_register_id;

    -- Écriture comptable miroir pour les ponctions banque (transfert espèces -> banque sans double comptage)
    IF p_create_accounting AND p_type = 'SKIM_OUT' THEN
        v_desc := 'Ponction caisse vers banque (' || v_reg.name || ')'
            || CASE WHEN p_counted_with_referent AND v_witness_name <> '' THEN ' — Compté à 2 avec ' || v_witness_name ELSE ' — Compté par admin seul' END;

        INSERT INTO public.accounting_transactions (
            date, type, category, payment_method, amount, description, source_type, register_id, author_id
        ) VALUES (
            CURRENT_DATE, 'DEPENSE', 'DEPOT_BANQUE', 'ESPECES', ROUND(p_amount, 2), v_desc, 'MANUAL', p_register_id, v_uid
        ) RETURNING id INTO v_acc_id;
    END IF;

    INSERT INTO public.bar_register_cash_movements (
        register_id, session_id, type, amount, counted_with_referent, witness_member_id, note, accounting_transaction_id, created_by
    ) VALUES (
        p_register_id,
        p_session_id,
        p_type,
        ROUND(p_amount, 2),
        p_counted_with_referent,
        CASE WHEN p_counted_with_referent THEN p_witness_member_id ELSE NULL END,
        NULLIF(btrim(COALESCE(p_note, '')), ''),
        v_acc_id,
        v_uid
    ) RETURNING id INTO v_mvt_id;

    RETURN jsonb_build_object(
        'movement_id', v_mvt_id,
        'register_id', p_register_id,
        'new_float', v_new_float,
        'accounting_transaction_id', v_acc_id
    );
END;
$$;

REVOKE ALL ON FUNCTION public.register_cash_movement_atomic(uuid, text, numeric, boolean, uuid, text, boolean, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.register_cash_movement_atomic(uuid, text, numeric, boolean, uuid, text, boolean, uuid) TO authenticated;

-- 7d. Audit physique de stock & calcul atomique de dérive
CREATE OR REPLACE FUNCTION public.record_stock_audit_atomic(
    p_lines jsonb,
    p_register_id uuid DEFAULT NULL,
    p_notes text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_uid uuid := auth.uid();
    v_audit_id uuid;
    v_line record;
    v_item record;
    v_drift integer;
    v_drift_count integer := 0;
BEGIN
    IF v_uid IS NULL OR NOT public.is_sbc_admin() THEN
        RAISE EXCEPTION 'Action réservée aux administrateurs.';
    END IF;

    IF p_lines IS NULL OR jsonb_typeof(p_lines) <> 'array' OR jsonb_array_length(p_lines) = 0 THEN
        RAISE EXCEPTION 'Aucune ligne de comptage fournie.';
    END IF;

    INSERT INTO public.bar_stock_audits (register_id, counted_by, notes)
    VALUES (p_register_id, v_uid, NULLIF(btrim(COALESCE(p_notes, '')), ''))
    RETURNING id INTO v_audit_id;

    FOR v_line IN
        SELECT (el->>'item_id')::uuid AS item_id,
               (el->>'counted_qty')::integer AS counted_qty
        FROM jsonb_array_elements(p_lines) AS el
    LOOP
        IF v_line.counted_qty IS NULL OR v_line.counted_qty < 0 THEN
            RAISE EXCEPTION 'Quantité comptée invalide.';
        END IF;

        SELECT id, stock_quantity, cost_price, selling_price
        INTO v_item
        FROM public.bar_items
        WHERE id = v_line.item_id
        FOR UPDATE;

        IF NOT FOUND THEN CONTINUE; END IF;

        v_drift := v_line.counted_qty - COALESCE(v_item.stock_quantity, 0);

        INSERT INTO public.bar_stock_audit_lines (
            audit_id, item_id, theoretical_qty, counted_qty, unit_cost, unit_price
        ) VALUES (
            v_audit_id, v_item.id, COALESCE(v_item.stock_quantity, 0), v_line.counted_qty,
            COALESCE(v_item.cost_price, 0), COALESCE(v_item.selling_price, 0)
        );

        IF v_drift <> 0 THEN
            v_drift_count := v_drift_count + 1;

            UPDATE public.bar_items
            SET stock_quantity = v_line.counted_qty, updated_at = now()
            WHERE id = v_item.id;

            INSERT INTO public.bar_stock_movements (
                item_id, register_id, type, quantity, cost_price_at_time, reason, admin_id
            ) VALUES (
                v_item.id, p_register_id, 'INVENTORY_DRIFT', v_drift,
                COALESCE(v_item.cost_price, 0),
                'Audit physique #' || LEFT(v_audit_id::text, 8) || ' (' || CASE WHEN v_drift > 0 THEN '+' ELSE '' END || v_drift || ')',
                v_uid
            );
        END IF;
    END LOOP;

    RETURN jsonb_build_object(
        'audit_id', v_audit_id,
        'drift_items_count', v_drift_count
    );
END;
$$;

REVOKE ALL ON FUNCTION public.record_stock_audit_atomic(jsonb, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_stock_audit_atomic(jsonb, uuid, text) TO authenticated;
