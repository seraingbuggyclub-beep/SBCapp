-- ==============================================================================
-- Migration : Circuit de trésorerie simplifié (Référents -> Caisse Admin -> Banque)
--             & suppression de l'auto-validation des mouvements faits par un admin
-- Seraing Buggy Club (ASBL) — Script idempotent
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Étendre bar_register_cash_movements.type avec 'TRANSFER_TO_ADMIN'
-- ------------------------------------------------------------------------------
DO $$
DECLARE
    v_constraint_name text;
BEGIN
    FOR v_constraint_name IN
        SELECT c.conname
        FROM pg_constraint c
        JOIN pg_class t ON t.oid = c.conrelid
        JOIN pg_namespace n ON n.oid = t.relnamespace
        WHERE n.nspname = 'public'
          AND t.relname = 'bar_register_cash_movements'
          AND c.contype = 'c'
          AND pg_get_constraintdef(c.oid) ILIKE '%type%'
    LOOP
        EXECUTE format('ALTER TABLE public.bar_register_cash_movements DROP CONSTRAINT IF EXISTS %I', v_constraint_name);
    END LOOP;

    ALTER TABLE public.bar_register_cash_movements
        ADD CONSTRAINT bar_register_cash_movements_type_check
        CHECK (type IN ('FLOAT_IN', 'TRANSFER_TO_ADMIN', 'SKIM_OUT', 'ADJUSTMENT'));
END $$;

-- ------------------------------------------------------------------------------
-- 2. Rattrapage : approuver les fonds de caisse / mouvements actuellement en PENDING
--    et appliquer leur montant sur bar_registers.current_float sans doublon.
-- ------------------------------------------------------------------------------
DO $$
DECLARE
    v_mvt record;
BEGIN
    FOR v_mvt IN
        SELECT id, register_id, type, amount
        FROM public.bar_register_cash_movements
        WHERE validation_status = 'PENDING'
        ORDER BY created_at ASC
        FOR UPDATE
    LOOP
        IF v_mvt.type = 'FLOAT_IN' THEN
            UPDATE public.bar_registers
            SET current_float = ROUND(COALESCE(current_float, 0) + v_mvt.amount, 2),
                updated_at = now()
            WHERE id = v_mvt.register_id;
        ELSIF v_mvt.type = 'ADJUSTMENT' THEN
            UPDATE public.bar_registers
            SET current_float = ROUND(v_mvt.amount, 2),
                updated_at = now()
            WHERE id = v_mvt.register_id;
        END IF;

        UPDATE public.bar_register_cash_movements
        SET validation_status = 'APPROVED',
            validated_at = COALESCE(validated_at, now())
        WHERE id = v_mvt.id;
    END LOOP;
END $$;

-- ------------------------------------------------------------------------------
-- 3. RPC register_cash_movement_atomic : validation immédiate APPROVED pour l'admin
--    - FLOAT_IN          : ajoute un fond de caisse (mouvement interne, pas d'écriture GL)
--    - TRANSFER_TO_ADMIN : REF_1..4 -> ADMIN (atomique, pas d'écriture GL)
--    - SKIM_OUT          : ADMIN -> Banque uniquement (écrit DEPOT_BANQUE dans le GL)
--    - ADJUSTMENT        : ajuste directement le solde d'une caisse (pas d'écriture GL)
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
    v_reg record;
    v_admin_reg record;
    v_new_float numeric(10, 2);
    v_mvt_id uuid;
    v_acc_id uuid := NULL;
    v_witness_name text := '';
    v_desc text;
BEGIN
    IF v_uid IS NULL OR NOT public.is_sbc_admin() THEN
        RAISE EXCEPTION 'Action réservée aux administrateurs.';
    END IF;

    IF p_type NOT IN ('FLOAT_IN', 'TRANSFER_TO_ADMIN', 'SKIM_OUT', 'ADJUSTMENT') THEN
        RAISE EXCEPTION 'Type de mouvement de caisse invalide.';
    END IF;

    IF p_amount IS NULL OR p_amount <= 0 THEN
        RAISE EXCEPTION 'Le montant doit être strictement positif.';
    END IF;

    IF p_counted_with_referent AND p_witness_member_id IS NULL THEN
        RAISE EXCEPTION 'Veuillez sélectionner le référent témoin pour un comptage à deux.';
    END IF;

    SELECT id, code, name, is_admin_register, current_float
    INTO v_reg
    FROM public.bar_registers
    WHERE id = p_register_id
    FOR UPDATE;

    IF NOT FOUND THEN RAISE EXCEPTION 'Caisse introuvable.'; END IF;

    IF p_witness_member_id IS NOT NULL THEN
        SELECT COALESCE(first_name || ' ' || last_name, '') INTO v_witness_name
        FROM public.sbc_members WHERE id = p_witness_member_id;
    END IF;

    IF p_type = 'FLOAT_IN' THEN
        -- Fond de caisse interne : aucune fausse recette/dépense en Grand Livre
        v_new_float := ROUND(COALESCE(v_reg.current_float, 0) + p_amount, 2);
        UPDATE public.bar_registers SET current_float = v_new_float, updated_at = v_now WHERE id = p_register_id;

    ELSIF p_type = 'TRANSFER_TO_ADMIN' THEN
        IF v_reg.is_admin_register THEN
            RAISE EXCEPTION 'La caisse Administrateurs ne peut pas se transférer vers elle-même.';
        END IF;

        IF COALESCE(v_reg.current_float, 0) < p_amount THEN
            RAISE EXCEPTION 'Solde insuffisant dans % (% € disponible).',
                v_reg.name, ROUND(COALESCE(v_reg.current_float, 0), 2);
        END IF;

        SELECT id, name, current_float INTO v_admin_reg
        FROM public.bar_registers
        WHERE is_admin_register = true
        ORDER BY code ASC LIMIT 1
        FOR UPDATE;

        IF NOT FOUND THEN RAISE EXCEPTION 'Caisse Administrateurs introuvable.'; END IF;

        v_new_float := ROUND(COALESCE(v_reg.current_float, 0) - p_amount, 2);
        UPDATE public.bar_registers SET current_float = v_new_float, updated_at = v_now WHERE id = p_register_id;
        UPDATE public.bar_registers
        SET current_float = ROUND(COALESCE(current_float, 0) + p_amount, 2), updated_at = v_now
        WHERE id = v_admin_reg.id;

    ELSIF p_type = 'SKIM_OUT' THEN
        IF NOT v_reg.is_admin_register THEN
            RAISE EXCEPTION 'Dépôt à la banque autorisé uniquement depuis la Caisse Administrateurs. Transférez d''abord vers la Caisse Admin.';
        END IF;

        v_new_float := ROUND(GREATEST(0, COALESCE(v_reg.current_float, 0) - p_amount), 2);
        UPDATE public.bar_registers SET current_float = v_new_float, updated_at = v_now WHERE id = p_register_id;

    ELSE
        -- ADJUSTMENT
        v_new_float := ROUND(p_amount, 2);
        UPDATE public.bar_registers SET current_float = v_new_float, updated_at = v_now WHERE id = p_register_id;
    END IF;

    -- Enregistrement directement APPROVED (pas d'auto-validation pour l'admin)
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

    -- Écriture comptable immédiate et idempotente uniquement pour les dépôts à la banque (SKIM_OUT)
    IF p_type = 'SKIM_OUT' AND p_create_accounting THEN
        v_desc := 'Dépôt banque depuis ' || v_reg.name
            || CASE WHEN p_counted_with_referent AND v_witness_name <> '' THEN ' — Compté à 2 avec ' || v_witness_name ELSE ' — Compté par admin seul' END;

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
