-- ==============================================================================
-- Migration Lot 3 : Catégories comptables étendues + Ouverture Livre de caisse
-- Date : 2026-12-26
-- Seraing Buggy Club (ASBL)
-- Script idempotent (exécutable plusieurs fois sans erreur)
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Mise à jour de la contrainte CHECK sur accounting_transactions.category
--    Note : 'REMBOURSEMENT' est utilisable en RECETTE comme en DEPENSE.
-- ------------------------------------------------------------------------------
DO $$
DECLARE
    v_constraint_name text;
BEGIN
    FOR v_constraint_name IN
        SELECT c.conname
        FROM pg_constraint c
        JOIN pg_class t ON t.oid = c.conrelid
        JOIN pg_namespace n ON n.oid = t.relnamespace
        WHERE n.nspname = 'public'
          AND t.relname = 'accounting_transactions'
          AND c.contype = 'c'
          AND pg_get_constraintdef(c.oid) ILIKE '%category%'
    LOOP
        EXECUTE format('ALTER TABLE public.accounting_transactions DROP CONSTRAINT IF EXISTS %I', v_constraint_name);
    END LOOP;

    ALTER TABLE public.accounting_transactions
        ADD CONSTRAINT accounting_transactions_category_check
        CHECK (category IN (
            'COTISATION',
            'COURSE',
            'BUVETTE',
            'RETRAIT_CAISSE',
            'REMBOURSEMENT',
            'ACHAT_BUVETTE',
            'ACHAT_MATERIEL',
            'TRAVAUX_PISTE',
            'CARBURANT_TONTE',
            'ENERGIE_ELECTRICITE',
            'ASSURANCE_FBA',
            'FRAIS_DIVERS',
            'DEPOT_BANQUE'
        ));
END $$;

-- ------------------------------------------------------------------------------
-- 2. Table des soldes d'ouverture du Livre de caisse par exercice
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.cash_book_openings (
    year integer PRIMARY KEY,
    opening_balance numeric(10,2) NOT NULL DEFAULT 0.00,
    updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.cash_book_openings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Gestion ouvertures caisse par les admins" ON public.cash_book_openings;
CREATE POLICY "Gestion ouvertures caisse par les admins"
ON public.cash_book_openings
FOR ALL
TO authenticated
USING (public.is_sbc_admin())
WITH CHECK (public.is_sbc_admin());
