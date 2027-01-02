-- ==============================================================================
-- Migration : Compteur de vues sans validation de la modale bloquante ROI/Charte
-- Date : 2027-01-02
-- Seraing Buggy Club (ASBL)
-- Script idempotent (exécutable plusieurs fois sans erreur)
-- ==============================================================================

ALTER TABLE public.sbc_members
  ADD COLUMN IF NOT EXISTS doc_modal_views_without_accept integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS doc_modal_last_seen_at timestamptz NULL;

-- RPC SECURITY DEFINER : incrémente uniquement la ligne de auth.uid()
CREATE OR REPLACE FUNCTION public.increment_doc_modal_view()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_new_count integer;
  v_now timestamptz := now();
  v_prev_sub text := current_setting('request.jwt.claim.sub', true);
  v_prev_claims text := current_setting('request.jwt.claims', true);
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentification requise.';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claims', '', true);

  UPDATE public.sbc_members
  SET doc_modal_views_without_accept = COALESCE(doc_modal_views_without_accept, 0) + 1,
      doc_modal_last_seen_at = v_now
  WHERE id = v_uid
  RETURNING doc_modal_views_without_accept INTO v_new_count;

  PERFORM set_config('request.jwt.claim.sub', COALESCE(v_prev_sub, ''), true);
  PERFORM set_config('request.jwt.claims', COALESCE(v_prev_claims, ''), true);

  RETURN jsonb_build_object(
    'views', COALESCE(v_new_count, 0),
    'last_seen_at', v_now
  );
END;
$$;

REVOKE ALL ON FUNCTION public.increment_doc_modal_view() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.increment_doc_modal_view() TO authenticated;
