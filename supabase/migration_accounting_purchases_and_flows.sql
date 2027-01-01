-- ==============================================================================
-- Migration : Achats / Remboursements, Double écriture SKIM_OUT & Caisse Cotisation
-- Date : 2027-01-01
-- Seraing Buggy Club (ASBL)
-- Script idempotent (exécutable plusieurs fois sans erreur)
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Extension de source_type sur accounting_transactions pour 'PURCHASE'
-- ------------------------------------------------------------------------------
ALTER TABLE public.accounting_transactions
    DROP CONSTRAINT IF EXISTS accounting_transactions_source_type_check;

ALTER TABLE public.accounting_transactions
    ADD CONSTRAINT accounting_transactions_source_type_check
    CHECK (source_type IN (
        'MANUAL',
        'MEMBERSHIP',
        'BAR_SESSION',
        'EVENT_REGISTRATION',
        'REGISTER_CASH_MOVEMENT',
        'PURCHASE'
    ));

-- Index unique anti-doublon pour les écritures issues des achats / remboursements
CREATE UNIQUE INDEX IF NOT EXISTS idx_accounting_unique_purchase_entry
    ON public.accounting_transactions (source_type, source_id, entry_key)
    WHERE source_type = 'PURCHASE' AND source_id IS NOT NULL AND entry_key IS NOT NULL;

-- ------------------------------------------------------------------------------
-- 2. Table public.accounting_purchases (achats rapides & remboursements)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.accounting_purchases (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    purchase_date date NOT NULL DEFAULT CURRENT_DATE,
    label text NOT NULL CHECK (char_length(btrim(label)) > 0),
    category text NOT NULL,
    amount numeric(10, 2) NOT NULL CHECK (amount > 0),
    payment_mode text NOT NULL CHECK (payment_mode IN ('ASBL_CARD', 'CASH_REGISTER', 'PERSONAL_ADVANCE')),
    register_id uuid REFERENCES public.bar_registers(id) ON DELETE SET NULL,
    receipt_storage_key text NOT NULL CHECK (char_length(btrim(receipt_storage_key)) > 0),
    receipt_filename text NOT NULL,
    receipt_mime_type text NOT NULL,
    status text NOT NULL CHECK (status IN (
        'PENDING_VALIDATION',
        'APPROVED',
        'TO_REIMBURSE',
        'REIMBURSED',
        'REJECTED'
    )) DEFAULT 'PENDING_VALIDATION',
    committee_approved_ack boolean NOT NULL DEFAULT false,
    invoice_requested_ack boolean NOT NULL DEFAULT false,
    submitted_by uuid REFERENCES public.sbc_members(id) ON DELETE SET NULL,
    validated_by uuid REFERENCES public.sbc_members(id) ON DELETE SET NULL,
    validated_at timestamptz,
    reimbursed_by uuid REFERENCES public.sbc_members(id) ON DELETE SET NULL,
    reimbursed_at timestamptz,
    reimbursement_method text CHECK (reimbursement_method IN ('BANQUE', 'ESPECES')),
    reimbursement_register_id uuid REFERENCES public.bar_registers(id) ON DELETE SET NULL,
    accounting_transaction_id uuid REFERENCES public.accounting_transactions(id) ON DELETE SET NULL,
    rejection_reason text,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_purchases_status ON public.accounting_purchases(status);
CREATE INDEX IF NOT EXISTS idx_purchases_date ON public.accounting_purchases(purchase_date DESC);
CREATE INDEX IF NOT EXISTS idx_purchases_submitted_by ON public.accounting_purchases(submitted_by);

ALTER TABLE public.accounting_purchases ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Lecture achats admin ou createur" ON public.accounting_purchases;
CREATE POLICY "Lecture achats admin ou createur"
ON public.accounting_purchases
FOR SELECT
TO authenticated
USING (
    public.is_sbc_admin()
    OR submitted_by = auth.uid()
);

DROP POLICY IF EXISTS "Insertion achats admin ou referent" ON public.accounting_purchases;
CREATE POLICY "Insertion achats admin ou referent"
ON public.accounting_purchases
FOR INSERT
TO authenticated
WITH CHECK (
    submitted_by = auth.uid()
    AND EXISTS (
        SELECT 1 FROM public.sbc_members m
        WHERE m.id = auth.uid()
          AND m.role::text IN ('admin', 'referent')
    )
);

DROP POLICY IF EXISTS "Mise a jour achats reservee aux admins" ON public.accounting_purchases;
CREATE POLICY "Mise a jour achats reservee aux admins"
ON public.accounting_purchases
FOR UPDATE
TO authenticated
USING (public.is_sbc_admin())
WITH CHECK (public.is_sbc_admin());

DROP POLICY IF EXISTS "Suppression achats reservee aux admins" ON public.accounting_purchases;
CREATE POLICY "Suppression achats reservee aux admins"
ON public.accounting_purchases
FOR DELETE
TO authenticated
USING (public.is_sbc_admin());

-- ------------------------------------------------------------------------------
-- 3. RPC : approve_purchase_atomic(p_purchase_id)
--    - ASBL_CARD -> APPROVED + écriture DEPENSE BANQUE
--    - CASH_REGISTER -> APPROVED + débit bar_registers + mouvement caisse + DEPENSE ESPECES
--    - PERSONAL_ADVANCE -> TO_REIMBURSE (aucune écriture tant que non remboursé)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.approve_purchase_atomic(p_purchase_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_uid uuid := auth.uid();
    v_now timestamptz := now();
    v_p public.accounting_purchases%ROWTYPE;
    v_reg_name text;
    v_acc_id uuid;
    v_receipt_api text;
BEGIN
    IF v_uid IS NULL OR NOT public.is_sbc_admin() THEN
        RAISE EXCEPTION 'Action réservée aux administrateurs.';
    END IF;

    SELECT * INTO v_p
    FROM public.accounting_purchases
    WHERE id = p_purchase_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Achat introuvable.';
    END IF;

    IF v_p.status <> 'PENDING_VALIDATION' THEN
        RAISE EXCEPTION 'Cet achat n''est plus en attente de validation.';
    END IF;

    v_receipt_api := '/api/accounting/receipts/' || v_p.receipt_storage_key;

    IF v_p.payment_mode = 'PERSONAL_ADVANCE' THEN
        UPDATE public.accounting_purchases
        SET status = 'TO_REIMBURSE',
            validated_by = v_uid,
            validated_at = v_now,
            updated_at = v_now
        WHERE id = p_purchase_id;

        RETURN jsonb_build_object('purchase_id', p_purchase_id, 'status', 'TO_REIMBURSE');
    END IF;

    IF v_p.payment_mode = 'CASH_REGISTER' THEN
        IF v_p.register_id IS NULL THEN
            RAISE EXCEPTION 'Aucune caisse espèces sélectionnée pour cet achat.';
        END IF;

        SELECT name INTO v_reg_name
        FROM public.bar_registers
        WHERE id = v_p.register_id
        FOR UPDATE;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Caisse introuvable.';
        END IF;

        UPDATE public.bar_registers
        SET current_float = ROUND(GREATEST(0, COALESCE(current_float, 0) - v_p.amount), 2),
            updated_at = v_now
        WHERE id = v_p.register_id;

        INSERT INTO public.accounting_transactions (
            date, type, category, payment_method, amount,
            description, receipt_url, source_type, source_id, entry_key, register_id, author_id
        ) VALUES (
            v_p.purchase_date, 'DEPENSE', v_p.category, 'ESPECES', ROUND(v_p.amount, 2),
            v_p.label || ' (Caisse ' || COALESCE(v_reg_name, 'Espèces') || ')',
            v_receipt_api, 'PURCHASE', p_purchase_id, 'PURCHASE_EXPENSE', v_p.register_id, v_uid
        )
        ON CONFLICT (source_type, source_id, entry_key)
        WHERE source_type = 'PURCHASE' AND source_id IS NOT NULL AND entry_key IS NOT NULL
        DO NOTHING
        RETURNING id INTO v_acc_id;

        INSERT INTO public.bar_register_cash_movements (
            register_id, type, amount, counted_with_referent, note,
            created_by, validation_status, validated_by, validated_at, accounting_transaction_id
        ) VALUES (
            v_p.register_id, 'ADJUSTMENT', ROUND(v_p.amount, 2), false,
            'Achat validé : ' || v_p.label,
            v_uid, 'APPROVED', v_uid, v_now, v_acc_id
        );
    ELSE
        -- ASBL_CARD
        INSERT INTO public.accounting_transactions (
            date, type, category, payment_method, amount,
            description, receipt_url, source_type, source_id, entry_key, author_id
        ) VALUES (
            v_p.purchase_date, 'DEPENSE', v_p.category, 'BANQUE', ROUND(v_p.amount, 2),
            v_p.label, v_receipt_api, 'PURCHASE', p_purchase_id, 'PURCHASE_EXPENSE', v_uid
        )
        ON CONFLICT (source_type, source_id, entry_key)
        WHERE source_type = 'PURCHASE' AND source_id IS NOT NULL AND entry_key IS NOT NULL
        DO NOTHING
        RETURNING id INTO v_acc_id;
    END IF;

    UPDATE public.accounting_purchases
    SET status = 'APPROVED',
        validated_by = v_uid,
        validated_at = v_now,
        accounting_transaction_id = COALESCE(v_acc_id, accounting_transaction_id),
        updated_at = v_now
    WHERE id = p_purchase_id;

    RETURN jsonb_build_object(
        'purchase_id', p_purchase_id,
        'status', 'APPROVED',
        'accounting_transaction_id', v_acc_id
    );
END;
$$;

REVOKE ALL ON FUNCTION public.approve_purchase_atomic(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.approve_purchase_atomic(uuid) TO authenticated;

-- ------------------------------------------------------------------------------
-- 4. RPC : reimburse_purchase_atomic
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.reimburse_purchase_atomic(
    p_purchase_id uuid,
    p_method text,
    p_register_id uuid DEFAULT NULL,
    p_date date DEFAULT CURRENT_DATE
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_uid uuid := auth.uid();
    v_now timestamptz := now();
    v_p public.accounting_purchases%ROWTYPE;
    v_author_name text := 'Membre';
    v_reg_name text;
    v_acc_id uuid;
    v_receipt_api text;
    v_eff_date date := COALESCE(p_date, CURRENT_DATE);
BEGIN
    IF v_uid IS NULL OR NOT public.is_sbc_admin() THEN
        RAISE EXCEPTION 'Action réservée aux administrateurs.';
    END IF;

    IF p_method NOT IN ('BANQUE', 'ESPECES') THEN
        RAISE EXCEPTION 'Mode de remboursement invalide.';
    END IF;

    SELECT * INTO v_p
    FROM public.accounting_purchases
    WHERE id = p_purchase_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Demande introuvable.';
    END IF;

    IF v_p.status <> 'TO_REIMBURSE' THEN
        RAISE EXCEPTION 'Cette avance n''est pas au statut À rembourser.';
    END IF;

    SELECT COALESCE(NULLIF(btrim(COALESCE(first_name, '') || ' ' || COALESCE(last_name, '')), ''), email, 'Membre')
    INTO v_author_name
    FROM public.sbc_members
    WHERE id = v_p.submitted_by;

    v_receipt_api := '/api/accounting/receipts/' || v_p.receipt_storage_key;

    IF p_method = 'ESPECES' THEN
        IF p_register_id IS NULL THEN
            RAISE EXCEPTION 'Veuillez sélectionner la caisse espèces utilisée pour le remboursement.';
        END IF;

        SELECT name INTO v_reg_name
        FROM public.bar_registers
        WHERE id = p_register_id
        FOR UPDATE;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Caisse introuvable.';
        END IF;

        UPDATE public.bar_registers
        SET current_float = ROUND(GREATEST(0, COALESCE(current_float, 0) - v_p.amount), 2),
            updated_at = v_now
        WHERE id = p_register_id;
    END IF;

    INSERT INTO public.accounting_transactions (
        date, type, category, payment_method, amount,
        description, receipt_url, source_type, source_id, entry_key, register_id, author_id
    ) VALUES (
        v_eff_date, 'DEPENSE', v_p.category, p_method, ROUND(v_p.amount, 2),
        'Remboursement à ' || v_author_name || ' — ' || v_p.label
            || CASE WHEN p_method = 'ESPECES' AND v_reg_name IS NOT NULL THEN ' (Caisse ' || v_reg_name || ')' ELSE '' END,
        v_receipt_api, 'PURCHASE', p_purchase_id, 'PURCHASE_REIMBURSE',
        CASE WHEN p_method = 'ESPECES' THEN p_register_id ELSE NULL END,
        v_uid
    )
    ON CONFLICT (source_type, source_id, entry_key)
    WHERE source_type = 'PURCHASE' AND source_id IS NOT NULL AND entry_key IS NOT NULL
    DO NOTHING
    RETURNING id INTO v_acc_id;

    UPDATE public.accounting_purchases
    SET status = 'REIMBURSED',
        reimbursed_by = v_uid,
        reimbursed_at = v_now,
        reimbursement_method = p_method,
        reimbursement_register_id = CASE WHEN p_method = 'ESPECES' THEN p_register_id ELSE NULL END,
        accounting_transaction_id = COALESCE(v_acc_id, accounting_transaction_id),
        updated_at = v_now
    WHERE id = p_purchase_id;

    RETURN jsonb_build_object(
        'purchase_id', p_purchase_id,
        'status', 'REIMBURSED',
        'accounting_transaction_id', v_acc_id
    );
END;
$$;

REVOKE ALL ON FUNCTION public.reimburse_purchase_atomic(uuid, text, uuid, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reimburse_purchase_atomic(uuid, text, uuid, date) TO authenticated;

-- ------------------------------------------------------------------------------
-- 5. RPC : reject_purchase_atomic
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.reject_purchase_atomic(
    p_purchase_id uuid,
    p_reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_uid uuid := auth.uid();
    v_now timestamptz := now();
BEGIN
    IF v_uid IS NULL OR NOT public.is_sbc_admin() THEN
        RAISE EXCEPTION 'Action réservée aux administrateurs.';
    END IF;

    UPDATE public.accounting_purchases
    SET status = 'REJECTED',
        rejection_reason = NULLIF(btrim(COALESCE(p_reason, '')), ''),
        validated_by = v_uid,
        validated_at = v_now,
        updated_at = v_now
    WHERE id = p_purchase_id
      AND status IN ('PENDING_VALIDATION', 'TO_REIMBURSE');

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Demande introuvable ou non refusable.';
    END IF;

    RETURN jsonb_build_object('purchase_id', p_purchase_id, 'status', 'REJECTED');
END;
$$;

REVOKE ALL ON FUNCTION public.reject_purchase_atomic(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reject_purchase_atomic(uuid, text) TO authenticated;

-- ------------------------------------------------------------------------------
-- 6. Double écriture automatique pour SKIM_OUT (dépôt banque)
--    Sortie DEPENSE ESPECES + Contrepartie RECETTE BANQUE (DEPOT_BANQUE)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.register_cash_movement_atomic(
    p_register_id uuid,
    p_type text,
    p_amount numeric,
    p_counted_with_referent boolean DEFAULT false,
    p_witness_member_id uuid DEFAULT NULL,
    p_note text DEFAULT NULL,
    p_create_accounting boolean DEFAULT true,
    p_session_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_uid uuid := auth.uid();
    v_now timestamptz := now();
    v_reg RECORD;
    v_admin_reg RECORD;
    v_new_float numeric(10, 2);
    v_mvt_id uuid;
    v_acc_id uuid;
    v_witness_name text := '';
    v_desc text;
BEGIN
    IF v_uid IS NULL OR NOT public.is_sbc_admin() THEN
        RAISE EXCEPTION 'Action réservée aux administrateurs.';
    END IF;

    IF p_type NOT IN ('FLOAT_IN', 'SKIM_OUT', 'ADJUSTMENT', 'TRANSFER_TO_ADMIN') THEN
        RAISE EXCEPTION 'Type de mouvement invalide.';
    END IF;

    IF p_amount IS NULL OR p_amount <= 0 THEN
        RAISE EXCEPTION 'Montant invalide.';
    END IF;

    IF p_counted_with_referent AND p_witness_member_id IS NULL THEN
        RAISE EXCEPTION 'Veuillez sélectionner le témoin présent lors du comptage.';
    END IF;

    SELECT * INTO v_reg
    FROM public.bar_registers
    WHERE id = p_register_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Caisse introuvable.';
    END IF;

    IF p_counted_with_referent THEN
        SELECT COALESCE(NULLIF(btrim(COALESCE(first_name, '') || ' ' || COALESCE(last_name, '')), ''), email, 'Référent')
        INTO v_witness_name
        FROM public.sbc_members
        WHERE id = p_witness_member_id;
    END IF;

    IF p_type = 'FLOAT_IN' THEN
        v_new_float := ROUND(COALESCE(v_reg.current_float, 0) + p_amount, 2);
        UPDATE public.bar_registers SET current_float = v_new_float, updated_at = v_now WHERE id = p_register_id;

    ELSIF p_type = 'TRANSFER_TO_ADMIN' THEN
        IF v_reg.is_admin_register THEN
            RAISE EXCEPTION 'La caisse Administrateurs ne peut pas être transférée vers elle-même.';
        END IF;

        IF COALESCE(v_reg.current_float, 0) < p_amount THEN
            RAISE EXCEPTION 'Solde insuffisant dans % (disponible : % €).', v_reg.name, ROUND(COALESCE(v_reg.current_float, 0), 2);
        END IF;

        SELECT * INTO v_admin_reg
        FROM public.bar_registers
        WHERE is_admin_register = true
        ORDER BY code ASC
        LIMIT 1
        FOR UPDATE;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Caisse Administrateurs introuvable.';
        END IF;

        v_new_float := ROUND(COALESCE(v_reg.current_float, 0) - p_amount, 2);
        UPDATE public.bar_registers SET current_float = v_new_float, updated_at = v_now WHERE id = p_register_id;
        UPDATE public.bar_registers SET current_float = ROUND(COALESCE(current_float, 0) + p_amount, 2), updated_at = v_now WHERE id = v_admin_reg.id;

    ELSIF p_type = 'SKIM_OUT' THEN
        IF NOT v_reg.is_admin_register THEN
            RAISE EXCEPTION 'Le dépôt à la banque se fait uniquement depuis la Caisse Administrateurs. Transférez d''abord la caisse référent vers la Caisse Admin.';
        END IF;

        v_new_float := ROUND(GREATEST(0, COALESCE(v_reg.current_float, 0) - p_amount), 2);
        UPDATE public.bar_registers SET current_float = v_new_float, updated_at = v_now WHERE id = p_register_id;

    ELSE
        v_new_float := ROUND(p_amount, 2);
        UPDATE public.bar_registers SET current_float = v_new_float, updated_at = v_now WHERE id = p_register_id;
    END IF;

    INSERT INTO public.bar_register_cash_movements (
        register_id, session_id, type, amount, counted_with_referent,
        witness_member_id, note, created_by, validation_status, validated_by, validated_at
    ) VALUES (
        p_register_id,
        p_session_id,
        p_type,
        ROUND(p_amount, 2),
        p_counted_with_referent,
        CASE WHEN p_counted_with_referent THEN p_witness_member_id ELSE NULL END,
        NULLIF(btrim(COALESCE(p_note, '')), ''),
        v_uid,
        'APPROVED',
        v_uid,
        v_now
    ) RETURNING id INTO v_mvt_id;

    IF p_type = 'SKIM_OUT' AND p_create_accounting THEN
        v_desc := 'Dépôt banque depuis ' || v_reg.name
            || CASE WHEN p_counted_with_referent AND v_witness_name <> '' THEN ' — Compté à 2 avec ' || v_witness_name ELSE ' — Compté par admin seul' END;

        -- Sortie caisse espèces
        INSERT INTO public.accounting_transactions (
            date, type, category, payment_method, amount,
            description, source_type, source_id, entry_key, register_id, author_id
        ) VALUES (
            v_now::date, 'DEPENSE', 'DEPOT_BANQUE', 'ESPECES', ROUND(p_amount, 2),
            v_desc, 'REGISTER_CASH_MOVEMENT', v_mvt_id, 'SKIM_OUT', p_register_id, v_uid
        )
        ON CONFLICT (source_type, source_id, entry_key)
        WHERE source_type = 'REGISTER_CASH_MOVEMENT' AND source_id IS NOT NULL AND entry_key IS NOT NULL
        DO NOTHING
        RETURNING id INTO v_acc_id;

        -- Contrepartie entrée banque
        INSERT INTO public.accounting_transactions (
            date, type, category, payment_method, amount,
            description, source_type, source_id, entry_key, register_id, author_id
        ) VALUES (
            v_now::date, 'RECETTE', 'DEPOT_BANQUE', 'BANQUE', ROUND(p_amount, 2),
            v_desc, 'REGISTER_CASH_MOVEMENT', v_mvt_id, 'SKIM_OUT_BANK', p_register_id, v_uid
        )
        ON CONFLICT (source_type, source_id, entry_key)
        WHERE source_type = 'REGISTER_CASH_MOVEMENT' AND source_id IS NOT NULL AND entry_key IS NOT NULL
        DO NOTHING;

        IF v_acc_id IS NOT NULL THEN
            UPDATE public.bar_register_cash_movements
            SET accounting_transaction_id = v_acc_id
            WHERE id = v_mvt_id;
        END IF;
    END IF;

    RETURN jsonb_build_object(
        'movement_id', v_mvt_id,
        'register_id', p_register_id,
        'new_float', v_new_float,
        'validation_status', 'APPROVED',
        'accounting_transaction_id', v_acc_id
    );
END;
$$;

REVOKE ALL ON FUNCTION public.register_cash_movement_atomic(uuid, text, numeric, boolean, uuid, text, boolean, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.register_cash_movement_atomic(uuid, text, numeric, boolean, uuid, text, boolean, uuid) TO authenticated;

-- ------------------------------------------------------------------------------
-- 7. Crédit caisse physique optionnel lors de la validation d'une cotisation cash
-- ------------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.validate_pilot_payment_with_date_atomic(uuid, uuid, integer, text, text, numeric, text, date, boolean);

CREATE OR REPLACE FUNCTION public.validate_pilot_payment_with_date_atomic(
    p_member_id uuid,
    p_payment_id uuid DEFAULT NULL,
    p_year integer DEFAULT NULL,
    p_formula text DEFAULT 'with_fba',
    p_special_rate_id text DEFAULT NULL,
    p_amount numeric DEFAULT 0,
    p_payment_method text DEFAULT 'virement',
    p_received_date date DEFAULT CURRENT_DATE,
    p_includes_championship boolean DEFAULT false,
    p_register_id uuid DEFAULT NULL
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
    v_acc_id uuid;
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
            description, source_type, source_id, entry_key, register_id, author_id
        )
        VALUES (
            v_received_date, 'RECETTE', 'COTISATION', v_accounting_method, v_final_amount,
            v_desc, 'MEMBERSHIP', v_payment_id, 'BASE',
            CASE WHEN p_payment_method = 'cash' THEN p_register_id ELSE NULL END,
            v_uid
        )
        ON CONFLICT (source_type, source_id, entry_key)
        WHERE source_type = 'MEMBERSHIP' AND source_id IS NOT NULL AND entry_key IS NOT NULL
        DO NOTHING
        RETURNING id INTO v_acc_id;

        IF p_payment_method = 'cash' AND p_register_id IS NOT NULL AND v_acc_id IS NOT NULL THEN
            UPDATE public.bar_registers
            SET current_float = ROUND(COALESCE(current_float, 0) + v_final_amount, 2),
                updated_at = v_now
            WHERE id = p_register_id;

            INSERT INTO public.bar_register_cash_movements (
                register_id, type, amount, counted_with_referent, note,
                created_by, validation_status, validated_by, validated_at, accounting_transaction_id
            ) VALUES (
                p_register_id, 'FLOAT_IN', v_final_amount, false,
                v_desc, v_uid, 'APPROVED', v_uid, v_now, v_acc_id
            );
        END IF;
    END IF;

    RETURN jsonb_build_object(
        'payment_id', v_payment_id,
        'member_id', p_member_id,
        'year', v_year,
        'received_date', v_received_date,
        'amount', v_final_amount,
        'member_activated', v_member_activated,
        'description', v_desc,
        'register_id', CASE WHEN p_payment_method = 'cash' THEN p_register_id ELSE NULL END
    );
END;
$$;

REVOKE ALL ON FUNCTION public.validate_pilot_payment_with_date_atomic(uuid, uuid, integer, text, text, numeric, text, date, boolean, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.validate_pilot_payment_with_date_atomic(uuid, uuid, integer, text, text, numeric, text, date, boolean, uuid) TO authenticated;
