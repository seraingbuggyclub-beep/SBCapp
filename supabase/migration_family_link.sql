-- ==============================================================================
-- Migration : Rattachement Tarif Famille (primary_member_id) + RPC RGPD
-- Seraing Buggy Club (ASBL)
-- ==============================================================================
-- Regles :
-- 1. Ajoute primary_member_id (FK -> sbc_members.id, ON DELETE SET NULL) sur
--    sbc_members et membership_payments, avec CHECK anti-auto-rattachement.
-- 2. Cree la RPC SECURITY DEFINER search_primary_member_candidates(p_query)
--    strictement conforme RGPD (min 3 car., max 8 lignes, exclut auth.uid(),
--    retourne uniquement id, display_name = "Prenom Nom", has_active_membership).
-- 3. Met a jour handle_new_user() pour valider et enregistrer primary_member_id.
-- 4. Laisse toutes les policies RLS existantes intactes.
-- ==============================================================================

-- 1. Colonne primary_member_id sur sbc_members
ALTER TABLE public.sbc_members
  ADD COLUMN IF NOT EXISTS primary_member_id uuid NULL
  REFERENCES public.sbc_members(id) ON DELETE SET NULL;

ALTER TABLE public.sbc_members
  DROP CONSTRAINT IF EXISTS chk_sbc_members_not_self_primary;
ALTER TABLE public.sbc_members
  ADD CONSTRAINT chk_sbc_members_not_self_primary
  CHECK (primary_member_id IS DISTINCT FROM id);

CREATE INDEX IF NOT EXISTS idx_sbc_members_primary_member_id
  ON public.sbc_members(primary_member_id)
  WHERE primary_member_id IS NOT NULL;

-- 2. Colonne primary_member_id sur membership_payments (historique saisonnier)
ALTER TABLE public.membership_payments
  ADD COLUMN IF NOT EXISTS primary_member_id uuid NULL
  REFERENCES public.sbc_members(id) ON DELETE SET NULL;

ALTER TABLE public.membership_payments
  DROP CONSTRAINT IF EXISTS chk_membership_payments_not_self_primary;
ALTER TABLE public.membership_payments
  ADD CONSTRAINT chk_membership_payments_not_self_primary
  CHECK (primary_member_id IS DISTINCT FROM user_id);

CREATE INDEX IF NOT EXISTS idx_membership_payments_primary_member_id
  ON public.membership_payments(primary_member_id)
  WHERE primary_member_id IS NOT NULL;

-- 3. RPC RGPD de recherche de compte principal (aucun email / telephone expose)
CREATE OR REPLACE FUNCTION public.search_primary_member_candidates(p_query text)
RETURNS TABLE (
  id uuid,
  display_name text,
  has_active_membership boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_clean text := btrim(COALESCE(p_query, ''));
BEGIN
  IF v_uid IS NULL OR char_length(v_clean) < 3 THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    m.id,
    btrim(COALESCE(m.first_name, '') || ' ' || COALESCE(m.last_name, '')) AS display_name,
    (m.payment_status = 'paid' AND m.role::text IN ('member', 'referent', 'admin')) AS has_active_membership
  FROM public.sbc_members m
  WHERE m.id <> v_uid
    AND (
      btrim(COALESCE(m.first_name, '') || ' ' || COALESCE(m.last_name, '')) ILIKE ('%' || v_clean || '%')
      OR btrim(COALESCE(m.last_name, '') || ' ' || COALESCE(m.first_name, '')) ILIKE ('%' || v_clean || '%')
    )
  ORDER BY has_active_membership DESC, m.last_name ASC, m.first_name ASC
  LIMIT 8;
END;
$$;

REVOKE ALL ON FUNCTION public.search_primary_member_candidates(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.search_primary_member_candidates(text) TO authenticated;

-- 4. Mise a jour handle_new_user() pour prendre en charge primary_member_id valide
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
    v_raw_primary_id text;
    v_primary_member_id uuid := NULL;

    v_roi_accepted boolean;
    v_insurance_ack boolean;
    v_guardian_consent boolean;
    v_consent_club_news boolean;
    v_consent_events boolean;
    v_consent_image_rights boolean;
    v_inserted_id uuid;
BEGIN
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

    v_first_name := COALESCE(NULLIF(btrim(v_meta->>'first_name'), ''), 'Membre');
    v_last_name := COALESCE(NULLIF(btrim(v_meta->>'last_name'), ''), 'SBC');
    v_phone := NULLIF(btrim(v_meta->>'phone'), '');
    v_street_number := NULLIF(btrim(v_meta->>'street_number'), '');
    v_zip_code := NULLIF(btrim(v_meta->>'zip_code'), '');
    v_city := NULLIF(btrim(v_meta->>'city'), '');
    v_transponder_number := NULLIF(btrim(v_meta->>'transponder_number'), '');
    v_guardian_name := NULLIF(btrim(v_meta->>'guardian_name'), '');
    v_guardian_email := NULLIF(btrim(v_meta->>'guardian_email'), '');

    v_raw_primary_id := NULLIF(btrim(v_meta->>'primary_member_id'), '');
    IF v_raw_primary_id IS NOT NULL AND v_raw_primary_id ~ '^[0-9a-fA-F-]{36}$' THEN
        BEGIN
            SELECT m.id INTO v_primary_member_id
            FROM public.sbc_members m
            WHERE m.id = v_raw_primary_id::uuid
              AND m.id <> NEW.id;
        EXCEPTION WHEN others THEN
            v_primary_member_id := NULL;
        END;
    END IF;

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
        primary_member_id,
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
        v_primary_member_id,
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
