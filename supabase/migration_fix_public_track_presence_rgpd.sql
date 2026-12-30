-- ==============================================================================
-- MIGRATION SÉCURITÉ LOT #1 : RGPD get_public_track_presence() & blacklist oracle
-- ==============================================================================
-- 1. Retire license_number et member_id de la RPC publique get_public_track_presence()
--    (conserve uniquement id, first_name, last_name, check_in_time, check_in_type).
-- 2. Uniformise le message renvoyé par check_blacklist_status() pour limiter l'oracle.
-- Script idempotent à exécuter dans Supabase SQL Editor.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. public.get_public_track_presence() : suppression de member_id et license_number
-- ------------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.get_public_track_presence();

CREATE FUNCTION public.get_public_track_presence()
RETURNS TABLE (
    id uuid,
    first_name text,
    last_name text,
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

-- ------------------------------------------------------------------------------
-- 2. public.check_blacklist_status() : message générique (anti-oracle)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.check_blacklist_status(
    check_email TEXT DEFAULT NULL,
    check_first_name TEXT DEFAULT NULL,
    check_last_name TEXT DEFAULT NULL,
    check_license_number TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_found boolean := false;
    v_generic_message CONSTANT TEXT := 'Votre demande d''inscription n''a pas été retenue par l''Organe d''Administration du Seraing Buggy Club (ASBL), conformément aux statuts du club.';
    clean_email TEXT := lower(trim(coalesce(check_email, '')));
    clean_fname TEXT := lower(trim(coalesce(check_first_name, '')));
    clean_lname TEXT := lower(trim(coalesce(check_last_name, '')));
    clean_lic   TEXT := trim(coalesce(check_license_number, ''));
BEGIN
    IF clean_email <> '' THEN
        SELECT EXISTS (
            SELECT 1 FROM public.blacklist WHERE lower(trim(email)) = clean_email
        ) INTO v_found;
    END IF;

    IF NOT v_found AND clean_lic <> '' THEN
        SELECT EXISTS (
            SELECT 1 FROM public.blacklist WHERE upper(trim(license_number)) = upper(clean_lic)
        ) INTO v_found;
    END IF;

    IF NOT v_found AND clean_fname <> '' AND clean_lname <> '' THEN
        SELECT EXISTS (
            SELECT 1
            FROM public.blacklist
            WHERE lower(trim(first_name)) = clean_fname
              AND lower(trim(last_name)) = clean_lname
        ) INTO v_found;
    END IF;

    IF v_found THEN
        RETURN jsonb_build_object(
            'isBlacklisted', true,
            'message', v_generic_message
        );
    END IF;

    RETURN jsonb_build_object('isBlacklisted', false);
END;
$$;

REVOKE ALL ON FUNCTION public.check_blacklist_status(TEXT, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.check_blacklist_status(TEXT, TEXT, TEXT, TEXT) TO anon, authenticated;
