-- ==============================================================================
-- Migration : Bascule annuelle de saison, audit & confirmation référents
-- Date : 2027-01-01
-- Seraing Buggy Club (ASBL)
-- Script idempotent (exécutable plusieurs fois sans erreur)
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Table d'audit des bascules de saison (automatiques & retraits référents)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.membership_season_rollover_logs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    season_year integer NOT NULL,
    member_id uuid REFERENCES public.sbc_members(id) ON DELETE SET NULL,
    previous_role text NOT NULL,
    new_role text NOT NULL,
    previous_payment_status text NOT NULL,
    new_payment_status text NOT NULL,
    reason text NOT NULL CHECK (char_length(btrim(reason)) > 0),
    executed_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_rollover_logs_year
    ON public.membership_season_rollover_logs(season_year);
CREATE INDEX IF NOT EXISTS idx_rollover_logs_member
    ON public.membership_season_rollover_logs(member_id);

ALTER TABLE public.membership_season_rollover_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Lecture audit bascule reservee aux admins" ON public.membership_season_rollover_logs;
CREATE POLICY "Lecture audit bascule reservee aux admins"
ON public.membership_season_rollover_logs
FOR SELECT
TO authenticated
USING (public.is_sbc_admin());

-- ------------------------------------------------------------------------------
-- 2. Table de confirmation annuelle des référents (période tampon admin)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.membership_referent_confirmations (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    member_id uuid NOT NULL REFERENCES public.sbc_members(id) ON DELETE CASCADE,
    season_year integer NOT NULL,
    status text NOT NULL CHECK (status IN ('confirmed', 'revoked')),
    confirmed_by uuid REFERENCES public.sbc_members(id) ON DELETE SET NULL,
    confirmed_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (member_id, season_year)
);

CREATE INDEX IF NOT EXISTS idx_referent_confirmations_year
    ON public.membership_referent_confirmations(season_year);

ALTER TABLE public.membership_referent_confirmations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Gestion confirmations referents par les admins" ON public.membership_referent_confirmations;
CREATE POLICY "Gestion confirmations referents par les admins"
ON public.membership_referent_confirmations
FOR ALL
TO authenticated
USING (public.is_sbc_admin())
WITH CHECK (public.is_sbc_admin());

-- ------------------------------------------------------------------------------
-- 3. Modèle d'e-mail Resend pour la confirmation de rôle référent
-- ------------------------------------------------------------------------------
INSERT INTO public.email_templates (template_key, name, subject, body, available_variables)
VALUES (
    'referent_season_confirmation',
    'Confirmation rôle référent (nouvelle saison)',
    'SBC ASBL — Renouvellement de votre rôle de référent {saison}',
    E'Bonjour {prenom} {nom},\n\nLa nouvelle saison {saison} débute et nous faisons le point avec l''ensemble des référents du Seraing Buggy Club.\n\nSouhaitez-vous conserver votre rôle de référent pour la saison {saison} ?\n\nSi vous ne souhaitez pas reconduire cet engagement, merci de nous en informer afin que nous puissions convenir ensemble de la restitution des clés et de la clôture des accès liés à ce rôle.\nVotre compte buvette ainsi que votre solde éventuel resteront bien entendu intacts.\n\nDans l''attente de votre retour,\nLe Comité — Seraing Buggy Club ASBL',
    ARRAY['prenom', 'nom', 'saison']
)
ON CONFLICT (template_key) DO NOTHING;

-- ------------------------------------------------------------------------------
-- 4. Helper SQL miroir de isSimulatorTestAccount (src/modules/members/utils/test-accounts.ts)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_simulator_test_member(
    p_email text,
    p_license text DEFAULT NULL,
    p_fba_license text DEFAULT NULL
)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $$
    SELECT (
        lower(btrim(COALESCE(p_email, ''))) ~ '^test\.[^@]+@sbc\.com$'
        OR upper(btrim(COALESCE(p_license, ''))) IN ('SBC-DAILY', 'SBC-MEMBER', 'SBC-REFERENT', 'SBC-VISITOR')
        OR upper(btrim(COALESCE(p_fba_license, ''))) IN ('SBC-DAILY', 'SBC-MEMBER', 'SBC-REFERENT', 'SBC-VISITOR')
    );
$$;

-- ------------------------------------------------------------------------------
-- 5. RPC idempotente : public.sbc_rollover_membership_season
--    - Bascule uniquement les role = 'member' sans membership_payments paid pour p_target_year
--    - Exclut les comptes de test/simulateur
--    - Ne touche JAMAIS aux referent, admin, buvette_status, wallet_balance ou tab_balance
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.sbc_rollover_membership_season(
    p_target_year integer,
    p_dry_run boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_uid uuid := auth.uid();
    v_rec RECORD;
    v_new_status text;
    v_count integer := 0;
    v_items jsonb := '[]'::jsonb;
BEGIN
    IF v_uid IS NOT NULL AND NOT public.is_sbc_admin() THEN
        RAISE EXCEPTION 'Accès refusé : action réservée au système ou aux administrateurs.';
    END IF;

    IF p_target_year IS NULL OR p_target_year < 2020 OR p_target_year > 2100 THEN
        RAISE EXCEPTION 'Année de saison invalide.';
    END IF;

    FOR v_rec IN
        SELECT
            m.id,
            m.role::text AS role_text,
            m.payment_status,
            EXISTS (
                SELECT 1
                FROM public.membership_payments mp
                WHERE mp.user_id = m.id
                  AND mp.year = p_target_year
                  AND mp.status = 'pending'
            ) AS has_pending_target
        FROM public.sbc_members m
        WHERE m.role::text = 'member'
          AND NOT public.is_simulator_test_member(m.email, m.license_number, m.fba_license_number)
          AND NOT EXISTS (
              SELECT 1
              FROM public.membership_payments mp
              WHERE mp.user_id = m.id
                AND mp.year = p_target_year
                AND mp.status = 'paid'
          )
        ORDER BY m.id
    LOOP
        v_new_status := CASE WHEN v_rec.has_pending_target THEN 'pending' ELSE 'expired' END;
        v_count := v_count + 1;
        v_items := v_items || jsonb_build_object(
            'member_id', v_rec.id,
            'previous_role', v_rec.role_text,
            'new_role', 'visitor',
            'previous_payment_status', v_rec.payment_status,
            'new_payment_status', v_new_status
        );

        IF NOT p_dry_run THEN
            UPDATE public.sbc_members
            SET role = 'visitor'::public.sbc_role,
                payment_status = v_new_status,
                updated_at = now()
            WHERE id = v_rec.id;

            INSERT INTO public.membership_season_rollover_logs (
                season_year,
                member_id,
                previous_role,
                new_role,
                previous_payment_status,
                new_payment_status,
                reason
            )
            VALUES (
                p_target_year,
                v_rec.id,
                v_rec.role_text,
                'visitor',
                v_rec.payment_status,
                v_new_status,
                'bascule_annuelle_auto_cotisation_non_payee'
            );
        END IF;
    END LOOP;

    RETURN jsonb_build_object(
        'target_year', p_target_year,
        'dry_run', p_dry_run,
        'impacted_count', v_count,
        'items', v_items
    );
END;
$$;

REVOKE ALL ON FUNCTION public.sbc_rollover_membership_season(integer, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sbc_rollover_membership_season(integer, boolean) TO authenticated;

-- ------------------------------------------------------------------------------
-- 6. Planification pg_cron idempotente : 1er janvier à 00:05 (Europe/Brussels)
--    31/12 à 23:05 UTC = 01/01 à 00:05 CET (heure d'hiver belge)
-- ------------------------------------------------------------------------------
DO $$
DECLARE
    v_job_rec RECORD;
BEGIN
    IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
        FOR v_job_rec IN
            SELECT jobid FROM cron.job WHERE jobname = 'sbc-annual-season-rollover'
        LOOP
            PERFORM cron.unschedule(v_job_rec.jobid);
        END LOOP;

        PERFORM cron.schedule(
            'sbc-annual-season-rollover',
            '5 23 31 12 *',
            $cmd$SELECT public.sbc_rollover_membership_season(EXTRACT(YEAR FROM (now() AT TIME ZONE 'Europe/Brussels'))::integer, false);$cmd$
        );
    END IF;
END $$;
