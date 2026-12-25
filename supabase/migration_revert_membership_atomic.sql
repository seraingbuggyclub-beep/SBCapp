-- ==============================================================================
-- Migration : Réversion atomique d'un paiement de cotisation
-- Date : 2026-12-25
-- Seraing Buggy Club (ASBL)
-- Script idempotent (exécutable plusieurs fois sans erreur)
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.revert_membership_payment_atomic(
    p_payment_id uuid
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
    v_member_role text;
    v_has_other_paid boolean := false;
    v_has_paid_event boolean := false;
    v_member_reverted boolean := false;
    v_prev_sub text := current_setting('request.jwt.claim.sub', true);
    v_prev_claims text := current_setting('request.jwt.claims', true);
BEGIN
    IF v_uid IS NULL OR NOT public.is_sbc_admin() THEN
        RAISE EXCEPTION 'Action réservée aux administrateurs.';
    END IF;

    SELECT id, user_id, year
    INTO v_payment
    FROM public.membership_payments
    WHERE id = p_payment_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Paiement introuvable.';
    END IF;

    -- 1. Remettre le paiement en pending
    UPDATE public.membership_payments
    SET status = 'pending',
        validated_by = NULL,
        validated_at = NULL,
        updated_at = v_now
    WHERE id = p_payment_id;

    -- 2. Recalculer payment_status / role / buvette_status pour l'année en cours
    IF v_payment.year <= v_current_year THEN
        SELECT role::text
        INTO v_member_role
        FROM public.sbc_members
        WHERE id = v_payment.user_id;

        SELECT EXISTS (
            SELECT 1
            FROM public.membership_payments
            WHERE user_id = v_payment.user_id
              AND year = v_current_year
              AND status = 'paid'
              AND id <> p_payment_id
        ) INTO v_has_other_paid;

        SELECT EXISTS (
            SELECT 1
            FROM public.sbc_event_registrations
            WHERE member_id = v_payment.user_id
              AND payment_status = 'paid'
              AND validated_at >= make_timestamptz(v_current_year, 1, 1, 0, 0, 0, 'UTC')
        ) INTO v_has_paid_event;

        IF NOT v_has_other_paid THEN
            PERFORM set_config('request.jwt.claim.sub', '', true);
            PERFORM set_config('request.jwt.claims', '', true);

            IF v_member_role IN ('admin', 'referent') THEN
                UPDATE public.sbc_members
                SET payment_status = 'pending',
                    updated_at = v_now
                WHERE id = v_payment.user_id;
            ELSE
                UPDATE public.sbc_members
                SET payment_status = 'pending',
                    role = (CASE WHEN v_has_paid_event THEN 'daily_member' ELSE 'visitor' END)::public.sbc_role,
                    buvette_status = 'active',
                    updated_at = v_now
                WHERE id = v_payment.user_id;
            END IF;

            PERFORM set_config('request.jwt.claim.sub', COALESCE(v_prev_sub, ''), true);
            PERFORM set_config('request.jwt.claims', COALESCE(v_prev_claims, ''), true);
            v_member_reverted := true;
        END IF;
    END IF;

    -- 3. Supprimer l'écriture comptable liée
    DELETE FROM public.accounting_transactions
    WHERE source_type = 'MEMBERSHIP'
      AND source_id = p_payment_id;

    RETURN jsonb_build_object(
        'payment_id', p_payment_id,
        'year', v_payment.year,
        'member_reverted', v_member_reverted
    );
END;
$$;

REVOKE ALL ON FUNCTION public.revert_membership_payment_atomic(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.revert_membership_payment_atomic(uuid) TO authenticated;
