-- ==============================================================================
-- MIGRATION SÉCURITÉ LOT #2 : RPC atomiques portefeuille & ardoise buvette
-- ==============================================================================
-- Élimine les race conditions (TOCTOU) sur topUpMemberWallet et settleMemberTab
-- grâce à un verrouillage ligne SELECT ... FOR UPDATE dans la transaction SQL.
-- Script idempotent à exécuter dans Supabase SQL Editor.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. public.top_up_member_wallet_atomic()
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.top_up_member_wallet_atomic(
    p_member_id uuid,
    p_amount numeric,
    p_payment_method text,
    p_note text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_caller_id uuid := auth.uid();
    v_caller record;
    v_target record;
    v_is_admin boolean := false;
    v_is_bar_referent boolean := false;
    v_is_adjustment boolean := false;
    v_register_id uuid := NULL;
    v_session_id uuid := NULL;
    v_amount numeric(10, 2);
    v_applied_to_tab numeric(10, 2);
    v_new_tab numeric(10, 2);
    v_remaining numeric(10, 2);
    v_new_wallet numeric(10, 2);
BEGIN
    IF v_caller_id IS NULL THEN
        RAISE EXCEPTION 'Authentification requise.';
    END IF;

    IF p_member_id IS NULL THEN
        RAISE EXCEPTION 'Membre cible invalide.';
    END IF;

    IF p_amount IS NULL OR p_amount <= 0 THEN
        RAISE EXCEPTION 'Le montant doit être strictement positif.';
    END IF;

    IF p_payment_method NOT IN ('ESPECES', 'BANQUE', 'PAYCONIQ', 'AJUSTEMENT', 'REPRISE_SOLDE') THEN
        RAISE EXCEPTION 'Mode de paiement invalide.';
    END IF;

    SELECT id, role::text AS role_text, referent_permissions, assigned_register_id
    INTO v_caller
    FROM public.sbc_members
    WHERE id = v_caller_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Compte appelant introuvable.';
    END IF;

    v_is_admin := (v_caller.role_text = 'admin');
    v_is_bar_referent := (
        v_caller.role_text = 'referent'
        AND COALESCE((v_caller.referent_permissions->>'can_manage_bar')::boolean, false) = true
    );

    IF NOT v_is_admin AND NOT v_is_bar_referent THEN
        RAISE EXCEPTION 'Accès refusé : permission can_manage_bar requise.';
    END IF;

    v_is_adjustment := p_payment_method IN ('AJUSTEMENT', 'REPRISE_SOLDE');
    IF v_is_adjustment AND NOT v_is_admin THEN
        RAISE EXCEPTION 'Les ajustements et reprises de solde sont réservés aux Administrateurs.';
    END IF;

    IF v_is_admin THEN
        SELECT id INTO v_register_id
        FROM public.bar_registers
        WHERE code = 'ADMIN'
        LIMIT 1;
    ELSE
        v_register_id := v_caller.assigned_register_id;
        IF p_payment_method = 'ESPECES' AND v_register_id IS NULL THEN
            RAISE EXCEPTION 'Aucune caisse ne vous est assignée pour encaisser en espèces.';
        END IF;
    END IF;

    -- Verrouillage exclusif de la ligne membre cible (anti-TOCTOU)
    SELECT id, COALESCE(wallet_balance, 0) AS wallet_balance, COALESCE(tab_balance, 0) AS tab_balance
    INTO v_target
    FROM public.sbc_members
    WHERE id = p_member_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Membre introuvable.';
    END IF;

    v_amount := ROUND(p_amount, 2);
    v_applied_to_tab := ROUND(LEAST(v_target.tab_balance, v_amount), 2);
    v_new_tab := ROUND(GREATEST(0, v_target.tab_balance - v_applied_to_tab), 2);
    v_remaining := ROUND(v_amount - v_applied_to_tab, 2);
    v_new_wallet := ROUND(v_target.wallet_balance + v_remaining, 2);

    UPDATE public.sbc_members
    SET wallet_balance = v_new_wallet,
        tab_balance = v_new_tab,
        updated_at = now()
    WHERE id = p_member_id;

    IF NOT v_is_adjustment AND v_register_id IS NOT NULL THEN
        SELECT id INTO v_session_id
        FROM public.bar_sessions
        WHERE status = 'OPEN'
          AND register_id = v_register_id
        LIMIT 1;
    END IF;

    IF v_applied_to_tab > 0 THEN
        INSERT INTO public.bar_account_movements (
            session_id, register_id, member_id, type, payment_method, amount, note, admin_id
        ) VALUES (
            v_session_id,
            CASE WHEN v_is_adjustment THEN NULL ELSE v_register_id END,
            p_member_id,
            'TAB_SETTLEMENT',
            p_payment_method,
            v_applied_to_tab,
            NULLIF(TRIM(COALESCE(p_note, '')), ''),
            v_caller_id
        );
    END IF;

    IF v_remaining > 0 THEN
        INSERT INTO public.bar_account_movements (
            session_id, register_id, member_id, type, payment_method, amount, note, admin_id
        ) VALUES (
            v_session_id,
            CASE WHEN v_is_adjustment THEN NULL ELSE v_register_id END,
            p_member_id,
            'TOP_UP',
            p_payment_method,
            v_remaining,
            NULLIF(TRIM(COALESCE(p_note, '')), ''),
            v_caller_id
        );
    END IF;

    RETURN jsonb_build_object(
        'new_wallet_balance', v_new_wallet,
        'new_tab_balance', v_new_tab,
        'applied_to_tab', v_applied_to_tab,
        'remaining_credit', v_remaining
    );
END;
$$;

REVOKE ALL ON FUNCTION public.top_up_member_wallet_atomic(uuid, numeric, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.top_up_member_wallet_atomic(uuid, numeric, text, text) TO authenticated;

-- ------------------------------------------------------------------------------
-- 2. public.settle_member_tab_atomic()
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.settle_member_tab_atomic(
    p_member_id uuid,
    p_amount numeric,
    p_payment_method text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_caller_id uuid := auth.uid();
    v_caller record;
    v_target record;
    v_is_admin boolean := false;
    v_is_bar_referent boolean := false;
    v_register_id uuid := NULL;
    v_session_id uuid := NULL;
    v_amount numeric(10, 2);
    v_applied numeric(10, 2);
    v_new_tab numeric(10, 2);
BEGIN
    IF v_caller_id IS NULL THEN
        RAISE EXCEPTION 'Authentification requise.';
    END IF;

    IF p_member_id IS NULL THEN
        RAISE EXCEPTION 'Membre cible invalide.';
    END IF;

    IF p_amount IS NULL OR p_amount <= 0 THEN
        RAISE EXCEPTION 'Le montant doit être strictement positif.';
    END IF;

    IF p_payment_method NOT IN ('ESPECES', 'BANQUE', 'PAYCONIQ') THEN
        RAISE EXCEPTION 'Mode de paiement invalide.';
    END IF;

    SELECT id, role::text AS role_text, referent_permissions, assigned_register_id
    INTO v_caller
    FROM public.sbc_members
    WHERE id = v_caller_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Compte appelant introuvable.';
    END IF;

    v_is_admin := (v_caller.role_text = 'admin');
    v_is_bar_referent := (
        v_caller.role_text = 'referent'
        AND COALESCE((v_caller.referent_permissions->>'can_manage_bar')::boolean, false) = true
    );

    IF NOT v_is_admin AND NOT v_is_bar_referent THEN
        RAISE EXCEPTION 'Accès refusé : permission can_manage_bar requise.';
    END IF;

    IF v_is_admin THEN
        SELECT id INTO v_register_id
        FROM public.bar_registers
        WHERE code = 'ADMIN'
        LIMIT 1;
    ELSE
        v_register_id := v_caller.assigned_register_id;
        IF p_payment_method = 'ESPECES' AND v_register_id IS NULL THEN
            RAISE EXCEPTION 'Aucune caisse ne vous est assignée pour encaisser en espèces.';
        END IF;
    END IF;

    -- Verrouillage exclusif de la ligne membre cible (anti-TOCTOU)
    SELECT id, COALESCE(tab_balance, 0) AS tab_balance
    INTO v_target
    FROM public.sbc_members
    WHERE id = p_member_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Membre introuvable.';
    END IF;

    v_amount := ROUND(p_amount, 2);
    v_applied := ROUND(LEAST(v_target.tab_balance, v_amount), 2);
    IF v_applied <= 0 THEN
        RAISE EXCEPTION 'Aucune ardoise à régler pour ce membre.';
    END IF;

    v_new_tab := ROUND(GREATEST(0, v_target.tab_balance - v_applied), 2);

    UPDATE public.sbc_members
    SET tab_balance = v_new_tab,
        updated_at = now()
    WHERE id = p_member_id;

    IF v_register_id IS NOT NULL THEN
        SELECT id INTO v_session_id
        FROM public.bar_sessions
        WHERE status = 'OPEN'
          AND register_id = v_register_id
        LIMIT 1;
    END IF;

    INSERT INTO public.bar_account_movements (
        session_id, register_id, member_id, type, payment_method, amount, admin_id
    ) VALUES (
        v_session_id,
        v_register_id,
        p_member_id,
        'TAB_SETTLEMENT',
        p_payment_method,
        v_applied,
        v_caller_id
    );

    RETURN jsonb_build_object(
        'new_tab_balance', v_new_tab,
        'applied_amount', v_applied
    );
END;
$$;

REVOKE ALL ON FUNCTION public.settle_member_tab_atomic(uuid, numeric, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.settle_member_tab_atomic(uuid, numeric, text) TO authenticated;
