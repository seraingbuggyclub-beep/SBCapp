-- ==============================================================================
-- Migration Lot 4 : Ajustements manuels, Reprises de solde & Note d'audit buvette
-- Date : 2026-12-24
-- Seraing Buggy Club (ASBL)
-- Script idempotent (exécutable plusieurs fois sans erreur)
-- ==============================================================================

-- 1. Ajouter la colonne optionnelle 'note' sur public.bar_account_movements
ALTER TABLE public.bar_account_movements
    ADD COLUMN IF NOT EXISTS note text;

-- 2. Étendre la contrainte CHECK payment_method pour accepter 'AJUSTEMENT' et 'REPRISE_SOLDE'
--    Ces deux origines ne sont jamais comptées dans expectedCash ni dans accounting_transactions
--    lors de la clôture Z de caisse.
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
          AND t.relname = 'bar_account_movements'
          AND c.contype = 'c'
          AND pg_get_constraintdef(c.oid) ILIKE '%payment_method%'
    LOOP
        EXECUTE format('ALTER TABLE public.bar_account_movements DROP CONSTRAINT IF EXISTS %I', v_constraint_name);
    END LOOP;

    ALTER TABLE public.bar_account_movements
        ADD CONSTRAINT bar_account_movements_payment_method_check
        CHECK (payment_method IN ('ESPECES', 'BANQUE', 'PAYCONIQ', 'AJUSTEMENT', 'REPRISE_SOLDE'));
END $$;
