-- ==============================================================================
-- Migration : Refonte Verification FBA v2 (club reel, audit scans, cron mensuel)
-- Seraing Buggy Club (ASBL)
-- ==============================================================================
-- 1. Colonnes de verification FBA sur public.sbc_members
-- 2. Table d'audit public.fba_sync_runs + RLS stricte admin
-- 3. RPC securisee public.get_latest_fba_sync_at() pour le bandeau pilote
-- 4. Durcissement de public.sbc_protect_sensitive_member_columns()
-- 5. Planification mensuelle pg_cron + pg_net (0 4 1 * * UTC, secrets via Vault)
-- ==============================================================================

-- 1. Nouvelles colonnes sur public.sbc_members
ALTER TABLE public.sbc_members
  ADD COLUMN IF NOT EXISTS fba_club_name text,
  ADD COLUMN IF NOT EXISTS fba_member_type text,
  ADD COLUMN IF NOT EXISTS fba_verification_status text NOT NULL DEFAULT 'unknown',
  ADD COLUMN IF NOT EXISTS fba_missing_since timestamptz,
  ADD COLUMN IF NOT EXISTS fba_last_error_detail text,
  ADD COLUMN IF NOT EXISTS fba_warning_ack_at timestamptz,
  ADD COLUMN IF NOT EXISTS fba_warning_ack_status text;

ALTER TABLE public.sbc_members
  DROP CONSTRAINT IF EXISTS chk_sbc_members_fba_verification_status;

ALTER TABLE public.sbc_members
  ADD CONSTRAINT chk_sbc_members_fba_verification_status
  CHECK (
    fba_verification_status IN (
      'unknown',
      'verified',
      'name_mismatch',
      'license_mismatch',
      'ambiguous',
      'not_found',
      'missing_from_registry'
    )
  );

CREATE INDEX IF NOT EXISTS idx_sbc_members_fba_status
  ON public.sbc_members (fba_verification_status);

COMMENT ON COLUMN public.sbc_members.fba_club_name IS 'Nom officiel exact du club retourne par fba-rc.be';
COMMENT ON COLUMN public.sbc_members.fba_member_type IS 'Type d affiliation retourne par fba-rc.be (ex: full)';
COMMENT ON COLUMN public.sbc_members.fba_verification_status IS 'Statut de verification FBA calcule par le moteur unique de rapprochement';
COMMENT ON COLUMN public.sbc_members.fba_missing_since IS 'Premiere date constatee de disparition d une licence precedemment verifiee';
COMMENT ON COLUMN public.sbc_members.fba_last_error_detail IS 'Detail factuel de l anomalie FBA (ecart nom, numero, homonymes)';
COMMENT ON COLUMN public.sbc_members.fba_warning_ack_at IS 'Horodatage de prise de connaissance du bandeau FBA par le pilote';
COMMENT ON COLUMN public.sbc_members.fba_warning_ack_status IS 'Statut FBA lors de la derniere prise de connaissance pilote';

-- 2. Table d audit des synchronisations FBA (manuelles & mensuelles)
CREATE TABLE IF NOT EXISTS public.fba_sync_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trigger_type text NOT NULL CHECK (trigger_type IN ('manual', 'cron')),
  status text NOT NULL CHECK (status IN ('running', 'success', 'partial', 'failed')),
  registry_total integer NOT NULL DEFAULT 0 CHECK (registry_total >= 0),
  clubs_count integer NOT NULL DEFAULT 0 CHECK (clubs_count >= 0),
  checked_count integer NOT NULL DEFAULT 0 CHECK (checked_count >= 0),
  verified_count integer NOT NULL DEFAULT 0 CHECK (verified_count >= 0),
  mismatch_count integer NOT NULL DEFAULT 0 CHECK (mismatch_count >= 0),
  missing_count integer NOT NULL DEFAULT 0 CHECK (missing_count >= 0),
  error_message text,
  triggered_by uuid REFERENCES public.sbc_members(id) ON DELETE SET NULL,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_fba_sync_runs_status_finished
  ON public.fba_sync_runs (status, finished_at DESC);

ALTER TABLE public.fba_sync_runs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can read fba_sync_runs" ON public.fba_sync_runs;
CREATE POLICY "Admins can read fba_sync_runs"
  ON public.fba_sync_runs
  FOR SELECT
  TO authenticated
  USING (public.is_sbc_admin());

DROP POLICY IF EXISTS "Admins can manage fba_sync_runs" ON public.fba_sync_runs;
CREATE POLICY "Admins can manage fba_sync_runs"
  ON public.fba_sync_runs
  FOR ALL
  TO authenticated
  USING (public.is_sbc_admin())
  WITH CHECK (public.is_sbc_admin());

-- 3. RPC securisee exposant uniquement la date du dernier scan reussi
-- Permet au bandeau pilote de comparer fba_warning_ack_at sans exposer fba_sync_runs
CREATE OR REPLACE FUNCTION public.get_latest_fba_sync_at()
RETURNS timestamptz
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT r.finished_at
  FROM public.fba_sync_runs r
  WHERE r.status = 'success'
    AND r.finished_at IS NOT NULL
  ORDER BY r.finished_at DESC
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.get_latest_fba_sync_at() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_latest_fba_sync_at() TO authenticated;

-- 4. Durcissement du trigger sbc_protect_sensitive_member_columns()
CREATE OR REPLACE FUNCTION public.sbc_protect_sensitive_member_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF auth.uid() IS NULL OR public.is_sbc_admin() THEN
        RETURN NEW;
    END IF;

    IF TG_OP = 'INSERT' THEN
        IF NEW.role::text NOT IN ('visitor', 'daily_member') THEN
            RAISE EXCEPTION 'Acces refuse : le role initial doit etre visitor ou daily_member.';
        END IF;

        NEW.payment_status := 'pending';
        NEW.buvette_status := 'active';
        NEW.wallet_balance := 0.00;
        NEW.tab_balance := 0.00;
        NEW.permissions := NULL;
        NEW.fba_verification_status := 'unknown';
        NEW.fba_license_number := NULL;
        NEW.fba_club_name := NULL;
        NEW.fba_member_type := NULL;
        NEW.fba_synced_at := NULL;
        NEW.fba_missing_since := NULL;
        NEW.fba_last_error_detail := NULL;
        RETURN NEW;
    END IF;

    IF TG_OP = 'UPDATE' THEN
        IF NEW.role IS DISTINCT FROM OLD.role
           OR NEW.permissions IS DISTINCT FROM OLD.permissions
           OR NEW.referent_permissions IS DISTINCT FROM OLD.referent_permissions
           OR NEW.payment_status IS DISTINCT FROM OLD.payment_status
           OR NEW.buvette_status IS DISTINCT FROM OLD.buvette_status
           OR NEW.wallet_balance IS DISTINCT FROM OLD.wallet_balance
           OR NEW.tab_balance IS DISTINCT FROM OLD.tab_balance
           OR NEW.fba_license_number IS DISTINCT FROM OLD.fba_license_number
           OR NEW.fba_synced_at IS DISTINCT FROM OLD.fba_synced_at
           OR NEW.fba_club_name IS DISTINCT FROM OLD.fba_club_name
           OR NEW.fba_member_type IS DISTINCT FROM OLD.fba_member_type
           OR NEW.fba_verification_status IS DISTINCT FROM OLD.fba_verification_status
           OR NEW.fba_missing_since IS DISTINCT FROM OLD.fba_missing_since
           OR NEW.fba_last_error_detail IS DISTINCT FROM OLD.fba_last_error_detail THEN
            RAISE EXCEPTION 'Acces refuse : modification des roles, statuts, soldes ou donnees FBA reservee aux administrateurs.';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

-- 5. Planification mensuelle pg_cron + pg_net (le 1er du mois a 04:00 UTC)
-- Prerequis manuels dans Supabase Vault :
--   SELECT vault.create_secret('https://VOTRE_DOMAINE_PROD', 'app_url');
--   SELECT vault.create_secret('VOTRE_SECRET_FORT_32_CHARS_MIN', 'cron_secret');
DO $$
DECLARE
    v_job_rec RECORD;
BEGIN
    IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron')
       AND EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_net') THEN
        FOR v_job_rec IN
            SELECT jobid FROM cron.job WHERE jobname = 'sbc-monthly-fba-sync'
        LOOP
            PERFORM cron.unschedule(v_job_rec.jobid);
        END LOOP;

        PERFORM cron.schedule(
            'sbc-monthly-fba-sync',
            '0 4 1 * *',
            $cron$
            SELECT net.http_post(
                url := (
                    SELECT decrypted_secret
                    FROM vault.decrypted_secrets
                    WHERE name = 'app_url'
                    LIMIT 1
                ) || '/api/cron/fba-sync',
                headers := jsonb_build_object(
                    'Content-Type', 'application/json',
                    'Authorization', 'Bearer ' || (
                        SELECT decrypted_secret
                        FROM vault.decrypted_secrets
                        WHERE name = 'cron_secret'
                        LIMIT 1
                    )
                ),
                body := '{}'::jsonb
            );
            $cron$
        );
    END IF;
END $$;
