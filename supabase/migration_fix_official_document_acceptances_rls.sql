-- ==============================================================================
-- Migration : Correctif RLS sur official_document_acceptances
-- Date : 2027-01-02
-- Seraing Buggy Club (ASBL)
-- Script idempotent : autorise tous les utilisateurs authentifiés à valider
-- la version actuellement publiée du ROI / Charte sans exposer les brouillons.
-- ==============================================================================

-- 1. Helper SECURITY DEFINER : vérifie la version publiée sans contourner la protection des brouillons
CREATE OR REPLACE FUNCTION public.is_published_official_document_version(
  p_document_id uuid,
  p_version integer
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.official_documents d
    WHERE d.id = p_document_id
      AND d.status = 'publie'
      AND d.current_version = p_version
  );
$$;

REVOKE ALL ON FUNCTION public.is_published_official_document_version(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_published_official_document_version(uuid, integer) TO authenticated;

-- 2. SELECT : chaque utilisateur lit ses propres acceptations (admins lisent tout)
DROP POLICY IF EXISTS "official_document_acceptances_select" ON public.official_document_acceptances;
CREATE POLICY "official_document_acceptances_select"
  ON public.official_document_acceptances FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id OR public.is_sbc_admin());

-- 3. INSERT : tout utilisateur authentifié (admin, referent, member, visitor, daily_member)
--    peut insérer SA propre acceptation sur la version actuellement publiée
DROP POLICY IF EXISTS "official_document_acceptances_insert" ON public.official_document_acceptances;
CREATE POLICY "official_document_acceptances_insert"
  ON public.official_document_acceptances FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND public.is_published_official_document_version(document_id, version)
  );
