-- ==============================================================================
-- Migration Lot 2 : Table des Tarifs du Club (hors cotisations annuelles)
-- Date : 2026-12-26
-- Seraing Buggy Club (ASBL)
-- sbc_membership_pricing reste l'unique source de vérité pour les cotisations.
-- Script idempotent (exécutable plusieurs fois sans erreur)
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.club_tariffs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    category text NOT NULL CHECK (category IN ('COURSE', 'OPTION', 'DIVERS')),
    label text NOT NULL CHECK (char_length(btrim(label)) > 0),
    description text,
    amount numeric(10,2) NOT NULL CHECK (amount >= 0),
    is_active boolean NOT NULL DEFAULT true,
    display_order integer NOT NULL DEFAULT 0,
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_club_tariffs_category ON public.club_tariffs(category);
CREATE INDEX IF NOT EXISTS idx_club_tariffs_active ON public.club_tariffs(is_active);

ALTER TABLE public.club_tariffs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Lecture publique des tarifs du club" ON public.club_tariffs;
CREATE POLICY "Lecture publique des tarifs du club"
ON public.club_tariffs
FOR SELECT
USING (true);

DROP POLICY IF EXISTS "Gestion des tarifs du club par les admins" ON public.club_tariffs;
CREATE POLICY "Gestion des tarifs du club par les admins"
ON public.club_tariffs
FOR ALL
TO authenticated
USING (public.is_sbc_admin())
WITH CHECK (public.is_sbc_admin());
