-- =========================================================================
-- MIGRATION : CLÔTURE AUTOMATIQUE DES PRÉSENCES (HEURE EUROPE/BRUSSELS)
-- =========================================================================
-- Script idempotent : clôture toute session ouverte datant d'un jour
-- précédent à 23:59 (heure locale Europe/Brussels) du jour du check-in.
-- =========================================================================

-- 1. Fonction de clôture quotidienne (sbc_presence + fba_attendances)
CREATE OR REPLACE FUNCTION public.sbc_reset_daily_presences()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
    -- Clôture des présences actives en direct datant d'un jour précédent
    UPDATE public.sbc_presence
    SET is_active = false,
        check_out_time = COALESCE(
            check_out_time,
            (((check_in_time AT TIME ZONE 'Europe/Brussels')::date + TIME '23:59') AT TIME ZONE 'Europe/Brussels')
        )
    WHERE is_active = true
      AND (check_in_time AT TIME ZONE 'Europe/Brussels')::date < (now() AT TIME ZONE 'Europe/Brussels')::date;

    -- Clôture du registre officiel FBA des jours précédents (23:59 heure belge du jour du check-in)
    UPDATE public.fba_attendances
    SET check_out_at = (
        ((check_in_at AT TIME ZONE 'Europe/Brussels')::date + TIME '23:59') AT TIME ZONE 'Europe/Brussels'
    )
    WHERE check_out_at IS NULL
      AND (check_in_at AT TIME ZONE 'Europe/Brussels')::date < (now() AT TIME ZONE 'Europe/Brussels')::date;
END;
$$;

-- 2. Nettoyage immédiat des sessions déjà bloquées d'un jour précédent
SELECT public.sbc_reset_daily_presences();

-- 3. Planification pg_cron idempotente (23:05 UTC = 00:05 hiver / 01:05 été à Bruxelles)
DO $$
DECLARE
    job_rec RECORD;
BEGIN
    IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
        FOR job_rec IN
            SELECT jobid FROM cron.job
            WHERE jobname IN ('sbc-daily-reset', 'sbc-daily-reset-22h', 'sbc-daily-reset-midnight')
        LOOP
            PERFORM cron.unschedule(job_rec.jobid);
        END LOOP;

        PERFORM cron.schedule(
            'sbc-daily-reset-midnight',
            '5 23 * * *',
            $cmd$SELECT public.sbc_reset_daily_presences()$cmd$
        );
    END IF;
END $$;

-- Vérification rapide à exécuter manuellement dans le SQL Editor Supabase :
-- SELECT jobid, jobname, schedule, active FROM cron.job;
-- SELECT * FROM cron.job_run_details ORDER BY start_time DESC LIMIT 10;
