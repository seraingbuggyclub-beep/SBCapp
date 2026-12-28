-- ==============================================================================
-- Migration : Journal d'audit des règlements et grilles de points de courses
-- Script idempotent (à exécuter dans le SQL Editor Supabase).
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.race_rules_audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_title_id uuid NOT NULL REFERENCES public.sbc_event_titles(id) ON DELETE CASCADE,
  changed_by uuid NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  changed_by_name text NOT NULL,
  reason text NOT NULL CHECK (char_length(btrim(reason)) >= 3),
  changes jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_race_rules_audit_log_title_date
  ON public.race_rules_audit_log (event_title_id, created_at DESC);

ALTER TABLE public.race_rules_audit_log ENABLE ROW LEVEL SECURITY;

-- Lecture interne uniquement (admin ou référent autorisé), aucun accès anon
DROP POLICY IF EXISTS "race_rules_audit_select" ON public.race_rules_audit_log;
CREATE POLICY "race_rules_audit_select"
  ON public.race_rules_audit_log FOR SELECT
  TO authenticated
  USING (public.is_sbc_admin() OR public.can_edit_race_rules());

-- Insertion par admin ou référent autorisé à modifier les règlements
DROP POLICY IF EXISTS "race_rules_audit_insert" ON public.race_rules_audit_log;
CREATE POLICY "race_rules_audit_insert"
  ON public.race_rules_audit_log FOR INSERT
  TO authenticated
  WITH CHECK (public.can_edit_race_rules());

-- Modification / suppression strictement réservées aux admins (aucun référent)
DROP POLICY IF EXISTS "race_rules_audit_update_admin" ON public.race_rules_audit_log;
CREATE POLICY "race_rules_audit_update_admin"
  ON public.race_rules_audit_log FOR UPDATE
  TO authenticated
  USING (public.is_sbc_admin())
  WITH CHECK (public.is_sbc_admin());

DROP POLICY IF EXISTS "race_rules_audit_delete_admin" ON public.race_rules_audit_log;
CREATE POLICY "race_rules_audit_delete_admin"
  ON public.race_rules_audit_log FOR DELETE
  TO authenticated
  USING (public.is_sbc_admin());
