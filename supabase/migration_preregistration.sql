-- =========================================================================
-- MIGRATION : PRÉINSCRIPTIONS SAISON N+1 (DATE D'OUVERTURE)
-- =========================================================================

ALTER TABLE public.sbc_membership_pricing
    ADD COLUMN IF NOT EXISTS preregistration_start_date date NULL;

COMMENT ON COLUMN public.sbc_membership_pricing.preregistration_start_date
    IS 'Date à partir de laquelle les membres peuvent prolonger / se préinscrire pour cette saison (ex: N+1).';
