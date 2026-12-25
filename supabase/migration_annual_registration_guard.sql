-- ==============================================================================
-- Migration : Role visitor par defaut + Interrupteur inscriptions Membre Annuel
-- Seraing Buggy Club (ASBL)
-- ==============================================================================
-- Regles :
-- 1. Ajoute annual_registrations_open (boolean NOT NULL DEFAULT true) sur
--    public.sbc_membership_pricing. Policies RLS inchangees (SELECT public,
--    ecriture reservee a public.is_sbc_admin()).
-- 2. handle_new_user() force role = 'visitor' pour tout candidat 'member'
--    (daily_member reste autorise a l'inscription).
-- 3. buvette_status est initialise a 'active' (regle zero decouvert maintenue
--    par submit_bar_self_service_order pour visitor et daily_member).
-- 4. Si annual_registrations_open = false sur la saison active, meme un appel
--    direct a signUp() ne peut pas enregistrer membership_choice = 'annual'.
-- 5. La promotion automatique visitor -> member reste assuree par la RPC
--    validate_membership_payment_atomic lors de la validation du paiement.
-- ==============================================================================

-- 1. Interrupteur admin d'ouverture des inscriptions "Membre Annuel"
ALTER TABLE public.sbc_membership_pricing
  ADD COLUMN IF NOT EXISTS annual_registrations_open boolean NOT NULL DEFAULT true;

-- 2. Trigger d'inscription automatique auth.users -> sbc_members
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_meta jsonb := COALESCE(NEW.raw_user_meta_data, '{}'::jsonb);
    v_now timestamptz := now();
    v_today date := CURRENT_DATE;
    v_current_year integer := EXTRACT(YEAR FROM v_today)::integer;
    v_raw_role text := lower(btrim(COALESCE(v_meta->>'role', '')));
    v_requested_annual boolean := false;
    v_annual_open boolean := true;
    v_role text;
    v_membership_choice text;
    v_is_pilot boolean;

    v_first_name text;
    v_last_name text;
    v_phone text;
    v_street_number text;
    v_zip_code text;
    v_city text;
    v_raw_birth_date text;
    v_birth_date date := NULL;
    v_transponder_number text;
    v_guardian_name text;
    v_guardian_email text;

    v_roi_accepted boolean;
    v_insurance_ack boolean;
    v_guardian_consent boolean;
    v_consent_club_news boolean;
    v_consent_events boolean;
    v_consent_image_rights boolean;
    v_inserted_id uuid;
BEGIN
    -- Verifier si les inscriptions annuelles sont ouvertes sur la saison active
    SELECT COALESCE(
        (
            SELECT p.annual_registrations_open
            FROM public.sbc_membership_pricing p
            WHERE p.year = v_current_year + 1
              AND p.preregistration_enabled = true
              AND p.preregistration_start_date IS NOT NULL
              AND v_today >= p.preregistration_start_date
            LIMIT 1
        ),
        (
            SELECT p.annual_registrations_open
            FROM public.sbc_membership_pricing p
            WHERE p.year = v_current_year
            LIMIT 1
        ),
        true
    ) INTO v_annual_open;

    v_requested_annual := (
        v_raw_role = 'member'
        OR lower(btrim(COALESCE(v_meta->>'membership_choice', ''))) = 'annual'
    );

    -- Role force a 'visitor' pour tout candidat 'member' (daily_member autorise)
    IF v_raw_role = 'daily_member' THEN
        v_role := 'daily_member';
        v_membership_choice := 'daily_member';
    ELSIF v_requested_annual AND v_annual_open THEN
        v_role := 'visitor';
        v_membership_choice := 'annual';
    ELSE
        v_role := 'visitor';
        v_membership_choice := 'visitor';
    END IF;

    v_is_pilot := (v_role = 'daily_member' OR v_membership_choice = 'annual');

    -- Nettoyage des champs texte
    v_first_name := COALESCE(NULLIF(btrim(v_meta->>'first_name'), ''), 'Membre');
    v_last_name := COALESCE(NULLIF(btrim(v_meta->>'last_name'), ''), 'SBC');
    v_phone := NULLIF(btrim(v_meta->>'phone'), '');
    v_street_number := NULLIF(btrim(v_meta->>'street_number'), '');
    v_zip_code := NULLIF(btrim(v_meta->>'zip_code'), '');
    v_city := NULLIF(btrim(v_meta->>'city'), '');
    v_transponder_number := NULLIF(btrim(v_meta->>'transponder_number'), '');
    v_guardian_name := NULLIF(btrim(v_meta->>'guardian_name'), '');
    v_guardian_email := NULLIF(btrim(v_meta->>'guardian_email'), '');

    v_raw_birth_date := NULLIF(btrim(v_meta->>'birth_date'), '');
    IF v_raw_birth_date IS NOT NULL AND v_raw_birth_date ~ '^\d{4}-\d{2}-\d{2}$' THEN
        BEGIN
            v_birth_date := v_raw_birth_date::date;
        EXCEPTION WHEN others THEN
            v_birth_date := NULL;
        END;
    END IF;

    v_roi_accepted := v_is_pilot AND lower(COALESCE(v_meta->>'roi_accepted', 'false')) = 'true';
    v_insurance_ack := v_is_pilot AND lower(COALESCE(v_meta->>'insurance_ack', 'false')) = 'true';
    v_guardian_consent := lower(COALESCE(v_meta->>'guardian_consent', 'false')) = 'true';
    v_consent_club_news := lower(COALESCE(v_meta->>'consent_email_club_news', 'false')) = 'true';
    v_consent_events := lower(COALESCE(v_meta->>'consent_email_events', 'false')) = 'true';
    v_consent_image_rights := lower(COALESCE(v_meta->>'consent_image_rights', 'false')) = 'true';

    -- Creation idempotente du profil membre (buvette active, zero decouvert)
    INSERT INTO public.sbc_members (
        id,
        email,
        first_name,
        last_name,
        role,
        phone,
        street_number,
        zip_code,
        city,
        birth_date,
        membership_choice,
        transponder_number,
        roi_accepted,
        roi_accepted_at,
        insurance_ack,
        insurance_ack_at,
        guardian_name,
        guardian_email,
        guardian_consent_at,
        consent_email_club_news,
        consent_email_events,
        consent_image_rights,
        consent_whatsapp_group,
        consent_updated_at,
        payment_status,
        buvette_status,
        wallet_balance,
        tab_balance,
        updated_at
    )
    VALUES (
        NEW.id,
        COALESCE(NEW.email, ''),
        v_first_name,
        v_last_name,
        v_role::public.sbc_role,
        v_phone,
        v_street_number,
        v_zip_code,
        v_city,
        v_birth_date,
        v_membership_choice,
        v_transponder_number,
        v_roi_accepted,
        CASE WHEN v_roi_accepted THEN v_now ELSE NULL END,
        v_insurance_ack,
        CASE WHEN v_insurance_ack THEN v_now ELSE NULL END,
        v_guardian_name,
        v_guardian_email,
        CASE WHEN v_guardian_consent THEN v_now ELSE NULL END,
        v_consent_club_news,
        v_consent_events,
        v_consent_image_rights,
        false,
        v_now,
        'pending',
        'active',
        0.00,
        0.00,
        v_now
    )
    ON CONFLICT (id) DO NOTHING
    RETURNING id INTO v_inserted_id;

    -- Journalisation RGPD
    IF v_inserted_id IS NOT NULL THEN
        INSERT INTO public.gdpr_consent_logs (member_id, consent_type, granted, source, created_at)
        VALUES
            (NEW.id, 'consent_email_club_news', v_consent_club_news, 'signup_trigger', v_now),
            (NEW.id, 'consent_email_events', v_consent_events, 'signup_trigger', v_now),
            (NEW.id, 'consent_image_rights', v_consent_image_rights, 'signup_trigger', v_now);

        IF v_is_pilot THEN
            INSERT INTO public.gdpr_consent_logs (member_id, consent_type, granted, source, created_at)
            VALUES
                (NEW.id, 'roi_accepted', v_roi_accepted, 'signup_trigger', v_now),
                (NEW.id, 'insurance_ack', v_insurance_ack, 'signup_trigger', v_now);
        END IF;

        IF v_guardian_consent THEN
            INSERT INTO public.gdpr_consent_logs (member_id, consent_type, granted, source, created_at)
            VALUES (NEW.id, 'guardian_consent', true, 'signup_trigger', v_now);
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC;

-- 3. Trigger de protection des colonnes sensibles (interdit l'INSERT direct en 'member')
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
            RAISE EXCEPTION 'Accès refusé : le rôle initial doit être visitor ou daily_member.';
        END IF;

        NEW.payment_status := 'pending';
        NEW.buvette_status := 'active';
        NEW.wallet_balance := 0.00;
        NEW.tab_balance := 0.00;
        NEW.permissions := NULL;
        RETURN NEW;
    END IF;

    IF TG_OP = 'UPDATE' THEN
        IF NEW.role IS DISTINCT FROM OLD.role
           OR NEW.permissions IS DISTINCT FROM OLD.permissions
           OR NEW.referent_permissions IS DISTINCT FROM OLD.referent_permissions
           OR NEW.payment_status IS DISTINCT FROM OLD.payment_status
           OR NEW.buvette_status IS DISTINCT FROM OLD.buvette_status
           OR NEW.wallet_balance IS DISTINCT FROM OLD.wallet_balance
           OR NEW.tab_balance IS DISTINCT FROM OLD.tab_balance THEN
            RAISE EXCEPTION 'Accès refusé : modification des rôles, statuts ou soldes réservée aux administrateurs.';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;
