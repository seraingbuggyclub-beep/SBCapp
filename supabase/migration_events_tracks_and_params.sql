-- ==============================================================================
-- Migration : Liaison Piste <-> Evenement & Parametres globaux Courses / Repas
-- Seraing Buggy Club (ASBL) - Script idempotent
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Liaison Piste <-> Evenement sur public.sbc_events
-- ------------------------------------------------------------------------------
ALTER TABLE public.sbc_events
    ADD COLUMN IF NOT EXISTS track_id uuid NULL
    REFERENCES public.tracks(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_sbc_events_track_date
    ON public.sbc_events(track_id, event_date)
    WHERE status = 'open' AND track_id IS NOT NULL;

-- ------------------------------------------------------------------------------
-- 2. Parametres globaux : Categories de course
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.sbc_race_categories (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL UNIQUE,
    default_fee numeric(10, 2) NOT NULL DEFAULT 10.00 CHECK (default_fee >= 0),
    power_type text NOT NULL DEFAULT 'Electric',
    display_order integer NOT NULL DEFAULT 0,
    is_active boolean NOT NULL DEFAULT true,
    updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.sbc_race_categories ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Lecture categories course authentifies" ON public.sbc_race_categories;
CREATE POLICY "Lecture categories course authentifies"
ON public.sbc_race_categories
FOR SELECT
TO authenticated
USING (true);

DROP POLICY IF EXISTS "Gestion categories course par admins" ON public.sbc_race_categories;
CREATE POLICY "Gestion categories course par admins"
ON public.sbc_race_categories
FOR ALL
TO authenticated
USING (public.is_sbc_admin())
WITH CHECK (public.is_sbc_admin());

INSERT INTO public.sbc_race_categories (name, default_fee, power_type, display_order)
VALUES
    ('Buggy 1/10 2WD', 10.00, 'Electric', 1),
    ('Buggy 1/10 4WD', 10.00, 'Electric', 2),
    ('Truck 1/10 2WD', 10.00, 'Electric', 3),
    ('Buggy 1/8', 15.00, 'Nitro / Elec', 4),
    ('Truggy 1/8', 15.00, 'Nitro / Elec', 5),
    ('Vintage 1/10', 10.00, 'Electric', 6),
    ('Rallye Game 1/10', 10.00, 'Electric', 7)
ON CONFLICT (name) DO NOTHING;

-- ------------------------------------------------------------------------------
-- 3. Parametres globaux : Options de restauration / repas
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.sbc_meal_options (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL UNIQUE,
    default_price numeric(10, 2) NOT NULL DEFAULT 4.50 CHECK (default_price >= 0),
    description text NULL,
    display_order integer NOT NULL DEFAULT 0,
    is_active boolean NOT NULL DEFAULT true,
    updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.sbc_meal_options ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Lecture options repas authentifies" ON public.sbc_meal_options;
CREATE POLICY "Lecture options repas authentifies"
ON public.sbc_meal_options
FOR SELECT
TO authenticated
USING (true);

DROP POLICY IF EXISTS "Gestion options repas par admins" ON public.sbc_meal_options;
CREATE POLICY "Gestion options repas par admins"
ON public.sbc_meal_options
FOR ALL
TO authenticated
USING (public.is_sbc_admin())
WITH CHECK (public.is_sbc_admin());

INSERT INTO public.sbc_meal_options (name, default_price, description, display_order)
VALUES
    ('Pain garni Hamburger', 4.50, 'Pain garni avec hamburger chaud', 1),
    ('Pain garni Mexicanos', 4.50, 'Pain garni avec mexicanos chaud', 2),
    ('Pain garni Saucisse géante', 4.50, 'Pain garni avec saucisse géante', 3)
ON CONFLICT (name) DO NOTHING;
