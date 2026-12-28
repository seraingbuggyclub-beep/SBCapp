-- ==============================================================================
-- Lot 1 : Socle BDD Podium, Résultats, Règlements et Endurances
-- - Helpers RLS : can_manage_race_results(), can_edit_race_rules()
-- - Enrichissement de public.sbc_event_titles (mode inscription, manches,
--   manche flottante, barème de points libre, règlement Markdown)
-- - Tables de socle pour résultats (avec season_year) et équipes Endurance
-- Script idempotent (à exécuter dans le SQL Editor Supabase).
-- ==============================================================================

-- 1. Helpers RLS pour les droits référents dédiés
CREATE OR REPLACE FUNCTION public.can_manage_race_results()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT (
    public.is_sbc_admin()
    OR EXISTS (
      SELECT 1
      FROM public.sbc_members m
      WHERE m.id = auth.uid()
        AND m.role::text = 'referent'
        AND COALESCE((m.referent_permissions ->> 'can_manage_race_results')::boolean, false) = true
    )
  );
$$;

REVOKE ALL ON FUNCTION public.can_manage_race_results() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_manage_race_results() TO authenticated;

CREATE OR REPLACE FUNCTION public.can_edit_race_rules()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT (
    public.is_sbc_admin()
    OR EXISTS (
      SELECT 1
      FROM public.sbc_members m
      WHERE m.id = auth.uid()
        AND m.role::text = 'referent'
        AND COALESCE((m.referent_permissions ->> 'can_edit_race_rules')::boolean, false) = true
    )
  );
$$;

REVOKE ALL ON FUNCTION public.can_edit_race_rules() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_edit_race_rules() TO authenticated;

-- 2. Enrichissement de public.sbc_event_titles
ALTER TABLE public.sbc_event_titles
  ADD COLUMN IF NOT EXISTS registration_mode text NOT NULL DEFAULT 'solo',
  ADD COLUMN IF NOT EXISTS championship_rounds integer NULL,
  ADD COLUMN IF NOT EXISTS drop_rounds_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS drop_rounds_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS points_scale jsonb NOT NULL DEFAULT '[25,18,15,12,10,8,6,4,2,1]'::jsonb,
  ADD COLUMN IF NOT EXISTS rules_markdown text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS rules_updated_at timestamptz NULL;

ALTER TABLE public.sbc_event_titles
  DROP CONSTRAINT IF EXISTS sbc_event_titles_registration_mode_check;
ALTER TABLE public.sbc_event_titles
  ADD CONSTRAINT sbc_event_titles_registration_mode_check
  CHECK (registration_mode IN ('solo', 'equipe'));

ALTER TABLE public.sbc_event_titles
  DROP CONSTRAINT IF EXISTS sbc_event_titles_championship_rounds_check;
ALTER TABLE public.sbc_event_titles
  ADD CONSTRAINT sbc_event_titles_championship_rounds_check
  CHECK (championship_rounds IS NULL OR championship_rounds >= 1);

ALTER TABLE public.sbc_event_titles
  DROP CONSTRAINT IF EXISTS sbc_event_titles_drop_rounds_count_check;
ALTER TABLE public.sbc_event_titles
  ADD CONSTRAINT sbc_event_titles_drop_rounds_count_check
  CHECK (drop_rounds_count >= 0);

-- RLS écriture règlement/paramètres : admin ou référent autorisé (can_edit_race_rules)
DROP POLICY IF EXISTS "sbc_event_titles_select_public" ON public.sbc_event_titles;
CREATE POLICY "sbc_event_titles_select_public"
  ON public.sbc_event_titles FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "sbc_event_titles_update_rules" ON public.sbc_event_titles;
CREATE POLICY "sbc_event_titles_update_rules"
  ON public.sbc_event_titles FOR UPDATE
  TO authenticated
  USING (public.can_edit_race_rules())
  WITH CHECK (public.can_edit_race_rules());

-- 3. Tables équipes Endurance
CREATE TABLE IF NOT EXISTS public.event_teams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.sbc_events(id) ON DELETE CASCADE,
  category_name text NOT NULL,
  team_name text NOT NULL,
  captain_member_id uuid NULL REFERENCES public.sbc_members(id) ON DELETE SET NULL,
  payment_mode text NOT NULL DEFAULT 'global' CHECK (payment_mode IN ('global', 'individual')),
  payment_status text NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending', 'paid', 'cancelled')),
  total_amount numeric(10, 2) NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.event_team_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id uuid NOT NULL REFERENCES public.event_teams(id) ON DELETE CASCADE,
  member_id uuid NULL REFERENCES public.sbc_members(id) ON DELETE SET NULL,
  display_name text NOT NULL,
  license_number text NULL,
  payment_status text NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending', 'paid', 'cancelled')),
  amount_due numeric(10, 2) NOT NULL DEFAULT 0,
  paid_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.event_teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_team_members ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "event_teams_select_scoped" ON public.event_teams;
CREATE POLICY "event_teams_select_scoped"
  ON public.event_teams FOR SELECT
  TO authenticated
  USING (
    captain_member_id = auth.uid()
    OR public.can_manage_race_results()
    OR public.is_sbc_admin()
    OR EXISTS (
      SELECT 1 FROM public.event_team_members tm
      WHERE tm.team_id = event_teams.id AND tm.member_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "event_teams_insert_auth" ON public.event_teams;
CREATE POLICY "event_teams_insert_auth"
  ON public.event_teams FOR INSERT
  TO authenticated
  WITH CHECK (captain_member_id = auth.uid() OR public.is_sbc_admin());

DROP POLICY IF EXISTS "event_teams_update_admin" ON public.event_teams;
CREATE POLICY "event_teams_update_admin"
  ON public.event_teams FOR UPDATE
  TO authenticated
  USING (public.is_sbc_admin())
  WITH CHECK (public.is_sbc_admin());

DROP POLICY IF EXISTS "event_team_members_select_scoped" ON public.event_team_members;
CREATE POLICY "event_team_members_select_scoped"
  ON public.event_team_members FOR SELECT
  TO authenticated
  USING (
    member_id = auth.uid()
    OR public.can_manage_race_results()
    OR public.is_sbc_admin()
    OR EXISTS (
      SELECT 1 FROM public.event_teams t
      WHERE t.id = event_team_members.team_id AND t.captain_member_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "event_team_members_insert_captain" ON public.event_team_members;
CREATE POLICY "event_team_members_insert_captain"
  ON public.event_team_members FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_sbc_admin()
    OR EXISTS (
      SELECT 1 FROM public.event_teams t
      WHERE t.id = event_team_members.team_id AND t.captain_member_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "event_team_members_update_admin" ON public.event_team_members;
CREATE POLICY "event_team_members_update_admin"
  ON public.event_team_members FOR UPDATE
  TO authenticated
  USING (public.is_sbc_admin())
  WITH CHECK (public.is_sbc_admin());

-- 4. Tables résultats et finales (avec season_year explicite pour séparer 2026 / 2027)
CREATE TABLE IF NOT EXISTS public.race_result_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.sbc_events(id) ON DELETE CASCADE,
  event_title_id uuid NULL REFERENCES public.sbc_event_titles(id) ON DELETE SET NULL,
  season_year integer NOT NULL DEFAULT EXTRACT(YEAR FROM now())::integer CHECK (season_year >= 2020 AND season_year <= 2100),
  category_name text NOT NULL,
  status text NOT NULL DEFAULT 'brouillon' CHECK (status IN ('brouillon', 'publie')),
  published_at timestamptz NULL,
  updated_by uuid NULL REFERENCES public.sbc_members(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (event_id, category_name)
);

CREATE INDEX IF NOT EXISTS idx_race_result_sessions_season_title
  ON public.race_result_sessions (season_year, event_title_id, category_name, status);

CREATE TABLE IF NOT EXISTS public.race_final_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.race_result_sessions(id) ON DELETE CASCADE,
  label text NOT NULL,
  group_order integer NOT NULL CHECK (group_order >= 1)
);

CREATE TABLE IF NOT EXISTS public.race_result_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.race_result_sessions(id) ON DELETE CASCADE,
  group_id uuid NOT NULL REFERENCES public.race_final_groups(id) ON DELETE CASCADE,
  position_in_group integer NOT NULL CHECK (position_in_group >= 1),
  overall_position integer NOT NULL CHECK (overall_position >= 1),
  points_awarded numeric(10, 2) NOT NULL DEFAULT 0,
  entry_type text NOT NULL DEFAULT 'solo' CHECK (entry_type IN ('solo', 'equipe')),
  member_id uuid NULL REFERENCES public.sbc_members(id) ON DELETE SET NULL,
  team_id uuid NULL REFERENCES public.event_teams(id) ON DELETE SET NULL,
  display_name text NOT NULL,
  source_note text NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_race_result_entries_session
  ON public.race_result_entries (session_id, overall_position);

ALTER TABLE public.race_result_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.race_final_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.race_result_entries ENABLE ROW LEVEL SECURITY;

-- Lecture publique uniquement des sessions publiées (brouillons réservés aux gestionnaires)
DROP POLICY IF EXISTS "race_result_sessions_select" ON public.race_result_sessions;
CREATE POLICY "race_result_sessions_select"
  ON public.race_result_sessions FOR SELECT
  TO anon, authenticated
  USING (status = 'publie' OR public.can_manage_race_results());

DROP POLICY IF EXISTS "race_result_sessions_write" ON public.race_result_sessions;
CREATE POLICY "race_result_sessions_write"
  ON public.race_result_sessions FOR ALL
  TO authenticated
  USING (public.can_manage_race_results())
  WITH CHECK (public.can_manage_race_results());

DROP POLICY IF EXISTS "race_final_groups_select" ON public.race_final_groups;
CREATE POLICY "race_final_groups_select"
  ON public.race_final_groups FOR SELECT
  TO anon, authenticated
  USING (
    public.can_manage_race_results()
    OR EXISTS (
      SELECT 1 FROM public.race_result_sessions s
      WHERE s.id = race_final_groups.session_id AND s.status = 'publie'
    )
  );

DROP POLICY IF EXISTS "race_final_groups_write" ON public.race_final_groups;
CREATE POLICY "race_final_groups_write"
  ON public.race_final_groups FOR ALL
  TO authenticated
  USING (public.can_manage_race_results())
  WITH CHECK (public.can_manage_race_results());

DROP POLICY IF EXISTS "race_result_entries_select" ON public.race_result_entries;
CREATE POLICY "race_result_entries_select"
  ON public.race_result_entries FOR SELECT
  TO anon, authenticated
  USING (
    public.can_manage_race_results()
    OR EXISTS (
      SELECT 1 FROM public.race_result_sessions s
      WHERE s.id = race_result_entries.session_id AND s.status = 'publie'
    )
  );

DROP POLICY IF EXISTS "race_result_entries_write" ON public.race_result_entries;
CREATE POLICY "race_result_entries_write"
  ON public.race_result_entries FOR ALL
  TO authenticated
  USING (public.can_manage_race_results())
  WITH CHECK (public.can_manage_race_results());
