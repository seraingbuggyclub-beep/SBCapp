-- =========================================================================
-- CORRECTIF DOUBLON BRUCE NINANE + LIBELLÉ SAISON DANS RPC PAIEMENT PILOTE
-- =========================================================================
-- Colonnes réelles de public.accounting_transactions :
-- id, date, type, category, payment_method, amount, description,
-- receipt_url, source_type, source_id, entry_key, author_id, created_at
-- (pas de colonne updated_at).

-- 1. Rattacher l'écriture comptable à la vraie ligne 2027 et inclure la saison
UPDATE public.accounting_transactions
SET source_id = 'f30c0b62-30c1-4b71-85a3-3246f242d8bd',
    description = 'Cotisation 2027 - NINANE Bruce'
WHERE id = '91720ca4-19a8-49f0-8058-bb022690f558'
  AND source_type = 'MEMBERSHIP';

-- 2. Supprimer le doublon 2026 créé par la 2e validation
DELETE FROM public.membership_payments
WHERE id = '3d161726-f939-4a87-9620-9514e791c92c'
  AND user_id = 'e387cbd5-1a81-4604-9594-4f37e9be230d'
  AND year = 2026;

-- 3. Mettre à jour validate_pilot_payment_with_date_atomic pour inclure la saison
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
    v_desc := 'Cotisation ' || v_year || ' - ' || COALESCE(NULLIF(btrim(UPPER(COALESCE(v_member.last_name, '')) || ' ' || COALESCE(v_member.first_name, '')), ''), 'Membre');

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
