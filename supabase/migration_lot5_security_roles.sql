-- ==============================================================================
-- Migration Lot 5 : Sécurité, Rôles, Code Cadenas & RGPD
-- Date : 2026-12-24
-- Seraing Buggy Club (ASBL)
-- Script idempotent (exécutable plusieurs fois sans erreur)
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Trigger sbc_protect_sensitive_member_columns :
--    Protège referent_contract_* et membership_choice contre les UPDATE directs
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.sbc_protect_sensitive_member_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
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

        NEW.payment_status := 'pending';
        NEW.buvette_status := CASE
            WHEN NEW.role::text IN ('visitor', 'daily_member') THEN 'active'
            ELSE 'pending'
        END;
        NEW.wallet_balance := 0.00;
        NEW.tab_balance := 0.00;
        NEW.permissions := NULL;
        NEW.referent_permissions := NULL;
        NEW.referent_contract_signed_at := NULL;
        NEW.referent_contract_ip := NULL;
        NEW.referent_contract_version := NULL;
        RETURN NEW;
    END IF;

    IF TG_OP = 'UPDATE' THEN
        IF NEW.role IS DISTINCT FROM OLD.role
           OR NEW.permissions IS DISTINCT FROM OLD.permissions
           OR NEW.referent_permissions IS DISTINCT FROM OLD.referent_permissions
           OR NEW.payment_status IS DISTINCT FROM OLD.payment_status
           OR NEW.buvette_status IS DISTINCT FROM OLD.buvette_status
           OR NEW.wallet_balance IS DISTINCT FROM OLD.wallet_balance
           OR NEW.tab_balance IS DISTINCT FROM OLD.tab_balance
           OR NEW.membership_choice IS DISTINCT FROM OLD.membership_choice
           OR NEW.referent_contract_signed_at IS DISTINCT FROM OLD.referent_contract_signed_at
           OR NEW.referent_contract_ip IS DISTINCT FROM OLD.referent_contract_ip
           OR NEW.referent_contract_version IS DISTINCT FROM OLD.referent_contract_version THEN
            RAISE EXCEPTION 'Accès refusé : modification des rôles, statuts, soldes, formule ou contrat réservée aux administrateurs.';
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

-- ------------------------------------------------------------------------------
-- 2. RPC SECURITY DEFINER : signature contrôlée de la convention référent
--    Uniquement pour auth.uid(), avec vérification du rôle referent (ou admin).
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.sign_referent_contract(
    p_version text,
    p_client_ip text DEFAULT 'App-Session-Cert'
)
RETURNS timestamptz
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_uid uuid := auth.uid();
    v_role text;
    v_now timestamptz := now();
    v_prev_sub text := current_setting('request.jwt.claim.sub', true);
    v_prev_claims text := current_setting('request.jwt.claims', true);
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Authentification requise.';
    END IF;

    IF p_version IS NULL OR btrim(p_version) = '' THEN
        RAISE EXCEPTION 'Version de convention invalide.';
    END IF;

    SELECT m.role::text
    INTO v_role
    FROM public.sbc_members m
    WHERE m.id = v_uid;

    IF v_role IS NULL OR v_role NOT IN ('referent', 'admin') THEN
        RAISE EXCEPTION 'Accès refusé : rôle référent requis pour signer la convention.';
    END IF;

    -- Autorise temporairement la mise à jour protégée par le trigger (strictement id = v_uid)
    PERFORM set_config('request.jwt.claim.sub', '', true);
    PERFORM set_config('request.jwt.claims', '', true);

    UPDATE public.sbc_members
    SET referent_contract_signed_at = v_now,
        referent_contract_ip = COALESCE(NULLIF(btrim(p_client_ip), ''), 'App-Session-Cert'),
        referent_contract_version = btrim(p_version),
        updated_at = v_now
    WHERE id = v_uid;

    PERFORM set_config('request.jwt.claim.sub', COALESCE(v_prev_sub, ''), true);
    PERFORM set_config('request.jwt.claims', COALESCE(v_prev_claims, ''), true);

    RETURN v_now;
END;
$$;

REVOKE ALL ON FUNCTION public.sign_referent_contract(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sign_referent_contract(text, text) TO authenticated;

-- ------------------------------------------------------------------------------
-- 3. RPC sbc_verify_lock_code : révoquer et supprimer (inutilisée dans src/)
-- ------------------------------------------------------------------------------
DO $$
BEGIN
    IF to_regprocedure('public.sbc_verify_lock_code(text)') IS NOT NULL THEN
        EXECUTE 'REVOKE ALL ON FUNCTION public.sbc_verify_lock_code(text) FROM PUBLIC, anon, authenticated';
        EXECUTE 'DROP FUNCTION public.sbc_verify_lock_code(text)';
    END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 4. RGPD : retirer license_number de la sortie publique get_public_track_presence()
-- ------------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.get_public_track_presence();

CREATE OR REPLACE FUNCTION public.get_public_track_presence()
RETURNS TABLE (
    id uuid,
    member_id uuid,
    first_name text,
    last_name text,
    check_in_time timestamptz,
    check_in_type text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT
        p.id,
        p.member_id,
        m.first_name,
        m.last_name,
        p.check_in_time,
        p.check_in_type::text
    FROM public.sbc_presence p
    LEFT JOIN public.sbc_members m ON m.id = p.member_id
    WHERE p.is_active = true
      AND p.is_public = true
    ORDER BY p.check_in_time DESC;
$$;

REVOKE ALL ON FUNCTION public.get_public_track_presence() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_track_presence() TO anon, authenticated;
