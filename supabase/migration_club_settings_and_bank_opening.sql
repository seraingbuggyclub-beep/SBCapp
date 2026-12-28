-- ==============================================================================
-- Migration : Parametres legaux/bancaires du club & Report a nouveau bancaire
-- ==============================================================================

-- 1. Table singleton public.sbc_club_settings
--    Separee de public.sbc_club_config qui contient lock_code (strictement admin).
CREATE TABLE IF NOT EXISTS public.sbc_club_settings (
    id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    club_name text NOT NULL,
    club_subtitle text NOT NULL,
    affiliation_text text NOT NULL,
    bce_number text NOT NULL,
    rpm_text text NOT NULL DEFAULT 'RPM Liège',
    address_full text NOT NULL,
    phone text NOT NULL,
    email text NOT NULL DEFAULT 'seraingbuggyclub@gmail.com',
    bank_name text NOT NULL,
    bank_iban text NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now(),
    updated_by uuid NULL REFERENCES public.sbc_members(id) ON DELETE SET NULL
);

ALTER TABLE public.sbc_club_settings ENABLE ROW LEVEL SECURITY;

-- Lecture publique des informations legales et bancaires non sensibles (footer, paiements ASBL)
DROP POLICY IF EXISTS "Lecture publique des parametres du club" ON public.sbc_club_settings;
CREATE POLICY "Lecture publique des parametres du club"
ON public.sbc_club_settings
FOR SELECT
TO anon, authenticated
USING (true);

-- Ecriture strictement reservee aux administrateurs SBC
DROP POLICY IF EXISTS "Insertion parametres club par admin" ON public.sbc_club_settings;
CREATE POLICY "Insertion parametres club par admin"
ON public.sbc_club_settings
FOR INSERT
TO authenticated
WITH CHECK (public.is_sbc_admin());

DROP POLICY IF EXISTS "Modification parametres club par admin" ON public.sbc_club_settings;
CREATE POLICY "Modification parametres club par admin"
ON public.sbc_club_settings
FOR UPDATE
TO authenticated
USING (public.is_sbc_admin())
WITH CHECK (public.is_sbc_admin());

DROP POLICY IF EXISTS "Suppression parametres club par admin" ON public.sbc_club_settings;
CREATE POLICY "Suppression parametres club par admin"
ON public.sbc_club_settings
FOR DELETE
TO authenticated
USING (public.is_sbc_admin());

-- Initialisation idempotente avec les coordonnees officielles du club
INSERT INTO public.sbc_club_settings (
    id,
    club_name,
    club_subtitle,
    affiliation_text,
    bce_number,
    rpm_text,
    address_full,
    phone,
    email,
    bank_name,
    bank_iban
)
VALUES (
    1,
    'SERAING BUGGY CLUB ASBL',
    'Association Sans But Lucratif (ASBL) • Fondée en 2022',
    'Club officiel affilié à la Fédération Belge d''Automodélisme (FBA).',
    'BE 0786.735.722',
    'RPM Liège',
    'Rue Bigaye 60, 4101 Seraing, Belgique',
    '+32 476 36 64 73',
    'seraingbuggyclub@gmail.com',
    'BNP Paribas Fortis',
    'BE66 0019 8022 0543'
)
ON CONFLICT (id) DO NOTHING;

-- 2. Extension de public.cash_book_openings pour le report a nouveau bancaire
ALTER TABLE public.cash_book_openings
ADD COLUMN IF NOT EXISTS bank_opening_balance numeric(10,2) NOT NULL DEFAULT 0.00;

-- Initialisation du report a nouveau bancaire 2026 (sans ecraser opening_balance especes)
INSERT INTO public.cash_book_openings (year, opening_balance, bank_opening_balance)
VALUES (2026, 0.00, 1198.95)
ON CONFLICT (year) DO UPDATE
SET bank_opening_balance = EXCLUDED.bank_opening_balance,
    updated_at = now();
