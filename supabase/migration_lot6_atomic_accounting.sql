-- ==============================================================================
-- Migration Lot 6 : Intégrité N+1, Idempotence & RPC Comptables Atomiques
-- Date : 2026-12-24
-- Seraing Buggy Club (ASBL)
-- Script idempotent (exécutable plusieurs fois sans erreur)
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Colonne entry_key & index uniques partiels anti-doublon (MEMBERSHIP / BAR_SESSION)
-- ------------------------------------------------------------------------------
ALTER TABLE public.accounting_transactions
    ADD COLUMN IF NOT EXISTS entry_key text;

CREATE UNIQUE INDEX IF NOT EXISTS idx_accounting_unique_membership_key
    ON public.accounting_transactions(source_type, source_id, entry_key)
    WHERE source_type = 'MEMBERSHIP' AND source_id IS NOT NULL AND entry_key IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_accounting_unique_bar_session_key
    ON public.accounting_transactions(source_type, source_id, entry_key)
    WHERE source_type = 'BAR_SESSION' AND source_id IS NOT NULL AND entry_key IS NOT NULL;

-- ------------------------------------------------------------------------------
-- 2. RPC atomique : Validation cotisation (avec règle N+1 stricte)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.validate_membership_payment_atomic(
    p_payment_id uuid,
    p_payment_method text DEFAULT 'virement'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_uid uuid := auth.uid();
    v_now timestamptz := now();
    v_current_year integer := EXTRACT(YEAR FROM CURRENT_DATE)::integer;
    v_payment record;
    v_is_supplement_due boolean;
    v_base_already_paid boolean;
    v_supplement_amt numeric(10, 2);
    v_updated_total numeric(10, 2);
    v_accounting_amount numeric(10, 2);
    v_entry_key text;
    v_accounting_method text;
    v_accounting_desc text;
    v_member_name text;
    v_member_role text;
    v_member_activated boolean := false;
    v_prev_sub text := current_setting('request.jwt.claim.sub', true);
    v_prev_claims text := current_setting('request.jwt.claims', true);
BEGIN
    IF v_uid IS NULL OR NOT public.is_sbc_admin() THEN
        RAISE EXCEPTION 'Action réservée aux administrateurs.';
    END IF;

    IF p_payment_method NOT IN ('virement', 'cash', 'autre') THEN
        RAISE EXCEPTION 'Mode de paiement invalide.';
    END IF;

    SELECT id, user_id, year, amount, status, license_number,
           fba_verification_status, supplement_amount, validated_at
    INTO v_payment
    FROM public.membership_payments
    WHERE id = p_payment_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Paiement introuvable.';
    END IF;

    v_is_supplement_due := (
        v_payment.fba_verification_status = 'rejected_supplement_due'
        AND COALESCE(v_payment.supplement_amount, 0) > 0
    );

    IF v_payment.status <> 'pending' THEN
        RAISE EXCEPTION 'Cette cotisation est déjà validée.';
    END IF;

    v_supplement_amt := COALESCE(v_payment.supplement_amount, 0);
    v_base_already_paid := (v_payment.validated_at IS NOT NULL);
    v_updated_total := CASE
        WHEN v_is_supplement_due THEN ROUND(COALESCE(v_payment.amount, 0) + v_supplement_amt, 2)
        ELSE ROUND(COALESCE(v_payment.amount, 0), 2)
    END;

    UPDATE public.membership_payments
    SET status = 'paid',
        payment_method = p_payment_method,
        validated_by = v_uid,
        validated_at = v_now,
        updated_at = v_now,
        amount = v_updated_total,
        includes_fba = CASE WHEN v_is_supplement_due THEN true ELSE includes_fba END,
        fba_verification_status = CASE WHEN v_is_supplement_due THEN 'not_applicable' ELSE fba_verification_status END,
        supplement_amount = CASE WHEN v_is_supplement_due THEN 0 ELSE supplement_amount END
    WHERE id = p_payment_id;

    SELECT role::text, UPPER(COALESCE(last_name, '')) || ' ' || COALESCE(first_name, '')
    INTO v_member_role, v_member_name
    FROM public.sbc_members
    WHERE id = v_payment.user_id;

    -- Activation immédiate UNIQUEMENT si la saison <= année en cours (préservation N+1)
    IF v_payment.year <= v_current_year THEN
        PERFORM set_config('request.jwt.claim.sub', '', true);
        PERFORM set_config('request.jwt.claims', '', true);

        UPDATE public.sbc_members
        SET payment_status = 'paid',
            buvette_status = 'active',
            membership_choice = 'annual',
            role = CASE
                WHEN role::text IN ('visitor', 'daily_member') THEN 'member'::public.sbc_role
                ELSE role
            END,
            license_number = COALESCE(NULLIF(btrim(v_payment.license_number), ''), license_number),
            updated_at = v_now
        WHERE id = v_payment.user_id;

        PERFORM set_config('request.jwt.claim.sub', COALESCE(v_prev_sub, ''), true);
        PERFORM set_config('request.jwt.claims', COALESCE(v_prev_claims, ''), true);
        v_member_activated := true;
    END IF;

    v_accounting_method := CASE WHEN p_payment_method = 'cash' THEN 'ESPECES' ELSE 'BANQUE' END;
    v_accounting_amount := CASE
        WHEN v_is_supplement_due AND v_base_already_paid THEN ROUND(v_supplement_amt, 2)
        ELSE ROUND(v_updated_total, 2)
    END;
    v_entry_key := CASE
        WHEN v_is_supplement_due AND v_base_already_paid THEN 'FBA_SUPPLEMENT'
        ELSE 'BASE'
    END;
    v_accounting_desc := CASE
        WHEN v_entry_key = 'FBA_SUPPLEMENT'
            THEN 'Complément Assurance FBA ' || v_payment.year || ' - ' || COALESCE(btrim(v_member_name), 'Membre')
        ELSE 'Cotisation ' || v_payment.year || ' - ' || COALESCE(btrim(v_member_name), 'Membre')
    END;

    IF v_accounting_amount > 0 THEN
        INSERT INTO public.accounting_transactions (
            date, type, category, payment_method, amount,
            description, source_type, source_id, entry_key, author_id
        )
        VALUES (
            v_now::date, 'RECETTE', 'COTISATION', v_accounting_method, v_accounting_amount,
            v_accounting_desc, 'MEMBERSHIP', p_payment_id, v_entry_key, v_uid
        )
        ON CONFLICT (source_type, source_id, entry_key)
        WHERE source_type = 'MEMBERSHIP' AND source_id IS NOT NULL AND entry_key IS NOT NULL
        DO NOTHING;
    END IF;

    RETURN jsonb_build_object(
        'payment_id', p_payment_id,
        'year', v_payment.year,
        'member_activated', v_member_activated,
        'accounting_amount', v_accounting_amount,
        'entry_key', v_entry_key
    );
END;
$$;

REVOKE ALL ON FUNCTION public.validate_membership_payment_atomic(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.validate_membership_payment_atomic(uuid, text) TO authenticated;

-- ------------------------------------------------------------------------------
-- 3. RPC atomique : Validation inscription course
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.validate_event_registration_atomic(
    p_registration_id uuid,
    p_payment_method text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_uid uuid := auth.uid();
    v_authorized boolean := false;
    v_now timestamptz := now();
    v_reg record;
    v_db_method text;
    v_effective_paid numeric(10, 2);
    v_event_title text;
    v_pilot_name text;
    v_buvette_status text;
    v_prev_sub text := current_setting('request.jwt.claim.sub', true);
    v_prev_claims text := current_setting('request.jwt.claims', true);
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Authentification requise.';
    END IF;

    SELECT EXISTS (
        SELECT 1
        FROM public.sbc_members m
        WHERE m.id = v_uid
          AND (
              m.role::text = 'admin'
              OR (
                  m.role::text = 'referent'
                  AND COALESCE((m.referent_permissions->>'can_manage_event_registrations')::boolean, false) = true
              )
          )
    ) INTO v_authorized;

    IF NOT v_authorized THEN
        RAISE EXCEPTION 'Action réservée aux administrateurs ou référents courses.';
    END IF;

    IF p_payment_method NOT IN ('bank_transfer', 'cash', 'free', 'virement', 'autre') THEN
        RAISE EXCEPTION 'Mode de paiement invalide.';
    END IF;

    SELECT r.id, r.event_id, r.member_id, r.amount_due, r.total_paid, r.payment_status
    INTO v_reg
    FROM public.sbc_event_registrations r
    WHERE r.id = p_registration_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Inscription introuvable.';
    END IF;

    IF v_reg.payment_status = 'paid' THEN
        RAISE EXCEPTION 'Cette inscription est déjà validée.';
    END IF;

    IF v_reg.payment_status = 'cancelled' THEN
        RAISE EXCEPTION 'Impossible de valider une inscription annulée.';
    END IF;

    v_db_method := CASE
        WHEN p_payment_method IN ('bank_transfer', 'virement') THEN 'virement'
        WHEN p_payment_method = 'cash' THEN 'cash'
        ELSE 'autre'
    END;

    v_effective_paid := CASE
        WHEN p_payment_method = 'free' THEN 0.00
        ELSE ROUND(COALESCE(NULLIF(v_reg.amount_due, 0), v_reg.total_paid, 0), 2)
    END;

    UPDATE public.sbc_event_registrations
    SET payment_status = 'paid',
        payment_method = v_db_method,
        total_paid = v_effective_paid,
        validated_by = v_uid,
        validated_at = v_now
    WHERE id = p_registration_id;

    SELECT title INTO v_event_title FROM public.sbc_events WHERE id = v_reg.event_id;
    SELECT UPPER(COALESCE(last_name, '')) || ' ' || COALESCE(first_name, ''), buvette_status
    INTO v_pilot_name, v_buvette_status
    FROM public.sbc_members
    WHERE id = v_reg.member_id;

    IF v_effective_paid > 0 THEN
        INSERT INTO public.accounting_transactions (
            date, type, category, payment_method, amount,
            description, source_type, source_id, entry_key, author_id
        )
        VALUES (
            v_now::date,
            'RECETTE',
            'COURSE',
            CASE WHEN v_db_method = 'cash' THEN 'ESPECES' ELSE 'BANQUE' END,
            v_effective_paid,
            btrim('Course ' || COALESCE(v_event_title, '') || ' - ' || COALESCE(btrim(v_pilot_name), 'Pilote')),
            'EVENT_REGISTRATION',
            p_registration_id,
            'BASE',
            v_uid
        )
        ON CONFLICT (source_type, source_id)
        WHERE source_type = 'EVENT_REGISTRATION' AND source_id IS NOT NULL
        DO NOTHING;
    END IF;

    IF v_buvette_status = 'pending' THEN
        PERFORM set_config('request.jwt.claim.sub', '', true);
        PERFORM set_config('request.jwt.claims', '', true);

        UPDATE public.sbc_members
        SET buvette_status = 'active',
            updated_at = v_now
        WHERE id = v_reg.member_id;

        PERFORM set_config('request.jwt.claim.sub', COALESCE(v_prev_sub, ''), true);
        PERFORM set_config('request.jwt.claims', COALESCE(v_prev_claims, ''), true);
    END IF;

    RETURN jsonb_build_object(
        'registration_id', p_registration_id,
        'total_paid', v_effective_paid
    );
END;
$$;

REVOKE ALL ON FUNCTION public.validate_event_registration_atomic(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.validate_event_registration_atomic(uuid, text) TO authenticated;

-- ------------------------------------------------------------------------------
-- 4. RPC atomique : Clôture Z buvette (conserve la règle Lot 4 sur AJUSTEMENT/REPRISE_SOLDE)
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
    v_authorized boolean := false;
    v_now timestamptz := now();
    v_session record;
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
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Authentification requise.';
    END IF;

    SELECT EXISTS (
        SELECT 1
        FROM public.sbc_members m
        WHERE m.id = v_uid
          AND (
              m.role::text = 'admin'
              OR (
                  m.role::text = 'referent'
                  AND COALESCE((m.referent_permissions->>'can_manage_bar')::boolean, false) = true
              )
          )
    ) INTO v_authorized;

    IF NOT v_authorized THEN
        RAISE EXCEPTION 'Accès refusé : permission gestion buvette requise.';
    END IF;

    IF p_closing_cash_counted IS NULL OR p_closing_cash_counted < 0 THEN
        RAISE EXCEPTION 'Montant de caisse compté invalide.';
    END IF;

    SELECT id, opening_cash, opened_at, status, notes
    INTO v_session
    FROM public.bar_sessions
    WHERE id = p_session_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Session introuvable.';
    END IF;

    IF v_session.status <> 'OPEN' THEN
        RAISE EXCEPTION 'Cette session de caisse est déjà clôturée.';
    END IF;

    SELECT
        COALESCE(SUM(CASE WHEN payment_method = 'CASH' THEN total_amount ELSE 0 END), 0),
        COALESCE(SUM(CASE WHEN payment_method = 'PAYCONIQ' THEN total_amount ELSE 0 END), 0),
        COALESCE(SUM(CASE WHEN payment_method = 'WALLET' THEN total_amount ELSE 0 END), 0),
        COALESCE(SUM(CASE WHEN payment_method = 'TAB' THEN total_amount ELSE 0 END), 0)
    INTO v_cash_sales, v_payconiq_sales, v_wallet_sales, v_tab_sales
    FROM public.bar_orders
    WHERE session_id = p_session_id;

    -- Mouvements de compte (ESPECES / PAYCONIQ / BANQUE uniquement — exclut AJUSTEMENT / REPRISE_SOLDE)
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
      AND channel = 'POS'
      AND created_at >= v_session.opened_at
      AND created_at <= v_now;

    v_expected_cash := ROUND(COALESCE(v_session.opening_cash, 0) + v_cash_sales + v_cash_movements, 2);
    v_counted := ROUND(p_closing_cash_counted, 2);
    v_cash_diff := ROUND(v_counted - v_expected_cash, 2);
    v_total_sales := ROUND(v_cash_sales + v_payconiq_sales + v_wallet_sales + v_tab_sales, 2);

    IF v_orphan_count > 0 THEN
        v_orphan_note := '[Alerte: ' || v_orphan_count || ' commande(s) POS sans session détectée(s) — Cash '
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
        description, source_type, source_id, entry_key, author_id
    )
    SELECT v_now::date, 'RECETTE', 'BUVETTE', e.method, e.amount, e.descr, 'BAR_SESSION', p_session_id, e.ekey, v_uid
    FROM (VALUES
        ('ESPECES',  ROUND(v_cash_sales, 2),         'Recette Buvette Espèces - Clôture Z #' || v_short_id,         'POS_CASH'),
        ('PAYCONIQ', ROUND(v_payconiq_sales, 2),     'Recette Buvette Payconiq - Clôture Z #' || v_short_id,        'POS_PAYCONIQ'),
        ('ESPECES',  ROUND(v_cash_movements, 2),     'Recharges & Ardoises Espèces - Clôture Z #' || v_short_id,    'ACC_CASH'),
        ('PAYCONIQ', ROUND(v_payconiq_movements, 2), 'Recharges & Ardoises Payconiq - Clôture Z #' || v_short_id,   'ACC_PAYCONIQ'),
        ('BANQUE',   ROUND(v_bank_movements, 2),     'Recharges & Ardoises Virement - Clôture Z #' || v_short_id,   'ACC_BANK')
    ) AS e(method, amount, descr, ekey)
    WHERE e.amount > 0
    ON CONFLICT (source_type, source_id, entry_key)
    WHERE source_type = 'BAR_SESSION' AND source_id IS NOT NULL AND entry_key IS NOT NULL
    DO NOTHING;

    RETURN jsonb_build_object(
        'session_id', p_session_id,
        'expected_cash', v_expected_cash,
        'cash_difference', v_cash_diff,
        'total_sales', v_total_sales,
        'orphan_orders_count', v_orphan_count
    );
END;
$$;

REVOKE ALL ON FUNCTION public.close_bar_session_atomic(uuid, numeric, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.close_bar_session_atomic(uuid, numeric, text, jsonb) TO authenticated;
