-- ==============================================================================
-- MIGRATION LOT 1 : SÉCURITÉ RLS, CODE CADENAS, GPS, SOLDE BUVETTE & RGPD
-- ==============================================================================
-- Script idempotent à exécuter dans Supabase SQL Editor.
-- ==============================================================================

-- ==============================================================================
-- 1. VERROUILLAGE DE public.sbc_club_config (Code Cadenas)
-- ==============================================================================
ALTER TABLE public.sbc_club_config ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Lecture publique de la configuration du club" ON public.sbc_club_config;
DROP POLICY IF EXISTS "Lecture admin de la configuration du club" ON public.sbc_club_config;
CREATE POLICY "Lecture admin de la configuration du club"
ON public.sbc_club_config
FOR SELECT
TO authenticated
USING (public.is_sbc_admin());

-- RPC sécurisée : renvoie lock_code uniquement aux membres payants, référents ou admins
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
              m.payment_status = 'paid'
              OR m.role::text IN ('admin', 'referent')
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

-- ==============================================================================
-- 2. MASQUAGE DES COORDONNÉES GPS SUR public.sbc_presence
-- ==============================================================================
ALTER TABLE public.sbc_presence ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Lecture publique des presences actives et publiques" ON public.sbc_presence;
DROP POLICY IF EXISTS "Lecture complete des presences pour les membres payants" ON public.sbc_presence;
DROP POLICY IF EXISTS "Les membres peuvent lire leur propre historique de presence" ON public.sbc_presence;
DROP POLICY IF EXISTS "Les admins peuvent lire toutes les presences" ON public.sbc_presence;

CREATE POLICY "Les membres peuvent lire leur propre historique de presence"
ON public.sbc_presence
FOR SELECT
TO authenticated
USING (auth.uid() = member_id);

CREATE POLICY "Les admins peuvent lire toutes les presences"
ON public.sbc_presence
FOR SELECT
TO authenticated
USING (public.is_sbc_admin());

-- RPC publique sans aucune donnée de géolocalisation (latitude / longitude exclues)
CREATE OR REPLACE FUNCTION public.get_public_track_presence()
RETURNS TABLE (
    id uuid,
    member_id uuid,
    first_name text,
    last_name text,
    license_number text,
    check_in_time timestamptz,
    check_in_type text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT
        p.id,
        p.member_id,
        m.first_name,
        m.last_name,
        m.license_number,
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

-- ==============================================================================
-- 3. INTÉGRITÉ FINANCIÈRE : sbc_members (wallet/tab) & membership_payments
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.sbc_protect_sensitive_member_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    -- Autoriser les opérations système (service_role / SQL editor où auth.uid() IS NULL) et les admins
    IF auth.uid() IS NULL OR public.is_sbc_admin() THEN
        RETURN NEW;
    END IF;

    IF TG_OP = 'INSERT' THEN
        IF NEW.role::text IN ('admin', 'referent') THEN
            RAISE EXCEPTION 'Accès refusé : impossible de s''attribuer un rôle privilégié à l''inscription.';
        END IF;
        RETURN NEW;
    END IF;

    IF TG_OP = 'UPDATE' THEN
        IF NEW.role IS DISTINCT FROM OLD.role
           OR NEW.permissions IS DISTINCT FROM OLD.permissions
           OR NEW.referent_permissions IS DISTINCT FROM OLD.referent_permissions
           OR NEW.payment_status IS DISTINCT FROM OLD.payment_status
           OR NEW.wallet_balance IS DISTINCT FROM OLD.wallet_balance
           OR NEW.tab_balance IS DISTINCT FROM OLD.tab_balance THEN
            RAISE EXCEPTION 'Accès refusé : modification des colonnes sensibles ou financières réservée aux administrateurs.';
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

-- Clause WITH CHECK stricte sur membership_payments
ALTER TABLE public.membership_payments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Les membres peuvent modifier leur demande en attente" ON public.membership_payments;
CREATE POLICY "Les membres peuvent modifier leur demande en attente"
ON public.membership_payments
FOR UPDATE
TO authenticated
USING (
    (user_id = auth.uid() AND status = 'pending')
    OR public.is_sbc_admin()
)
WITH CHECK (
    public.is_sbc_admin()
    OR (
        user_id = auth.uid()
        AND status = 'pending'
        AND validated_by IS NULL
        AND validated_at IS NULL
    )
);

-- ==============================================================================
-- 4. DÉSINSCRIPTION RGPD SANS CONNEXION (/unsubscribe)
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.unsubscribe_by_token(
    p_token uuid,
    p_category text DEFAULT 'all'
)
RETURNS TABLE (
    success boolean,
    member_name text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_first text;
    v_last text;
    v_id uuid;
BEGIN
    IF p_token IS NULL THEN
        RETURN QUERY SELECT false, NULL::text;
        RETURN;
    END IF;

    SELECT m.id, m.first_name, m.last_name
    INTO v_id, v_first, v_last
    FROM public.sbc_members m
    WHERE m.unsubscribe_token = p_token
    LIMIT 1;

    IF v_id IS NULL THEN
        RETURN QUERY SELECT false, NULL::text;
        RETURN;
    END IF;

    IF p_category = 'events' THEN
        UPDATE public.sbc_members
        SET consent_email_events = false,
            consent_updated_at = now()
        WHERE id = v_id;
    ELSIF p_category = 'news' THEN
        UPDATE public.sbc_members
        SET consent_email_club_news = false,
            consent_updated_at = now()
        WHERE id = v_id;
    ELSE
        UPDATE public.sbc_members
        SET consent_email_club_news = false,
            consent_email_events = false,
            consent_updated_at = now()
        WHERE id = v_id;
    END IF;

    RETURN QUERY SELECT true, TRIM(CONCAT(COALESCE(v_first, ''), ' ', COALESCE(v_last, '')));
END;
$$;

REVOKE ALL ON FUNCTION public.unsubscribe_by_token(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.unsubscribe_by_token(uuid, text) TO anon, authenticated;
