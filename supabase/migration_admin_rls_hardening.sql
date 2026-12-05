-- ==============================================================================
-- Migration : Durcissement RLS Admin & Suppression des emails codés en dur
-- Date : 2026-12-05
-- Seraing Buggy Club (ASBL)
-- ==============================================================================

-- 1. Fonction helper SECURITY DEFINER pour éviter toute récursion infinie RLS sur sbc_members
CREATE OR REPLACE FUNCTION public.is_sbc_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.sbc_members
        WHERE id = auth.uid()
          AND role::text = 'admin'
    );
$$;

-- ==============================================================================
-- 2. VERROUILLAGE DE public.sbc_members
-- ==============================================================================
ALTER TABLE public.sbc_members ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Les membres peuvent lire leur propre profil" ON public.sbc_members;
CREATE POLICY "Les membres peuvent lire leur propre profil"
ON public.sbc_members
FOR SELECT
TO authenticated
USING (auth.uid() = id);

DROP POLICY IF EXISTS "Les admins peuvent lire tous les profils" ON public.sbc_members;
CREATE POLICY "Les admins peuvent lire tous les profils"
ON public.sbc_members
FOR SELECT
TO authenticated
USING (public.is_sbc_admin());

DROP POLICY IF EXISTS "Les membres peuvent inserer leur propre profil" ON public.sbc_members;
CREATE POLICY "Les membres peuvent inserer leur propre profil"
ON public.sbc_members
FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Les membres peuvent modifier leur propre profil" ON public.sbc_members;
CREATE POLICY "Les membres peuvent modifier leur propre profil"
ON public.sbc_members
FOR UPDATE
TO authenticated
USING (auth.uid() = id)
WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Les admins peuvent modifier tous les profils" ON public.sbc_members;
CREATE POLICY "Les admins peuvent modifier tous les profils"
ON public.sbc_members
FOR UPDATE
TO authenticated
USING (public.is_sbc_admin())
WITH CHECK (public.is_sbc_admin());

-- Trigger de protection des colonnes sensibles sur sbc_members
CREATE OR REPLACE FUNCTION public.sbc_protect_sensitive_member_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    -- Autoriser les opérations système (service_role / SQL editor où auth.uid() IS NULL) et les admins
    IF auth.uid() IS NULL OR public.is_sbc_admin() THEN
        RETURN NEW;
    END IF;

    IF TG_OP = 'INSERT' THEN
        IF NEW.role::text IN ('admin', 'referent') THEN
            RAISE EXCEPTION 'Accès refusé : impossible de s''attribuer un rôle privilégié à l''inscription.';
        END IF;
        RETURN NEW;
    END IF;

    IF TG_OP = 'UPDATE' THEN
        IF NEW.role IS DISTINCT FROM OLD.role
           OR NEW.permissions IS DISTINCT FROM OLD.permissions
           OR NEW.referent_permissions IS DISTINCT FROM OLD.referent_permissions
           OR NEW.payment_status IS DISTINCT FROM OLD.payment_status THEN
            RAISE EXCEPTION 'Accès refusé : modification des colonnes sensibles réservée aux administrateurs.';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sbc_protect_sensitive_member_columns ON public.sbc_members;
CREATE TRIGGER trg_sbc_protect_sensitive_member_columns
BEFORE INSERT OR UPDATE ON public.sbc_members
FOR EACH ROW
EXECUTE FUNCTION public.sbc_protect_sensitive_member_columns();

-- ==============================================================================
-- 3. ALIGNEMENT DE public.sbc_club_config (Code Cadenas & Géofence)
-- ==============================================================================
ALTER TABLE public.sbc_club_config ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Lecture publique de la configuration du club" ON public.sbc_club_config;
CREATE POLICY "Lecture publique de la configuration du club"
ON public.sbc_club_config
FOR SELECT
USING (true);

DROP POLICY IF EXISTS "Les admins peuvent modifier la configuration du club" ON public.sbc_club_config;
CREATE POLICY "Les admins peuvent modifier la configuration du club"
ON public.sbc_club_config
FOR ALL
TO authenticated
USING (public.is_sbc_admin())
WITH CHECK (public.is_sbc_admin());

-- ==============================================================================
-- 4. SUPPRESSION DES EMAILS CODÉS EN DUR SUR LES AUTRES TABLES
-- ==============================================================================

-- Événements & Inscriptions
DROP POLICY IF EXISTS "Les admins peuvent gerer les evenements" ON public.sbc_events;
CREATE POLICY "Les admins peuvent gerer les evenements"
ON public.sbc_events
FOR ALL
TO authenticated
USING (public.is_sbc_admin())
WITH CHECK (public.is_sbc_admin());

DROP POLICY IF EXISTS "Les membres peuvent lire leurs propres inscriptions" ON public.sbc_event_registrations;
CREATE POLICY "Les membres peuvent lire leurs propres inscriptions"
ON public.sbc_event_registrations
FOR SELECT
TO authenticated
USING (auth.uid() = member_id OR public.is_sbc_admin());

DROP POLICY IF EXISTS "Les pilotes peuvent modifier leur propre inscription" ON public.sbc_event_registrations;
CREATE POLICY "Les pilotes peuvent modifier leur propre inscription"
ON public.sbc_event_registrations
FOR UPDATE
TO authenticated
USING (auth.uid() = member_id OR public.is_sbc_admin())
WITH CHECK (auth.uid() = member_id OR public.is_sbc_admin());

-- Annonces Pit-Lane
DROP POLICY IF EXISTS "Les admins peuvent gerer les annonces" ON public.sbc_announcements;
CREATE POLICY "Les admins peuvent gerer les annonces"
ON public.sbc_announcements
FOR ALL
TO authenticated
USING (public.is_sbc_admin())
WITH CHECK (public.is_sbc_admin());

-- Vie ASBL & AG
DROP POLICY IF EXISTS "ag_admin_all" ON public.sbc_asbl_general_assemblies;
CREATE POLICY "ag_admin_all"
ON public.sbc_asbl_general_assemblies
FOR ALL
TO authenticated
USING (public.is_sbc_admin())
WITH CHECK (public.is_sbc_admin());

DROP POLICY IF EXISTS "ag_resolutions_admin_all" ON public.sbc_asbl_ag_resolutions;
CREATE POLICY "ag_resolutions_admin_all"
ON public.sbc_asbl_ag_resolutions
FOR ALL
TO authenticated
USING (public.is_sbc_admin())
WITH CHECK (public.is_sbc_admin());

DROP POLICY IF EXISTS "ag_signatures_admin_all" ON public.sbc_asbl_ag_signatures;
CREATE POLICY "ag_signatures_admin_all"
ON public.sbc_asbl_ag_signatures
FOR ALL
TO authenticated
USING (public.is_sbc_admin())
WITH CHECK (public.is_sbc_admin());

-- Liste Noire
DROP POLICY IF EXISTS "blacklist_admin_all" ON public.blacklist;
CREATE POLICY "blacklist_admin_all"
ON public.blacklist
FOR ALL
TO authenticated
USING (public.is_sbc_admin())
WITH CHECK (public.is_sbc_admin());

-- Clés & Contrats
DROP POLICY IF EXISTS "member_assigned_keys_admin_all" ON public.member_assigned_keys;
CREATE POLICY "member_assigned_keys_admin_all"
ON public.member_assigned_keys
FOR ALL
TO authenticated
USING (public.is_sbc_admin())
WITH CHECK (public.is_sbc_admin());

-- Pistes (Admins + Référents habilités)
DROP POLICY IF EXISTS "tracks_admin_and_referents_update" ON public.tracks;
CREATE POLICY "tracks_admin_and_referents_update"
ON public.tracks
FOR UPDATE
TO authenticated
USING (
    public.is_sbc_admin()
    OR EXISTS (
        SELECT 1 FROM public.sbc_members
        WHERE sbc_members.id = auth.uid()
          AND sbc_members.role::text = 'referent'
          AND (sbc_members.referent_permissions->>'can_open_close_tracks')::boolean = true
          AND (
              sbc_members.referent_permissions->'allowed_track_ids' ? tracks.id::text
              OR sbc_members.referent_permissions->'allowed_track_ids' ? tracks.slug
              OR sbc_members.referent_permissions->'allowed_track_ids' ? tracks.name
          )
    )
);

-- Buvette (Admins + Référents buvette/POS)
DROP POLICY IF EXISTS "Gestion catégories par les admins" ON public.bar_categories;
CREATE POLICY "Gestion catégories par les admins"
ON public.bar_categories
FOR ALL
TO authenticated
USING (
    public.is_sbc_admin()
    OR EXISTS (
        SELECT 1 FROM public.sbc_members m
        WHERE m.id = auth.uid()
          AND m.role::text = 'referent'
          AND COALESCE((m.referent_permissions->>'can_manage_bar')::boolean, false) = true
    )
)
WITH CHECK (
    public.is_sbc_admin()
    OR EXISTS (
        SELECT 1 FROM public.sbc_members m
        WHERE m.id = auth.uid()
          AND m.role::text = 'referent'
          AND COALESCE((m.referent_permissions->>'can_manage_bar')::boolean, false) = true
    )
);

DROP POLICY IF EXISTS "Gestion articles par les admins" ON public.bar_items;
CREATE POLICY "Gestion articles par les admins"
ON public.bar_items
FOR ALL
TO authenticated
USING (
    public.is_sbc_admin()
    OR EXISTS (
        SELECT 1 FROM public.sbc_members m
        WHERE m.id = auth.uid()
          AND m.role::text = 'referent'
          AND COALESCE((m.referent_permissions->>'can_manage_bar')::boolean, false) = true
    )
)
WITH CHECK (
    public.is_sbc_admin()
    OR EXISTS (
        SELECT 1 FROM public.sbc_members m
        WHERE m.id = auth.uid()
          AND m.role::text = 'referent'
          AND COALESCE((m.referent_permissions->>'can_manage_bar')::boolean, false) = true
    )
);

DROP POLICY IF EXISTS "Gestion sessions bar par les admins" ON public.bar_sessions;
CREATE POLICY "Gestion sessions bar par les admins"
ON public.bar_sessions
FOR ALL
TO authenticated
USING (
    public.is_sbc_admin()
    OR EXISTS (
        SELECT 1 FROM public.sbc_members m
        WHERE m.id = auth.uid()
          AND m.role::text = 'referent'
          AND COALESCE((m.referent_permissions->>'can_manage_bar')::boolean, false) = true
    )
);

DROP POLICY IF EXISTS "Lecture commandes bar" ON public.bar_orders;
CREATE POLICY "Lecture commandes bar"
ON public.bar_orders
FOR SELECT
TO authenticated
USING (
    buyer_id = auth.uid()
    OR public.is_sbc_admin()
    OR EXISTS (
        SELECT 1 FROM public.sbc_members m
        WHERE m.id = auth.uid()
          AND m.role::text = 'referent'
    )
);

DROP POLICY IF EXISTS "Gestion mouvements stock bar" ON public.bar_stock_movements;
CREATE POLICY "Gestion mouvements stock bar"
ON public.bar_stock_movements
FOR ALL
TO authenticated
USING (
    public.is_sbc_admin()
    OR EXISTS (
        SELECT 1 FROM public.sbc_members m
        WHERE m.id = auth.uid()
          AND m.role::text = 'referent'
          AND COALESCE((m.referent_permissions->>'can_manage_bar')::boolean, false) = true
    )
);

DROP POLICY IF EXISTS "Lecture lignes commandes bar" ON public.bar_order_items;
CREATE POLICY "Lecture lignes commandes bar"
ON public.bar_order_items
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.bar_orders o
        WHERE o.id = bar_order_items.order_id
          AND (
              o.buyer_id = auth.uid()
              OR o.seller_id = auth.uid()
              OR public.is_sbc_admin()
              OR EXISTS (
                  SELECT 1
                  FROM public.sbc_members m
                  WHERE m.id = auth.uid()
                    AND m.role::text = 'referent'
                    AND (
                        COALESCE((m.referent_permissions->>'can_manage_bar')::boolean, false) = true
                        OR COALESCE((m.referent_permissions->>'can_pos_bar')::boolean, false) = true
                    )
              )
          )
    )
);

DROP POLICY IF EXISTS "Insertion lignes commandes bar" ON public.bar_order_items;
CREATE POLICY "Insertion lignes commandes bar"
ON public.bar_order_items
FOR INSERT
TO authenticated
WITH CHECK (
    EXISTS (
        SELECT 1
        FROM public.bar_orders o
        WHERE o.id = bar_order_items.order_id
          AND (
              o.buyer_id = auth.uid()
              OR o.seller_id = auth.uid()
              OR public.is_sbc_admin()
              OR EXISTS (
                  SELECT 1
                  FROM public.sbc_members m
                  WHERE m.id = auth.uid()
                    AND m.role::text = 'referent'
                    AND (
                        COALESCE((m.referent_permissions->>'can_manage_bar')::boolean, false) = true
                        OR COALESCE((m.referent_permissions->>'can_pos_bar')::boolean, false) = true
                    )
              )
          )
    )
);
