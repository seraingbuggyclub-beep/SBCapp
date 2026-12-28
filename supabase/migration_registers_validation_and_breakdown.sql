-- ==============================================================================
-- Migration : Sas de validation Admin avant écriture comptable (Caisses & Z)
-- Seraing Buggy Club (ASBL) — Script idempotent
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Colonnes de validation sur bar_register_cash_movements & bar_sessions
-- ------------------------------------------------------------------------------
ALTER TABLE public.bar_register_cash_movements
    ADD COLUMN IF NOT EXISTS validation_status text NOT NULL DEFAULT 'PENDING'
        CHECK (validation_status IN ('PENDING', 'APPROVED', 'REJECTED')),
    ADD COLUMN IF NOT EXISTS validated_by uuid NULL REFERENCES public.sbc_members(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS validated_at timestamptz NULL;

-- Backfill : les mouvements déjà créés avant ce sas sont considérés APPROVED
UPDATE public.bar_register_cash_movements
SET validation_status = 'APPROVED',
    validated_at = COALESCE(validated_at, created_at)
WHERE validation_status = 'PENDING'
  AND (accounting_transaction_id IS NOT NULL OR note ILIKE 'Reprise solde ouverture%');

ALTER TABLE public.bar_sessions
    ADD COLUMN IF NOT EXISTS validation_status text NOT NULL DEFAULT 'APPROVED'
        CHECK (validation_status IN ('PENDING', 'APPROVED', 'REJECTED')),
    ADD COLUMN IF NOT EXISTS validated_by uuid NULL REFERENCES public.sbc_members(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS validated_at timestamptz NULL;

CREATE INDEX IF NOT EXISTS idx_bar_reg_cash_mvts_validation
    ON public.bar_register_cash_movements(validation_status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_bar_sessions_validation
    ON public.bar_sessions(validation_status, closed_at DESC);

-- ------------------------------------------------------------------------------
-- 2. Étendre source_type sur accounting_transactions + index unique anti-doublon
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
          AND t.relname = 'accounting_transactions'
          AND c.contype = 'c'
          AND pg_get_constraintdef(c.oid) ILIKE '%source_type%'
    LOOP
        EXECUTE format('ALTER TABLE public.accounting_transactions DROP CONSTRAINT IF EXISTS %I', v_constraint_name);
    END LOOP;

    ALTER TABLE public.accounting_transactions
        ADD CONSTRAINT accounting_transactions_source_type_check
        CHECK (source_type IN ('MANUAL', 'MEMBERSHIP', 'BAR_SESSION', 'EVENT_REGISTRATION', 'REGISTER_CASH_MOVEMENT'));
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_accounting_unique_register_movement
    ON public.accounting_transactions(source_type, source_id, entry_key)
    WHERE source_type = 'REGISTER_CASH_MOVEMENT' AND source_id IS NOT NULL AND entry_key IS NOT NULL;

-- ------------------------------------------------------------------------------
-- 3. Mise à jour register_cash_movement_atomic : crée en PENDING sans écriture compta
-- ------------------------------------------------------------------------------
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
    v_mvt_id uuid;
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

    IF NOT EXISTS (SELECT 1 FROM public.bar_registers WHERE id = p_register_id) THEN
        RAISE EXCEPTION 'Caisse introuvable.';
    END IF;

    -- Enregistrement en sas PENDING : aucune écriture compta ni mise à jour du solde officiel
    INSERT INTO public.bar_register_cash_movements (
        register_id, session_id, type, amount, counted_with_referent,
        witness_member_id, note, created_by, validation_status
    ) VALUES (
        p_register_id,
        p_session_id,
        p_type,
        ROUND(p_amount, 2),
        p_counted_with_referent,
        CASE WHEN p_counted_with_referent THEN p_witness_member_id ELSE NULL END,
        NULLIF(btrim(COALESCE(p_note, '')), ''),
        v_uid,
        'PENDING'
    ) RETURNING id INTO v_mvt_id;

    RETURN jsonb_build_object(
        'movement_id', v_mvt_id,
        'register_id', p_register_id,
        'validation_status', 'PENDING'
    );
END;
$$;

REVOKE ALL ON FUNCTION public.register_cash_movement_atomic(uuid, text, numeric, boolean, uuid, text, boolean, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.register_cash_movement_atomic(uuid, text, numeric, boolean, uuid, text, boolean, uuid) TO authenticated;

-- ------------------------------------------------------------------------------
-- 4. RPC validation admin d'un mouvement de caisse (APPROVED / REJECTED)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.validate_register_cash_movement_atomic(
    p_movement_id uuid,
    p_action text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_uid uuid := auth.uid();
    v_now timestamptz := now();
    v_mvt record;
    v_reg record;
    v_new_float numeric(10, 2);
    v_witness_name text := '';
    v_desc text;
    v_acc_id uuid := NULL;
BEGIN
    IF v_uid IS NULL OR NOT public.is_sbc_admin() THEN
        RAISE EXCEPTION 'Action réservée aux administrateurs.';
    END IF;

    IF p_action NOT IN ('APPROVE', 'REJECT') THEN
        RAISE EXCEPTION 'Action de validation invalide.';
    END IF;

    SELECT * INTO v_mvt
    FROM public.bar_register_cash_movements
    WHERE id = p_movement_id
    FOR UPDATE;

    IF NOT FOUND THEN RAISE EXCEPTION 'Mouvement introuvable.'; END IF;
    IF v_mvt.validation_status <> 'PENDING' THEN
        RAISE EXCEPTION 'Ce mouvement a déjà été traité (%).', v_mvt.validation_status;
    END IF;

    IF p_action = 'REJECT' THEN
        UPDATE public.bar_register_cash_movements
        SET validation_status = 'REJECTED',
            validated_by = v_uid,
            validated_at = v_now
        WHERE id = p_movement_id;

        RETURN jsonb_build_object('movement_id', p_movement_id, 'validation_status', 'REJECTED');
    END IF;

    SELECT id, name, current_float INTO v_reg
    FROM public.bar_registers
    WHERE id = v_mvt.register_id
    FOR UPDATE;

    IF v_mvt.type = 'FLOAT_IN' THEN
        v_new_float := ROUND(COALESCE(v_reg.current_float, 0) + v_mvt.amount, 2);
    ELSIF v_mvt.type = 'SKIM_OUT' THEN
        v_new_float := ROUND(GREATEST(0, COALESCE(v_reg.current_float, 0) - v_mvt.amount), 2);
    ELSE
        v_new_float := ROUND(v_mvt.amount, 2);
    END IF;

    UPDATE public.bar_registers
    SET current_float = v_new_float, updated_at = v_now
    WHERE id = v_mvt.register_id;

    IF v_mvt.witness_member_id IS NOT NULL THEN
        SELECT COALESCE(first_name || ' ' || last_name, '') INTO v_witness_name
        FROM public.sbc_members WHERE id = v_mvt.witness_member_id;
    END IF;

    -- Écriture miroir idempotente en comptabilité uniquement pour SKIM_OUT (dépôt banque)
    IF v_mvt.type = 'SKIM_OUT' THEN
        v_desc := 'Ponction caisse vers banque (' || COALESCE(v_reg.name, 'Caisse') || ')'
            || CASE WHEN v_mvt.counted_with_referent AND v_witness_name <> '' THEN ' — Compté à 2 avec ' || v_witness_name ELSE ' — Compté par admin seul' END;

        INSERT INTO public.accounting_transactions (
            date, type, category, payment_method, amount,
            description, source_type, source_id, entry_key, register_id, author_id
        ) VALUES (
            v_now::date, 'DEPENSE', 'DEPOT_BANQUE', 'ESPECES', v_mvt.amount,
            v_desc, 'REGISTER_CASH_MOVEMENT', p_movement_id, 'SKIM_OUT', v_mvt.register_id, v_uid
        )
        ON CONFLICT (source_type, source_id, entry_key)
        WHERE source_type = 'REGISTER_CASH_MOVEMENT' AND source_id IS NOT NULL AND entry_key IS NOT NULL
        DO NOTHING
        RETURNING id INTO v_acc_id;
    END IF;

    UPDATE public.bar_register_cash_movements
    SET validation_status = 'APPROVED',
        validated_by = v_uid,
        validated_at = v_now,
        accounting_transaction_id = COALESCE(v_acc_id, accounting_transaction_id)
    WHERE id = p_movement_id;

    RETURN jsonb_build_object(
        'movement_id', p_movement_id,
        'validation_status', 'APPROVED',
        'new_float', v_new_float,
        'accounting_transaction_id', v_acc_id
    );
END;
$$;

REVOKE ALL ON FUNCTION public.validate_register_cash_movement_atomic(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.validate_register_cash_movement_atomic(uuid, text) TO authenticated;

-- ------------------------------------------------------------------------------
-- 5. Clôture Z en sas PENDING + RPC de validation admin (écrit BAR_SESSION)
-- ------------------------------------------------------------------------------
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
    v_authorized boolean := false;
    v_cash_sales numeric(10, 2) := 0;
    v_payconiq_sales numeric(10, 2) := 0;
    v_wallet_sales numeric(10, 2) := 0;
    v_tab_sales numeric(10, 2) := 0;
    v_cash_movements numeric(10, 2) := 0;
    v_orphan_count integer := 0;
    v_orphan_cash numeric(10, 2) := 0;
    v_orphan_payconiq numeric(10, 2) := 0;
    v_expected_cash numeric(10, 2);
    v_counted numeric(10, 2);
    v_cash_diff numeric(10, 2);
    v_total_sales numeric(10, 2);
    v_orphan_note text := '';
    v_final_notes text;
BEGIN
    IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentification requise.'; END IF;
    IF p_closing_cash_counted IS NULL OR p_closing_cash_counted < 0 THEN
        RAISE EXCEPTION 'Montant de caisse compté invalide.';
    END IF;

    SELECT id, register_id, opening_cash, opened_at, status, notes
    INTO v_session FROM public.bar_sessions WHERE id = p_session_id FOR UPDATE;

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

    SELECT
        COALESCE(SUM(CASE WHEN payment_method = 'CASH' THEN total_amount ELSE 0 END), 0),
        COALESCE(SUM(CASE WHEN payment_method = 'PAYCONIQ' THEN total_amount ELSE 0 END), 0),
        COALESCE(SUM(CASE WHEN payment_method = 'WALLET' THEN total_amount ELSE 0 END), 0),
        COALESCE(SUM(CASE WHEN payment_method = 'TAB' THEN total_amount ELSE 0 END), 0)
    INTO v_cash_sales, v_payconiq_sales, v_wallet_sales, v_tab_sales
    FROM public.bar_orders WHERE session_id = p_session_id;

    SELECT COALESCE(SUM(CASE WHEN payment_method = 'ESPECES' THEN amount ELSE 0 END), 0)
    INTO v_cash_movements FROM public.bar_account_movements WHERE session_id = p_session_id;

    SELECT
        COUNT(*)::integer,
        COALESCE(SUM(CASE WHEN payment_method = 'CASH' THEN total_amount ELSE 0 END), 0),
        COALESCE(SUM(CASE WHEN payment_method = 'PAYCONIQ' THEN total_amount ELSE 0 END), 0)
    INTO v_orphan_count, v_orphan_cash, v_orphan_payconiq
    FROM public.bar_orders
    WHERE session_id IS NULL AND register_id = v_session.register_id
      AND channel = 'POS' AND created_at >= v_session.opened_at AND created_at <= v_now;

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

    -- Passe en PENDING : aucune écriture comptable tant qu'un admin n'a pas validé
    UPDATE public.bar_sessions
    SET status = 'CLOSED',
        validation_status = 'PENDING',
        closed_by = v_uid,
        closed_at = v_now,
        closing_cash_counted = v_counted,
        closing_cash_expected = v_expected_cash,
        closing_breakdown = COALESCE(p_breakdown, '{}'::jsonb),
        cash_difference = v_cash_diff,
        notes = v_final_notes
    WHERE id = p_session_id;

    RETURN jsonb_build_object(
        'session_id', p_session_id,
        'register_id', v_session.register_id,
        'expected_cash', v_expected_cash,
        'cash_difference', v_cash_diff,
        'total_sales', v_total_sales,
        'orphan_orders_count', v_orphan_count,
        'validation_status', 'PENDING'
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.validate_bar_session_z_atomic(
    p_session_id uuid,
    p_action text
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
    v_cash_sales numeric(10, 2) := 0;
    v_payconiq_sales numeric(10, 2) := 0;
    v_cash_movements numeric(10, 2) := 0;
    v_payconiq_movements numeric(10, 2) := 0;
    v_bank_movements numeric(10, 2) := 0;
    v_short_id text := LEFT(p_session_id::text, 8);
BEGIN
    IF v_uid IS NULL OR NOT public.is_sbc_admin() THEN
        RAISE EXCEPTION 'Action réservée aux administrateurs.';
    END IF;

    IF p_action NOT IN ('APPROVE', 'REJECT') THEN
        RAISE EXCEPTION 'Action de validation invalide.';
    END IF;

    SELECT * INTO v_session FROM public.bar_sessions WHERE id = p_session_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Session introuvable.'; END IF;
    IF v_session.status <> 'CLOSED' OR v_session.validation_status <> 'PENDING' THEN
        RAISE EXCEPTION 'Cette clôture Z n''est pas en attente de validation.';
    END IF;

    IF p_action = 'REJECT' THEN
        UPDATE public.bar_sessions
        SET validation_status = 'REJECTED', validated_by = v_uid, validated_at = v_now
        WHERE id = p_session_id;
        RETURN jsonb_build_object('session_id', p_session_id, 'validation_status', 'REJECTED');
    END IF;

    SELECT name INTO v_reg_name FROM public.bar_registers WHERE id = v_session.register_id;

    SELECT
        COALESCE(SUM(CASE WHEN payment_method = 'CASH' THEN total_amount ELSE 0 END), 0),
        COALESCE(SUM(CASE WHEN payment_method = 'PAYCONIQ' THEN total_amount ELSE 0 END), 0)
    INTO v_cash_sales, v_payconiq_sales
    FROM public.bar_orders WHERE session_id = p_session_id;

    SELECT
        COALESCE(SUM(CASE WHEN payment_method = 'ESPECES' THEN amount ELSE 0 END), 0),
        COALESCE(SUM(CASE WHEN payment_method = 'PAYCONIQ' THEN amount ELSE 0 END), 0),
        COALESCE(SUM(CASE WHEN payment_method = 'BANQUE' THEN amount ELSE 0 END), 0)
    INTO v_cash_movements, v_payconiq_movements, v_bank_movements
    FROM public.bar_account_movements WHERE session_id = p_session_id;

    INSERT INTO public.accounting_transactions (
        date, type, category, payment_method, amount,
        description, source_type, source_id, entry_key, register_id, author_id
    )
    SELECT COALESCE(v_session.closed_at::date, v_now::date), 'RECETTE', 'BUVETTE', e.method, e.amount, e.descr,
           'BAR_SESSION', p_session_id, e.ekey, v_session.register_id, v_uid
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

    UPDATE public.bar_sessions
    SET validation_status = 'APPROVED', validated_by = v_uid, validated_at = v_now
    WHERE id = p_session_id;

    RETURN jsonb_build_object('session_id', p_session_id, 'validation_status', 'APPROVED');
END;
$$;

REVOKE ALL ON FUNCTION public.validate_bar_session_z_atomic(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.validate_bar_session_z_atomic(uuid, text) TO authenticated;
