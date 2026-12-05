-- ==============================================================================
-- MIGRATION LOT 2 : CONSENTEMENTS OPT-IN, MINEURS, JOURNAL RGPD & FK ON DELETE SET NULL
-- ==============================================================================
-- Script idempotent à exécuter dans Supabase SQL Editor.
-- ==============================================================================

-- ==============================================================================
-- 1. CONSENTEMENTS STRICTEMENT OPT-IN & COLONNES HORODATAGE / TUTEUR LÉGAL
-- ==============================================================================
ALTER TABLE public.sbc_members
    ALTER COLUMN consent_email_club_news SET DEFAULT false,
    ALTER COLUMN consent_email_events SET DEFAULT false,
    ALTER COLUMN consent_image_rights SET DEFAULT false;

ALTER TABLE public.sbc_members
    ADD COLUMN IF NOT EXISTS roi_accepted_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS insurance_ack_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS guardian_name TEXT,
    ADD COLUMN IF NOT EXISTS guardian_email TEXT,
    ADD COLUMN IF NOT EXISTS guardian_consent_at TIMESTAMPTZ;

-- ==============================================================================
-- 2. JOURNAL D'AUDIT DES CONSENTEMENTS (public.gdpr_consent_logs)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.gdpr_consent_logs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    member_id uuid NOT NULL REFERENCES public.sbc_members(id) ON DELETE CASCADE,
    consent_type text NOT NULL,
    granted boolean NOT NULL,
    source text NOT NULL DEFAULT 'web',
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_gdpr_consent_logs_member_id
    ON public.gdpr_consent_logs(member_id, created_at DESC);

ALTER TABLE public.gdpr_consent_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Les membres peuvent lire leurs propres logs RGPD" ON public.gdpr_consent_logs;
CREATE POLICY "Les membres peuvent lire leurs propres logs RGPD"
ON public.gdpr_consent_logs
FOR SELECT
TO authenticated
USING (auth.uid() = member_id OR public.is_sbc_admin());

DROP POLICY IF EXISTS "Les membres peuvent enregistrer leurs propres logs RGPD" ON public.gdpr_consent_logs;
CREATE POLICY "Les membres peuvent enregistrer leurs propres logs RGPD"
ON public.gdpr_consent_logs
FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = member_id OR public.is_sbc_admin());

-- ==============================================================================
-- 3. SÉCURISATION DES CLÉS ÉTRANGÈRES (ON DELETE SET NULL) POUR DROIT À L'OUBLI
-- ==============================================================================
DO $$
DECLARE
    v_item record;
    v_constraint_name text;
BEGIN
    FOR v_item IN
        SELECT * FROM (VALUES
            ('accounting_transactions', 'author_id'),
            ('membership_payments', 'user_id'),
            ('membership_payments', 'validated_by'),
            ('bar_orders', 'buyer_id'),
            ('bar_orders', 'seller_id'),
            ('bar_sessions', 'opened_by'),
            ('bar_sessions', 'closed_by'),
            ('fba_attendances', 'user_id'),
            ('sbc_asbl_ag_signatures', 'member_id'),
            ('work_session_volunteers', 'member_id'),
            ('work_session_volunteers', 'checkin_by'),
            ('sbc_feedbacks', 'responded_by')
        ) AS t(tbl_name, col_name)
    LOOP
        -- Vérifier que la table et la colonne existent
        IF EXISTS (
            SELECT 1
            FROM information_schema.columns c
            WHERE c.table_schema = 'public'
              AND c.table_name = v_item.tbl_name
              AND c.column_name = v_item.col_name
        ) THEN
            -- Supprimer toute contrainte FK existante sur cette colonne vers sbc_members
            FOR v_constraint_name IN
                SELECT tc.constraint_name
                FROM information_schema.table_constraints tc
                JOIN information_schema.key_column_usage kcu
                  ON tc.constraint_name = kcu.constraint_name
                 AND tc.table_schema = kcu.table_schema
                WHERE tc.table_schema = 'public'
                  AND tc.table_name = v_item.tbl_name
                  AND tc.constraint_type = 'FOREIGN KEY'
                  AND kcu.column_name = v_item.col_name
            LOOP
                EXECUTE format(
                    'ALTER TABLE public.%I DROP CONSTRAINT IF EXISTS %I',
                    v_item.tbl_name,
                    v_constraint_name
                );
            END LOOP;

            -- Rendre la colonne nullable si elle ne l'est pas
            EXECUTE format(
                'ALTER TABLE public.%I ALTER COLUMN %I DROP NOT NULL',
                v_item.tbl_name,
                v_item.col_name
            );

            -- Recréer la FK avec ON DELETE SET NULL
            EXECUTE format(
                'ALTER TABLE public.%I ADD CONSTRAINT %I FOREIGN KEY (%I) REFERENCES public.sbc_members(id) ON DELETE SET NULL',
                v_item.tbl_name,
                v_item.tbl_name || '_' || v_item.col_name || '_fkey',
                v_item.col_name
            );
        END IF;
    END LOOP;
END;
$$;
