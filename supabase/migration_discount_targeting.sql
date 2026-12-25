-- =========================================================================
-- CIBLAGE DE LA REDUCTION SAISONNIERE (SBC_MEMBERSHIP_PRICING)
-- =========================================================================
-- Objectif :
--   - Permettre de cibler la reduction saisonniere par formule :
--       * Cotisation + Assurance FBA (active par defaut)
--       * Cotisation Seule / Sans FBA (desactive par defaut)
--   - Les tarifs speciaux sur-mesure restent toujours exclus cote metier.
--   - Garantir qu'aucun montant ne passe sous 0 EUR.
-- Note RLS : les policies existantes sur sbc_membership_pricing et
--   membership_payments restent inchangees (SELECT public sur les tarifs,
--   ecriture reservee a public.is_sbc_admin()).

ALTER TABLE public.sbc_membership_pricing
  ADD COLUMN IF NOT EXISTS discount_apply_to_fba_club boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS discount_apply_to_without_fba boolean NOT NULL DEFAULT false;

-- Garde-fou montant non negatif sur la reduction
ALTER TABLE public.sbc_membership_pricing
  DROP CONSTRAINT IF EXISTS chk_pricing_discount_non_negative;
ALTER TABLE public.sbc_membership_pricing
  ADD CONSTRAINT chk_pricing_discount_non_negative CHECK (discount_amount >= 0);

-- Garde-fou montant non negatif sur les paiements de cotisation
ALTER TABLE public.membership_payments
  DROP CONSTRAINT IF EXISTS chk_membership_payments_amount_non_negative;
ALTER TABLE public.membership_payments
  ADD CONSTRAINT chk_membership_payments_amount_non_negative CHECK (amount >= 0);
