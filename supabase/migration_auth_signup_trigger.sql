-- ==============================================================================
-- Migration : Trigger d'inscription automatique auth.users -> sbc_members & RGPD
-- Date : 2026-12-23
-- Seraing Buggy Club (ASBL)
-- ==============================================================================
-- À exécuter dans le SQL Editor de Supabase.
-- Résout l'erreur RLS "new row violates row-level security policy for table
-- sbc_members" lors du signUp() quand la confirmation d'email est active
-- (ou quand la session SSR n'est pas encore propagée).
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_meta jsonb := COALESCE(NEW.raw_user_meta_data, '{}'::jsonb);
    v_now timestamptz := now();
    v_raw_role text := lower(btrim(COALESCE(v_meta->>'role', '')));
    v_role text;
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
    -- 1. Whitelist stricte du rôle (empêche toute élévation de privilège)
    v_role := CASE
        WHEN v_raw_role IN ('member', 'daily_member', 'visitor') THEN v_raw_role
        ELSE 'visitor'
    END;
    v_is_pilot := v_role IN ('member', 'daily_member');

    -- 2. Nettoyage robuste des champs texte (NULLIF sur chaînes vides)
    v_first_name := COALESCE(NULLIF(btrim(v_meta->>'first_name'), ''), 'Membre');
    v_last_name := COALESCE(NULLIF(btrim(v_meta->>'last_name'), ''), 'SBC');
    v_phone := NULLIF(btrim(v_meta->>'phone'), '');
    v_street_number := NULLIF(btrim(v_meta->>'street_number'), '');
    v_zip_code := NULLIF(btrim(v_meta->>'zip_code'), '');
    v_city := NULLIF(btrim(v_meta->>'city'), '');
    v_transponder_number := NULLIF(btrim(v_meta->>'transponder_number'), '');
    v_guardian_name := NULLIF(btrim(v_meta->>'guardian_name'), '');
    v_guardian_email := NULLIF(btrim(v_meta->>'guardian_email'), '');

    -- Cast sûr pour birth_date (format YYYY-MM-DD uniquement)
    v_raw_birth_date := NULLIF(btrim(v_meta->>'birth_date'), '');
    IF v_raw_birth_date IS NOT NULL AND v_raw_birth_date ~ '^\d{4}-\d{2}-\d{2}$' THEN
        BEGIN
            v_birth_date := v_raw_birth_date::date;
        EXCEPTION WHEN others THEN
            v_birth_date := NULL;
        END;
    END IF;

    -- Cast sûr des booléens (aucune exception si valeur inattendue)
    v_roi_accepted := v_is_pilot AND lower(COALESCE(v_meta->>'roi_accepted', 'false')) = 'true';
    v_insurance_ack := v_is_pilot AND lower(COALESCE(v_meta->>'insurance_ack', 'false')) = 'true';
    v_guardian_consent := lower(COALESCE(v_meta->>'guardian_consent', 'false')) = 'true';
    v_consent_club_news := lower(COALESCE(v_meta->>'consent_email_club_news', 'false')) = 'true';
    v_consent_events := lower(COALESCE(v_meta->>'consent_email_events', 'false')) = 'true';
    v_consent_image_rights := lower(COALESCE(v_meta->>'consent_image_rights', 'false')) = 'true';

    -- 3. Création idempotente du profil membre (statuts et soldes forcés côté serveur)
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
        CASE WHEN v_role = 'member' THEN 'annual' ELSE v_role END,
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
        'pending',
        0.00,
        0.00,
        v_now
    )
    ON CONFLICT (id) DO NOTHING
    RETURNING id INTO v_inserted_id;

    -- 4. Journalisation RGPD (avec horodatage serveur) si le profil vient d'être créé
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

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW
EXECUTE FUNCTION public.handle_new_user();
