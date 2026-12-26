-- ==============================================================================
-- Migration Lot 1 : Droit buvette actif pour tous + Validation pilote (date de valeur)
-- Date : 2026-12-26
-- Seraing Buggy Club (ASBL)
-- Script idempotent (exécutable plusieurs fois sans erreur)
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Trigger d'inscription : buvette_status = 'active' pour TOUS les rôles
--    (visitor, daily_member, member) et conservation de membership_choice
-- ------------------------------------------------------------------------------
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
    v_raw_choice text := lower(btrim(COALESCE(v_meta->>'membership_choice', '')));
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
    v_role := CASE
        WHEN v_raw_role IN ('member', 'daily_member', 'visitor') THEN v_raw_role
        ELSE 'visitor'
    END;
    v_membership_choice := CASE
        WHEN v_raw_choice IN ('annual', 'daily_member', 'visitor') THEN v_raw_choice
        WHEN v_role = 'member' THEN 'annual'
        ELSE v_role
    END;
    v_is_pilot := v_role IN ('member', 'daily_member') OR v_membership_choice = 'annual';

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

    INSERT INTO public.sbc_members (
        id, email, first_name, last_name, role,
        phone, street_number, zip_code, city, birth_date,
        membership_choice, transponder_number,
        roi_accepted, roi_accepted_at, insurance_ack, insurance_ack_at,
        guardian_name, guardian_email, guardian_consent_at,
        consent_email_club_news, consent_email_events, consent_image_rights,
        consent_whatsapp_group, consent_updated_at,
        payment_status, buvette_status, wallet_balance, tab_balance, updated_at
    )
    VALUES (
        NEW.id, COALESCE(NEW.email, ''), v_first_name, v_last_name, v_role::public.sbc_role,
        v_phone, v_street_number, v_zip_code, v_city, v_birth_date,
        v_membership_choice, v_transponder_number,
        v_roi_accepted, CASE WHEN v_roi_accepted THEN v_now ELSE NULL END,
        v_insurance_ack, CASE WHEN v_insurance_ack THEN v_now ELSE NULL END,
        v_guardian_name, v_guardian_email,
        CASE WHEN v_guardian_consent THEN v_now ELSE NULL END,
        v_consent_club_news, v_consent_events, v_consent_image_rights,
        false, v_now,
        'pending', 'active', 0.00, 0.00, v_now
    )
    ON CONFLICT (id) DO NOTHING
    RETURNING id INTO v_inserted_id;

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

-- ------------------------------------------------------------------------------
-- 2. Trigger de protection : buvette_status forcé à 'active' à l'INSERT
--    (admin peut toujours suspendre manuellement ensuite via UPDATE)
-- ------------------------------------------------------------------------------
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
        IF NEW.role::text NOT IN ('member', 'daily_member', 'visitor') THEN
            RAISE EXCEPTION 'Accès refusé : rôle non autorisé à l''inscription.';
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

-- ------------------------------------------------------------------------------
-- 3. Rattrapage : activer la buvette pour tous les profils encore en 'pending'
--    (ne touche pas aux comptes 'suspended')
-- ------------------------------------------------------------------------------
UPDATE public.sbc_members
SET buvette_status = 'active',
    updated_at = now()
WHERE buvette_status = 'pending';

-- ------------------------------------------------------------------------------
-- 4. RPC atomique : Validation paiement pilote avec date de réception réelle
--    - Crée la ligne membership_payments si absente (validité 01/01 -> 31/12)
--    - Passe sbc_members en paid / annual / buvette active / role member
--    - Insère l'écriture dans accounting_transactions à p_received_date
--      avec libellé normalisé "Cotisation NOM Prénom" (anti-doublon entry_key)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.validate_pilot_payment_with_date_atomic(
    p_member_id uuid,
    p_payment_id uuid DEFAULT NULL,
    p_year integer DEFAULT NULL,
    p_formula text DEFAULT 'with_fba',
    p_special_rate_id text DEFAULT NULL,
    p_amount numeric DEFAULT 0,
    p_payment_method text DEFAULT 'virement',
    p_received_date date DEFAULT CURRENT_DATE,
    p_includes_championship boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_uid uuid := auth.uid();
    v_now timestamptz := now();
    v_current_year integer := EXTRACT(YEAR FROM CURRENT_DATE)::integer;
    v_year integer := COALESCE(p_year, v_current_year);
    v_received_date date := COALESCE(p_received_date, CURRENT_DATE);
    v_member record;
    v_payment record;
    v_payment_id uuid;
    v_final_amount numeric(10, 2);
    v_accounting_method text;
    v_desc text;
    v_member_activated boolean := false;
    v_prev_sub text := current_setting('request.jwt.claim.sub', true);
    v_prev_claims text := current_setting('request.jwt.claims', true);
BEGIN
    IF v_uid IS NULL OR NOT public.is_sbc_admin() THEN
        RAISE EXCEPTION 'Action réservée aux administrateurs.';
    END IF;

    IF p_payment_method NOT IN ('virement', 'cash', 'autre') THEN
        RAISE EXCEPTION 'Mode de paiement invalide.';
    END IF;

    IF p_formula NOT IN ('with_fba', 'without_fba', 'special') THEN
        RAISE EXCEPTION 'Formule de cotisation invalide.';
    END IF;

    IF p_amount IS NULL OR p_amount < 0 THEN
        RAISE EXCEPTION 'Montant de cotisation invalide.';
    END IF;

    SELECT id, first_name, last_name, role::text AS role_text, license_number
    INTO v_member
    FROM public.sbc_members
    WHERE id = p_member_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Pilote introuvable.';
    END IF;

    IF p_payment_id IS NOT NULL THEN
        SELECT * INTO v_payment
        FROM public.membership_payments
        WHERE id = p_payment_id
        FOR UPDATE;
    ELSE
        SELECT * INTO v_payment
        FROM public.membership_payments
        WHERE user_id = p_member_id AND year = v_year
        FOR UPDATE;
    END IF;

    v_final_amount := ROUND(COALESCE(p_amount, v_payment.amount, 0), 2);

    IF FOUND THEN
        UPDATE public.membership_payments
        SET status = 'paid',
            formula = COALESCE(p_formula, formula),
            special_rate_id = CASE WHEN p_formula = 'special' THEN p_special_rate_id ELSE NULL END,
            includes_fba = (p_formula <> 'without_fba'),
            includes_belgian_championship = COALESCE(p_includes_championship, includes_belgian_championship),
            amount = v_final_amount,
            payment_method = p_payment_method,
            validated_by = v_uid,
            validated_at = v_now,
            updated_at = v_now
        WHERE id = v_payment.id
        RETURNING id INTO v_payment_id;
    ELSE
        INSERT INTO public.membership_payments (
            user_id, year, formula, special_rate_id, includes_fba,
            license_number, includes_belgian_championship, applied_discount,
            amount, status, payment_method, validated_by, validated_at,
            created_at, updated_at
        )
        VALUES (
            p_member_id, v_year, p_formula,
            CASE WHEN p_formula = 'special' THEN p_special_rate_id ELSE NULL END,
            (p_formula <> 'without_fba'),
            v_member.license_number,
            COALESCE(p_includes_championship, false),
            0.00,
            v_final_amount, 'paid', p_payment_method, v_uid, v_now,
            v_now, v_now
        )
        RETURNING id INTO v_payment_id;
    END IF;

    IF v_year <= v_current_year THEN
        PERFORM set_config('request.jwt.claim.sub', '', true);
        PERFORM set_config('request.jwt.claims', '', true);

        UPDATE public.sbc_members
        SET payment_status = 'paid',
            buvette_status = 'active',
            membership_choice = 'annual',
            role = CASE
                WHEN role::text IN ('visitor', 'daily_member') THEN 'member'::public.sbc_role
                ELSE role
            END,
            updated_at = v_now
        WHERE id = p_member_id;

        PERFORM set_config('request.jwt.claim.sub', COALESCE(v_prev_sub, ''), true);
        PERFORM set_config('request.jwt.claims', COALESCE(v_prev_claims, ''), true);
        v_member_activated := true;
    END IF;

    v_accounting_method := CASE WHEN p_payment_method = 'cash' THEN 'ESPECES' ELSE 'BANQUE' END;
    v_desc := 'Cotisation ' || COALESCE(NULLIF(btrim(UPPER(COALESCE(v_member.last_name, '')) || ' ' || COALESCE(v_member.first_name, '')), ''), 'Membre');

    IF v_final_amount > 0 THEN
        INSERT INTO public.accounting_transactions (
            date, type, category, payment_method, amount,
            description, source_type, source_id, entry_key, author_id
        )
        VALUES (
            v_received_date, 'RECETTE', 'COTISATION', v_accounting_method, v_final_amount,
            v_desc, 'MEMBERSHIP', v_payment_id, 'BASE', v_uid
        )
        ON CONFLICT (source_type, source_id, entry_key)
        WHERE source_type = 'MEMBERSHIP' AND source_id IS NOT NULL AND entry_key IS NOT NULL
        DO NOTHING;
    END IF;

    RETURN jsonb_build_object(
        'payment_id', v_payment_id,
        'member_id', p_member_id,
        'year', v_year,
        'received_date', v_received_date,
        'amount', v_final_amount,
        'member_activated', v_member_activated,
        'description', v_desc
    );
END;
$$;

REVOKE ALL ON FUNCTION public.validate_pilot_payment_with_date_atomic(uuid, uuid, integer, text, text, numeric, text, date, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.validate_pilot_payment_with_date_atomic(uuid, uuid, integer, text, text, numeric, text, date, boolean) TO authenticated;
