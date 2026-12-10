-- =========================================================================
-- MIGRATION : PARCOURS PUBLIC D'ADHÉSION, CONTRÔLE FBA & RÉGULARISATION
-- =========================================================================

-- 1. Garantir la lecture publique (visiteurs anonymes et authentifiés) sur la grille tarifaire
DROP POLICY IF EXISTS "Lecture publique des tarifs de cotisation" ON public.sbc_membership_pricing;
CREATE POLICY "Lecture publique des tarifs de cotisation" ON public.sbc_membership_pricing
    FOR SELECT
    TO anon, authenticated
    USING (true);

-- 2. Ajout des colonnes de vérification FBA, décharge légale et complément sur membership_payments
ALTER TABLE public.membership_payments
    ADD COLUMN IF NOT EXISTS fba_verification_status text NOT NULL DEFAULT 'not_applicable'
        CHECK (fba_verification_status IN ('not_applicable', 'verified', 'unverified_pending_review', 'rejected_supplement_due')),
    ADD COLUMN IF NOT EXISTS fba_waiver_accepted boolean NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS fba_waiver_accepted_at timestamptz NULL,
    ADD COLUMN IF NOT EXISTS supplement_amount numeric(10,2) NOT NULL DEFAULT 0.00;

-- 3. Index pour le filtrage et les alertes comité sur les dossiers à vérifier
CREATE INDEX IF NOT EXISTS idx_membership_payments_fba_status
    ON public.membership_payments(year, fba_verification_status);
