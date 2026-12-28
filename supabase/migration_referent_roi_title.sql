-- ==============================================================================
-- MIGRATION : Champ "Titre de référence (ROI)" sur public.sbc_members
-- 1. Colonne nullable roi_reference_title (max 120 caractères)
-- 2. Protection anti-modification non-admin dans sbc_protect_sensitive_member_columns()
-- 3. Mise à jour de la RPC RGPD get_public_referents_list()
-- ==============================================================================

-- 1. Ajout de la colonne dédiée sur sbc_members
ALTER TABLE public.sbc_members
  ADD COLUMN IF NOT EXISTS roi_reference_title text NULL;

ALTER TABLE public.sbc_members
  DROP CONSTRAINT IF EXISTS sbc_members_roi_reference_title_len_check;

ALTER TABLE public.sbc_members
  ADD CONSTRAINT sbc_members_roi_reference_title_len_check
  CHECK (roi_reference_title IS NULL OR char_length(roi_reference_title) <= 120);

COMMENT ON COLUMN public.sbc_members.roi_reference_title IS
  'Intitulé de référence optionnel affiché dans le ROI (section 5.2, colonne Fonction).';

-- 2. Mise à jour du trigger de protection des colonnes sensibles (base la plus récente)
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
        NEW.roi_reference_title := NULL;
        RETURN NEW;
    END IF;

    IF TG_OP = 'UPDATE' THEN
        IF NEW.role IS DISTINCT FROM OLD.role
           OR NEW.permissions IS DISTINCT FROM OLD.permissions
           OR NEW.referent_permissions IS DISTINCT FROM OLD.referent_permissions
           OR NEW.roi_reference_title IS DISTINCT FROM OLD.roi_reference_title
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

-- 3. Mise à jour de la RPC RGPD pour le marqueur dynamique {{LISTE_REFERENTS}} du ROI
DROP FUNCTION IF EXISTS public.get_public_referents_list();

CREATE FUNCTION public.get_public_referents_list()
RETURNS TABLE (
  first_name text,
  last_name text,
  referent_permissions jsonb,
  roi_reference_title text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    COALESCE(m.first_name, ''),
    COALESCE(m.last_name, ''),
    COALESCE(m.referent_permissions, '{}'::jsonb),
    m.roi_reference_title
  FROM public.sbc_members m
  WHERE m.role::text = 'referent'
    AND (public.is_sbc_admin() OR public.is_authorized_document_reader())
    AND lower(COALESCE(m.email, '')) NOT LIKE 'alice@%'
    AND lower(COALESCE(m.email, '')) NOT LIKE '%@example.com'
    AND lower(COALESCE(m.email, '')) NOT LIKE '%test%'
    AND lower(btrim(COALESCE(m.first_name, '') || ' ' || COALESCE(m.last_name, ''))) NOT LIKE '%alice admin%'
    AND lower(btrim(COALESCE(m.first_name, '') || ' ' || COALESCE(m.last_name, ''))) NOT LIKE '%test%'
  ORDER BY m.last_name ASC, m.first_name ASC;
$$;

REVOKE ALL ON FUNCTION public.get_public_referents_list() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_referents_list() TO authenticated;
