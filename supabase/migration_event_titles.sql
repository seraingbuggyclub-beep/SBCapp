-- ==============================================================================
-- Migration : Modeles de titres d'evenements (SBC)
-- Seraing Buggy Club (ASBL) - Script idempotent
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.sbc_event_titles (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL UNIQUE,
    event_type text NULL CHECK (
        event_type IS NULL
        OR event_type IN ('sbc_race', 'belgian_championship', 'holiday', 'club_meeting')
    ),
    has_round boolean NOT NULL DEFAULT false,
    display_order integer NOT NULL DEFAULT 0,
    is_active boolean NOT NULL DEFAULT true,
    updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.sbc_event_titles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Lecture modeles titres authentifies" ON public.sbc_event_titles;
CREATE POLICY "Lecture modeles titres authentifies"
ON public.sbc_event_titles
FOR SELECT
TO authenticated
USING (true);

DROP POLICY IF EXISTS "Gestion modeles titres par admins" ON public.sbc_event_titles;
CREATE POLICY "Gestion modeles titres par admins"
ON public.sbc_event_titles
FOR ALL
TO authenticated
USING (public.is_sbc_admin())
WITH CHECK (public.is_sbc_admin());

INSERT INTO public.sbc_event_titles (name, event_type, has_round, display_order)
VALUES
    ('Amicale 1/10', 'sbc_race', true, 1),
    ('Brocante RC', 'holiday', false, 2),
    ('Journée porte ouverte', 'holiday', false, 3),
    ('Télévie', 'holiday', false, 4)
ON CONFLICT (name) DO NOTHING;
