-- ==============================================================================
-- Migration : Annulation sécurisée par le pilote d'une demande d'adhésion pending
-- Date : 2027-01-01
-- Seraing Buggy Club (ASBL)
-- Script idempotent (exécutable plusieurs fois sans erreur)
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.cancel_my_pending_membership(p_year integer)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_uid uuid := auth.uid();
    v_deleted_id uuid;
    v_prev_sub text := current_setting('request.jwt.claim.sub', true);
    v_prev_claims text := current_setting('request.jwt.claims', true);
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Authentification requise.';
    END IF;

    IF p_year IS NULL OR p_year < 2020 OR p_year > 2100 THEN
        RAISE EXCEPTION 'Année de saison invalide.';
    END IF;

    DELETE FROM public.membership_payments
    WHERE user_id = v_uid
      AND year = p_year
      AND status = 'pending'
    RETURNING id INTO v_deleted_id;

    IF v_deleted_id IS NULL THEN
        RAISE EXCEPTION 'Aucune demande en attente trouvée pour cette saison.';
    END IF;

    -- Remet payment_status en cohérence uniquement s'il était à 'pending'
    -- Ne touche JAMAIS à buvette_status, wallet_balance ou tab_balance
    IF NOT EXISTS (
        SELECT 1 FROM public.membership_payments
        WHERE user_id = v_uid
          AND year = p_year
          AND status = 'paid'
    ) THEN
        PERFORM set_config('request.jwt.claim.sub', '', true);
        PERFORM set_config('request.jwt.claims', '', true);

        UPDATE public.sbc_members
        SET payment_status = 'expired',
            updated_at = now()
        WHERE id = v_uid
          AND payment_status = 'pending';

        PERFORM set_config('request.jwt.claim.sub', COALESCE(v_prev_sub, ''), true);
        PERFORM set_config('request.jwt.claims', COALESCE(v_prev_claims, ''), true);
    END IF;

    RETURN jsonb_build_object(
        'cancelled_payment_id', v_deleted_id,
        'year', p_year
    );
END;
$$;

REVOKE ALL ON FUNCTION public.cancel_my_pending_membership(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_my_pending_membership(integer) TO authenticated;
