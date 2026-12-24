-- ==============================================================================
-- Migration Lot 2 : Comptabilité, Idempotence & RLS Finance
-- Date : 2026-12-24
-- Seraing Buggy Club (ASBL)
-- Script idempotent (exécutable plusieurs fois sans erreur)
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. accounting_transactions : ajouter 'EVENT_REGISTRATION' (source_type)
--    et 'COURSE' (category) dans les contraintes CHECK
-- ------------------------------------------------------------------------------
DO $$
DECLARE
    v_constraint_name text;
BEGIN
    -- Remplacer proprement la contrainte CHECK existante sur source_type
    FOR v_constraint_name IN
        SELECT c.conname
        FROM pg_constraint c
        JOIN pg_class t ON t.oid = c.conrelid
        JOIN pg_namespace n ON n.oid = t.relnamespace
        WHERE n.nspname = 'public'
          AND t.relname = 'accounting_transactions'
          AND c.contype = 'c'
          AND pg_get_constraintdef(c.oid) ILIKE '%source_type%'
    LOOP
        EXECUTE format('ALTER TABLE public.accounting_transactions DROP CONSTRAINT IF EXISTS %I', v_constraint_name);
    END LOOP;

    ALTER TABLE public.accounting_transactions
        ADD CONSTRAINT accounting_transactions_source_type_check
        CHECK (source_type IN ('MANUAL', 'MEMBERSHIP', 'BAR_SESSION', 'EVENT_REGISTRATION'));

    -- Remplacer proprement la contrainte CHECK existante sur category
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
            'ACHAT_MATERIEL',
            'TRAVAUX_PISTE',
            'ASSURANCE_FBA',
            'FRAIS_DIVERS',
            'DEPOT_BANQUE',
            'RETRAIT_CAISSE'
        ));
END $$;

-- Unicité partielle anti-doublon pour les inscriptions courses
-- (MEMBERSHIP et BAR_SESSION peuvent légitimement comporter plusieurs lignes par source_id :
--  ex. complément FBA, recettes Espèces + Payconiq).
CREATE UNIQUE INDEX IF NOT EXISTS idx_accounting_unique_event_registration
    ON public.accounting_transactions(source_type, source_id)
    WHERE source_type = 'EVENT_REGISTRATION' AND source_id IS NOT NULL;

-- ------------------------------------------------------------------------------
-- 2. Sécurité RLS INSERT sur public.membership_payments
--    Interdit à un non-admin d'insérer une cotisation déjà marquée 'paid'
--    ou de renseigner validated_by / validated_at.
-- ------------------------------------------------------------------------------
ALTER TABLE public.membership_payments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Les membres peuvent soumettre leur choix de cotisation" ON public.membership_payments;
CREATE POLICY "Les membres peuvent soumettre leur choix de cotisation"
ON public.membership_payments
FOR INSERT
TO authenticated
WITH CHECK (
    public.is_sbc_admin()
    OR (
        user_id = auth.uid()
        AND status = 'pending'
        AND validated_by IS NULL
        AND validated_at IS NULL
    )
);
