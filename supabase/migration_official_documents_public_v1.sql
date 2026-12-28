-- ==============================================================================
-- Migration : Lecture publique des documents officiels publiés & bascule v1
-- - Ouvre public_official_documents aux rôles anon et authenticated (dont daily_member)
--   en filtrant STRICTEMENT status = 'publie' et sans exposer les colonnes draft_*.
-- - Ouvre get_public_referents_list() à anon et authenticated (nom, prénom,
--   permissions/pistes et roi_reference_title uniquement ; zéro email/téléphone).
-- - Publie en v1 roi et charte_bienveillance s'ils sont encore en brouillon
--   et archive leur snapshot dans official_document_versions.
-- - Rattrapage silencieux dans official_document_acceptances pour les membres
--   ayant déjà sbc_members.roi_accepted = true sur la v1 du ROI (pas de blocage
--   massif ni d'email de masse lors de cette bascule initiale).
-- Script idempotent (à exécuter dans le SQL Editor Supabase).
-- ==============================================================================

-- 1. Lecture publique (anon + authenticated, daily_member inclus) des seuls documents publiés
CREATE OR REPLACE FUNCTION public.get_published_official_documents()
RETURNS TABLE (
  id uuid,
  slug text,
  title text,
  content text,
  paper_format text,
  orientation text,
  current_version integer,
  change_summary text,
  requires_revalidation boolean,
  published_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    d.id,
    d.slug,
    d.title,
    d.content,
    d.paper_format,
    d.orientation,
    d.current_version,
    d.change_summary,
    d.requires_revalidation,
    d.published_at
  FROM public.official_documents d
  WHERE d.status = 'publie'
  ORDER BY d.slug ASC;
$$;

REVOKE ALL ON FUNCTION public.get_published_official_documents() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_published_official_documents() TO anon, authenticated;

CREATE OR REPLACE VIEW public.public_official_documents
WITH (security_invoker = true)
AS
  SELECT
    d.id,
    d.slug,
    d.title,
    d.content,
    d.paper_format,
    d.orientation,
    d.current_version,
    d.change_summary,
    d.requires_revalidation,
    d.published_at
  FROM public.get_published_official_documents() d;

GRANT SELECT ON public.public_official_documents TO anon, authenticated;

-- 2. Liste publique RGPD des référents pour {{LISTE_REFERENTS}} (zéro email / téléphone)
DROP FUNCTION IF EXISTS public.get_public_referents_list();

CREATE FUNCTION public.get_public_referents_list()
RETURNS TABLE (
  first_name text,
  last_name text,
  referent_permissions jsonb,
  roi_reference_title text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    COALESCE(m.first_name, ''),
    COALESCE(m.last_name, ''),
    COALESCE(m.referent_permissions, '{}'::jsonb),
    m.roi_reference_title
  FROM public.sbc_members m
  WHERE m.role::text = 'referent'
    AND lower(COALESCE(m.email, '')) NOT LIKE 'alice@%'
    AND lower(COALESCE(m.email, '')) NOT LIKE '%@example.com'
    AND lower(COALESCE(m.email, '')) NOT LIKE '%test%'
    AND lower(btrim(COALESCE(m.first_name, '') || ' ' || COALESCE(m.last_name, ''))) NOT LIKE '%alice admin%'
    AND lower(btrim(COALESCE(m.first_name, '') || ' ' || COALESCE(m.last_name, ''))) NOT LIKE '%test%'
  ORDER BY m.last_name ASC, m.first_name ASC;
$$;

REVOKE ALL ON FUNCTION public.get_public_referents_list() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_referents_list() TO anon, authenticated;

-- 3. Bascule initiale v1 (publie roi et charte_bienveillance s'ils ne sont pas encore publiés)
DO $$
DECLARE
  v_now timestamptz := now();
  v_summary text := 'Publication initiale de référence (v1)';
  v_doc public.official_documents%ROWTYPE;
BEGIN
  FOR v_doc IN
    SELECT *
    FROM public.official_documents
    WHERE slug IN ('roi', 'charte_bienveillance')
    FOR UPDATE
  LOOP
    IF v_doc.published_at IS NULL OR v_doc.status <> 'publie' THEN
      UPDATE public.official_documents
      SET
        title = COALESCE(NULLIF(btrim(v_doc.draft_title), ''), v_doc.title),
        content = COALESCE(NULLIF(btrim(v_doc.draft_content), ''), v_doc.content),
        paper_format = COALESCE(v_doc.draft_paper_format, v_doc.paper_format),
        orientation = COALESCE(v_doc.draft_orientation, v_doc.orientation),
        change_summary = COALESCE(NULLIF(btrim(v_doc.change_summary), ''), v_summary),
        draft_change_summary = COALESCE(NULLIF(btrim(v_doc.draft_change_summary), ''), v_summary),
        current_version = GREATEST(v_doc.current_version, 1),
        status = 'publie',
        has_draft = false,
        published_at = COALESCE(v_doc.published_at, v_now),
        updated_at = v_now
      WHERE id = v_doc.id;

      INSERT INTO public.official_document_versions (
        document_id,
        version,
        title,
        content,
        paper_format,
        orientation,
        change_summary,
        published_by,
        published_at
      )
      VALUES (
        v_doc.id,
        GREATEST(v_doc.current_version, 1),
        COALESCE(NULLIF(btrim(v_doc.draft_title), ''), v_doc.title),
        COALESCE(NULLIF(btrim(v_doc.draft_content), ''), v_doc.content),
        COALESCE(v_doc.draft_paper_format, v_doc.paper_format),
        COALESCE(v_doc.draft_orientation, v_doc.orientation),
        COALESCE(NULLIF(btrim(v_doc.change_summary), ''), v_summary),
        v_doc.published_by,
        COALESCE(v_doc.published_at, v_now)
      )
      ON CONFLICT (document_id, version) DO NOTHING;
    END IF;
  END LOOP;
END;
$$;

-- 4. Rattrapage silencieux des acceptations ROI v1 pour les membres ayant déjà roi_accepted = true
INSERT INTO public.official_document_acceptances (user_id, document_id, version, accepted_at)
SELECT
  m.id,
  d.id,
  1,
  COALESCE(m.roi_accepted_at, m.updated_at, now())
FROM public.sbc_members m
CROSS JOIN public.official_documents d
WHERE d.slug = 'roi'
  AND d.status = 'publie'
  AND m.roi_accepted = true
ON CONFLICT (user_id, document_id, version) DO NOTHING;
