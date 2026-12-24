-- ==============================================================================
-- Migration Lot 1 : Buvette, Soldes, Clôture, Stock & Sécurité RLS
-- Date : 2026-12-24
-- Seraing Buggy Club (ASBL)
-- Script idempotent (exécutable plusieurs fois sans erreur)
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Durcissement des fonctions SECURITY DEFINER existantes
-- ------------------------------------------------------------------------------
DO $$
BEGIN
    IF to_regprocedure('public.sbc_verify_lock_code(text)') IS NOT NULL THEN
        EXECUTE 'ALTER FUNCTION public.sbc_verify_lock_code(text) SET search_path = public, pg_temp';
        EXECUTE 'REVOKE ALL ON FUNCTION public.sbc_verify_lock_code(text) FROM PUBLIC';
        EXECUTE 'GRANT EXECUTE ON FUNCTION public.sbc_verify_lock_code(text) TO authenticated';
    END IF;

    IF to_regprocedure('public.sbc_reset_daily_presences()') IS NOT NULL THEN
        EXECUTE 'ALTER FUNCTION public.sbc_reset_daily_presences() SET search_path = public, pg_temp';
        EXECUTE 'REVOKE ALL ON FUNCTION public.sbc_reset_daily_presences() FROM PUBLIC';
    END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 2. Bucket Storage bar-images : bloquer SVG au niveau Supabase Storage
-- ------------------------------------------------------------------------------
UPDATE storage.buckets
SET allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp']
WHERE id = 'bar-images';

-- ------------------------------------------------------------------------------
-- 3. Durcissement RLS INSERT sur public.bar_orders
--    Les commandes SELF_SERVICE passent exclusivement par la RPC SECURITY DEFINER.
--    Les insertions directes sont réservées aux admins et référents buvette/POS.
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS "Création commandes bar" ON public.bar_orders;
DROP POLICY IF EXISTS "Gestion commandes par les admins" ON public.bar_orders;

CREATE POLICY "Création commandes bar"
ON public.bar_orders
FOR INSERT
TO authenticated
WITH CHECK (
    public.is_sbc_admin()
    OR (
        channel = 'POS'
        AND seller_id = auth.uid()
        AND EXISTS (
            SELECT 1
            FROM public.sbc_members m
            WHERE m.id = auth.uid()
              AND m.role::text = 'referent'
              AND (
                  COALESCE((m.referent_permissions->>'can_manage_bar')::boolean, false) = true
                  OR COALESCE((m.referent_permissions->>'can_pos_bar')::boolean, false) = true
              )
        )
    )
);

-- ------------------------------------------------------------------------------
-- 4. Table d'audit des recharges & règlements d'ardoise (bar_account_movements)
--    Permet à closeBarSession d'inclure les flux espèces / Payconiq exacts.
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.bar_account_movements (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id uuid REFERENCES public.bar_sessions(id) ON DELETE SET NULL,
    member_id uuid REFERENCES public.sbc_members(id) ON DELETE SET NULL,
    type text NOT NULL CHECK (type IN ('TOP_UP', 'TAB_SETTLEMENT')),
    payment_method text NOT NULL CHECK (payment_method IN ('ESPECES', 'BANQUE', 'PAYCONIQ')),
    amount numeric(10, 2) NOT NULL CHECK (amount > 0),
    admin_id uuid REFERENCES public.sbc_members(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_bar_account_movements_session
    ON public.bar_account_movements(session_id);
CREATE INDEX IF NOT EXISTS idx_bar_account_movements_member
    ON public.bar_account_movements(member_id);

ALTER TABLE public.bar_account_movements ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Lecture mouvements comptes bar" ON public.bar_account_movements;
CREATE POLICY "Lecture mouvements comptes bar"
ON public.bar_account_movements
FOR SELECT
TO authenticated
USING (
    member_id = auth.uid()
    OR public.is_sbc_admin()
    OR EXISTS (
        SELECT 1
        FROM public.sbc_members m
        WHERE m.id = auth.uid()
          AND m.role::text = 'referent'
          AND (
              COALESCE((m.referent_permissions->>'can_manage_bar')::boolean, false) = true
              OR COALESCE((m.referent_permissions->>'can_pos_bar')::boolean, false) = true
          )
    )
);

DROP POLICY IF EXISTS "Insertion mouvements comptes bar" ON public.bar_account_movements;
CREATE POLICY "Insertion mouvements comptes bar"
ON public.bar_account_movements
FOR INSERT
TO authenticated
WITH CHECK (
    public.is_sbc_admin()
    OR EXISTS (
        SELECT 1
        FROM public.sbc_members m
        WHERE m.id = auth.uid()
          AND m.role::text = 'referent'
          AND (
              COALESCE((m.referent_permissions->>'can_manage_bar')::boolean, false) = true
              OR COALESCE((m.referent_permissions->>'can_pos_bar')::boolean, false) = true
          )
    )
);

-- ------------------------------------------------------------------------------
-- 5. RPC atomique Self-Service : agrégation des quantités par item_id
--    Corrige la faille de stock quand un même article apparaît plusieurs fois.
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.submit_bar_self_service_order(p_items jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_uid uuid := auth.uid();
    v_member record;
    v_agg record;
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

    -- Validation basique des lignes avant agrégation
    IF EXISTS (
        SELECT 1
        FROM jsonb_array_elements(p_items) AS el
        WHERE (el->>'item_id') IS NULL
           OR (el->>'quantity') IS NULL
           OR (el->>'quantity')::integer <= 0
    ) THEN
        RAISE EXCEPTION 'Article ou quantité invalide.';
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

    -- Agrégation par item_id + verrouillage ordonné pour éviter les deadlocks
    FOR v_agg IN
        SELECT (el->>'item_id')::uuid AS item_id,
               SUM((el->>'quantity')::integer)::integer AS total_qty
        FROM jsonb_array_elements(p_items) AS el
        GROUP BY (el->>'item_id')::uuid
        ORDER BY (el->>'item_id')::uuid
    LOOP
        SELECT id, name, selling_price, cost_price, stock_quantity, is_active
        INTO v_db_item
        FROM public.bar_items
        WHERE id = v_agg.item_id
        FOR UPDATE;

        IF NOT FOUND OR NOT v_db_item.is_active THEN
            RAISE EXCEPTION 'Article indisponible.';
        END IF;

        IF v_db_item.stock_quantity < v_agg.total_qty THEN
            RAISE EXCEPTION 'Stock insuffisant pour % (% disponible, % demandé).',
                v_db_item.name, v_db_item.stock_quantity, v_agg.total_qty;
        END IF;

        v_total := v_total + (v_db_item.selling_price * v_agg.total_qty);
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

    -- Insertion des lignes agrégées, mouvements de stock et décrémentation
    FOR v_agg IN
        SELECT (el->>'item_id')::uuid AS item_id,
               SUM((el->>'quantity')::integer)::integer AS total_qty
        FROM jsonb_array_elements(p_items) AS el
        GROUP BY (el->>'item_id')::uuid
        ORDER BY (el->>'item_id')::uuid
    LOOP
        SELECT id, selling_price, cost_price, stock_quantity
        INTO v_db_item
        FROM public.bar_items
        WHERE id = v_agg.item_id;

        INSERT INTO public.bar_order_items (order_id, item_id, quantity, unit_price, total_price)
        VALUES (
            v_order_id,
            v_agg.item_id,
            v_agg.total_qty,
            v_db_item.selling_price,
            ROUND(v_db_item.selling_price * v_agg.total_qty, 2)
        );

        UPDATE public.bar_items
        SET stock_quantity = v_db_item.stock_quantity - v_agg.total_qty,
            updated_at = now()
        WHERE id = v_agg.item_id;

        INSERT INTO public.bar_stock_movements (item_id, type, quantity, cost_price_at_time, reason)
        VALUES (
            v_agg.item_id,
            'SALE_SELF',
            -v_agg.total_qty,
            v_db_item.cost_price,
            'Frigo Libre-service #' || LEFT(v_order_id::text, 8)
        );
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

-- ------------------------------------------------------------------------------
-- 6. RPC transactionnelle POS : create_bar_pos_order
--    - Atomique (solde + bar_orders + bar_order_items + stock dans 1 transaction)
--    - Agrège les quantités par item_id
--    - Applique la règle zéro découvert sur TAB pour visitor / daily_member
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_bar_pos_order(
    p_items jsonb,
    p_payment_method text,
    p_session_id uuid DEFAULT NULL,
    p_buyer_id uuid DEFAULT NULL,
    p_cash_given numeric DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_seller_id uuid := auth.uid();
    v_authorized boolean := false;
    v_session_status text;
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

    -- Autorisation : admin ou référent avec can_manage_bar / can_pos_bar
    SELECT EXISTS (
        SELECT 1
        FROM public.sbc_members m
        WHERE m.id = v_seller_id
          AND (
              m.role::text = 'admin'
              OR (
                  m.role::text = 'referent'
                  AND (
                      COALESCE((m.referent_permissions->>'can_manage_bar')::boolean, false) = true
                      OR COALESCE((m.referent_permissions->>'can_pos_bar')::boolean, false) = true
                  )
              )
          )
    ) INTO v_authorized;

    IF NOT v_authorized THEN
        RAISE EXCEPTION 'Accès refusé : droits caisse buvette requis.';
    END IF;

    IF p_payment_method NOT IN ('CASH', 'PAYCONIQ', 'WALLET', 'TAB') THEN
        RAISE EXCEPTION 'Mode de paiement invalide.';
    END IF;

    IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
        RAISE EXCEPTION 'Le panier est vide.';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM jsonb_array_elements(p_items) AS el
        WHERE (el->>'item_id') IS NULL
           OR (el->>'quantity') IS NULL
           OR (el->>'quantity')::integer <= 0
    ) THEN
        RAISE EXCEPTION 'Article ou quantité invalide.';
    END IF;

    -- Vérifier la session si fournie
    IF p_session_id IS NOT NULL THEN
        SELECT status INTO v_session_status
        FROM public.bar_sessions
        WHERE id = p_session_id;

        IF NOT FOUND OR v_session_status <> 'OPEN' THEN
            RAISE EXCEPTION 'La session de caisse spécifiée est fermée ou introuvable.';
        END IF;
    END IF;

    -- 1. Agréger les articles, verrouiller et calculer le total côté serveur
    FOR v_agg IN
        SELECT (el->>'item_id')::uuid AS item_id,
               SUM((el->>'quantity')::integer)::integer AS total_qty
        FROM jsonb_array_elements(p_items) AS el
        GROUP BY (el->>'item_id')::uuid
        ORDER BY (el->>'item_id')::uuid
    LOOP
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

    -- 2. Vérifier et mettre à jour le solde selon le mode de paiement (même transaction)
    IF p_payment_method = 'WALLET' THEN
        IF p_buyer_id IS NULL THEN
            RAISE EXCEPTION 'Un compte membre est requis pour le paiement par portefeuille.';
        END IF;

        SELECT id, wallet_balance
        INTO v_buyer
        FROM public.sbc_members
        WHERE id = p_buyer_id
        FOR UPDATE;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Membre introuvable.';
        END IF;

        IF COALESCE(v_buyer.wallet_balance, 0.00) < v_total THEN
            RAISE EXCEPTION 'Solde portefeuille insuffisant (% € disponible pour % €).',
                ROUND(COALESCE(v_buyer.wallet_balance, 0.00), 2), v_total;
        END IF;

        v_new_balance := ROUND(COALESCE(v_buyer.wallet_balance, 0.00) - v_total, 2);

        UPDATE public.sbc_members
        SET wallet_balance = v_new_balance,
            updated_at = now()
        WHERE id = p_buyer_id;

    ELSIF p_payment_method = 'TAB' THEN
        IF p_buyer_id IS NULL THEN
            RAISE EXCEPTION 'Un compte membre est requis pour mettre sur ardoise.';
        END IF;

        SELECT id, role::text AS role_text, tab_balance
        INTO v_buyer
        FROM public.sbc_members
        WHERE id = p_buyer_id
        FOR UPDATE;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Membre introuvable.';
        END IF;

        -- Règle zéro découvert : ardoise interdite aux visiteurs et pilotes journaliers
        IF v_buyer.role_text IN ('visitor', 'daily_member') THEN
            RAISE EXCEPTION 'Ardoise refusée : règle zéro découvert active pour ce profil (recharge ou paiement direct requis).';
        END IF;

        v_payment_status := 'PENDING_TAB';
        v_new_balance := ROUND(COALESCE(v_buyer.tab_balance, 0.00) + v_total, 2);

        UPDATE public.sbc_members
        SET tab_balance = v_new_balance,
            updated_at = now()
        WHERE id = p_buyer_id;

    ELSIF p_payment_method = 'CASH' THEN
        IF p_cash_given IS NOT NULL AND p_cash_given >= v_total THEN
            v_change_due := ROUND(p_cash_given - v_total, 2);
        END IF;
    END IF;

    -- 3. Créer la commande
    INSERT INTO public.bar_orders (
        session_id,
        buyer_id,
        seller_id,
        channel,
        total_amount,
        payment_method,
        payment_status
    )
    VALUES (
        p_session_id,
        p_buyer_id,
        v_seller_id,
        'POS',
        v_total,
        p_payment_method,
        v_payment_status
    )
    RETURNING id INTO v_order_id;

    -- 4. Lignes, déstockage et mouvements
    FOR v_agg IN
        SELECT (el->>'item_id')::uuid AS item_id,
               SUM((el->>'quantity')::integer)::integer AS total_qty
        FROM jsonb_array_elements(p_items) AS el
        GROUP BY (el->>'item_id')::uuid
        ORDER BY (el->>'item_id')::uuid
    LOOP
        SELECT id, selling_price, cost_price, stock_quantity
        INTO v_db_item
        FROM public.bar_items
        WHERE id = v_agg.item_id;

        INSERT INTO public.bar_order_items (order_id, item_id, quantity, unit_price, total_price)
        VALUES (
            v_order_id,
            v_agg.item_id,
            v_agg.total_qty,
            v_db_item.selling_price,
            ROUND(v_db_item.selling_price * v_agg.total_qty, 2)
        );

        UPDATE public.bar_items
        SET stock_quantity = v_db_item.stock_quantity - v_agg.total_qty,
            updated_at = now()
        WHERE id = v_agg.item_id;

        INSERT INTO public.bar_stock_movements (item_id, type, quantity, cost_price_at_time, reason, admin_id)
        VALUES (
            v_agg.item_id,
            'SALE_POS',
            -v_agg.total_qty,
            v_db_item.cost_price,
            'Vente POS #' || LEFT(v_order_id::text, 8),
            v_seller_id
        );
    END LOOP;

    RETURN jsonb_build_object(
        'order_id', v_order_id,
        'total_amount', v_total,
        'change_due', v_change_due,
        'new_balance', v_new_balance
    );
END;
$$;

REVOKE ALL ON FUNCTION public.create_bar_pos_order(jsonb, text, uuid, uuid, numeric) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_bar_pos_order(jsonb, text, uuid, uuid, numeric) TO authenticated;
