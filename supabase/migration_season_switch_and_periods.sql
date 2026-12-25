-- =========================================================================
-- BASCULE DE SAISON (TOGGLE + DATE) + PALIERS TARIFAIRES + ASSURANCE FBA
-- =========================================================================
-- Note RLS : les policies existantes sur sbc_membership_pricing restent
--   inchangees (lecture publique SELECT, ecriture reservee a is_sbc_admin()).

ALTER TABLE public.sbc_membership_pricing
  ADD COLUMN IF NOT EXISTS preregistration_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS fba_insurance_fee numeric(10,2) NOT NULL DEFAULT 10.00,
  ADD COLUMN IF NOT EXISTS pricing_periods jsonb NOT NULL DEFAULT '[]'::jsonb;

-- Retrocompatibilite : si une date de preinscription existait deja, activer le toggle
UPDATE public.sbc_membership_pricing
SET preregistration_enabled = true
WHERE preregistration_start_date IS NOT NULL;

-- Initialisation de fba_insurance_fee a partir de l'ecart actuel (borne >= 0)
UPDATE public.sbc_membership_pricing
SET fba_insurance_fee = GREATEST(0, COALESCE(price_with_fba, 0) - COALESCE(price_without_fba, 0));

-- Garde-fous d'integrite
ALTER TABLE public.sbc_membership_pricing
  DROP CONSTRAINT IF EXISTS chk_pricing_fba_fee_non_negative;
ALTER TABLE public.sbc_membership_pricing
  ADD CONSTRAINT chk_pricing_fba_fee_non_negative CHECK (fba_insurance_fee >= 0);

ALTER TABLE public.sbc_membership_pricing
  DROP CONSTRAINT IF EXISTS chk_pricing_periods_is_array;
ALTER TABLE public.sbc_membership_pricing
  ADD CONSTRAINT chk_pricing_periods_is_array CHECK (jsonb_typeof(pricing_periods) = 'array');
