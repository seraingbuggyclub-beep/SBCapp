-- ==============================================================================
-- MIGRATION SÉCURITÉ LOT #3 : Suppression des emails admin codés en dur (RLS)
-- ==============================================================================
-- Aligne toutes les policies RLS concernées sur le rôle DB strict role = 'admin'
-- (aucun bypass par adresse email).
-- Script idempotent à exécuter dans Supabase SQL Editor.
-- ==============================================================================

-- 1. public.bar_order_items
ALTER TABLE public.bar_order_items ENABLE ROW LEVEL SECURITY;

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
              OR EXISTS (
                  SELECT 1
                  FROM public.sbc_members m
                  WHERE m.id = auth.uid()
                    AND (
                        m.role::text = 'admin'
                        OR (
                            m.role::text = 'referent'
                            AND (
                                COALESCE((m.referent_permissions->>'can_manage_bar')::boolean, false) = true
                                OR COALESCE((m.referent_permissions->>'can_pos_bar')::boolean, false) = true
                            )
                        )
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
              OR EXISTS (
                  SELECT 1
                  FROM public.sbc_members m
                  WHERE m.id = auth.uid()
                    AND (
                        m.role::text = 'admin'
                        OR (
                            m.role::text = 'referent'
                            AND (
                                COALESCE((m.referent_permissions->>'can_manage_bar')::boolean, false) = true
                                OR COALESCE((m.referent_permissions->>'can_pos_bar')::boolean, false) = true
                            )
                        )
                    )
              )
          )
    )
);

-- 2. public.bar_categories & public.bar_items & public.bar_sessions & public.bar_orders & public.bar_stock_movements
DROP POLICY IF EXISTS "Gestion catégories par les admins" ON public.bar_categories;
CREATE POLICY "Gestion catégories par les admins"
ON public.bar_categories FOR ALL
USING (
    EXISTS (
        SELECT 1 FROM public.sbc_members
        WHERE public.sbc_members.id = auth.uid()
          AND (
              public.sbc_members.role::text = 'admin'
              OR (
                  public.sbc_members.role::text = 'referent'
                  AND COALESCE((public.sbc_members.referent_permissions->>'can_manage_bar')::boolean, false) = true
              )
          )
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1 FROM public.sbc_members
        WHERE public.sbc_members.id = auth.uid()
          AND (
              public.sbc_members.role::text = 'admin'
              OR (
                  public.sbc_members.role::text = 'referent'
                  AND COALESCE((public.sbc_members.referent_permissions->>'can_manage_bar')::boolean, false) = true
              )
          )
    )
);

DROP POLICY IF EXISTS "Gestion articles par les admins" ON public.bar_items;
CREATE POLICY "Gestion articles par les admins"
ON public.bar_items FOR ALL
USING (
    EXISTS (
        SELECT 1 FROM public.sbc_members
        WHERE public.sbc_members.id = auth.uid()
          AND (
              public.sbc_members.role::text = 'admin'
              OR (
                  public.sbc_members.role::text = 'referent'
                  AND COALESCE((public.sbc_members.referent_permissions->>'can_manage_bar')::boolean, false) = true
              )
          )
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1 FROM public.sbc_members
        WHERE public.sbc_members.id = auth.uid()
          AND (
              public.sbc_members.role::text = 'admin'
              OR (
                  public.sbc_members.role::text = 'referent'
                  AND COALESCE((public.sbc_members.referent_permissions->>'can_manage_bar')::boolean, false) = true
              )
          )
    )
);

DROP POLICY IF EXISTS "Gestion sessions bar par les admins" ON public.bar_sessions;
CREATE POLICY "Gestion sessions bar par les admins"
ON public.bar_sessions FOR ALL
USING (
    EXISTS (
        SELECT 1 FROM public.sbc_members
        WHERE public.sbc_members.id = auth.uid()
          AND (
              public.sbc_members.role::text = 'admin'
              OR (
                  public.sbc_members.role::text = 'referent'
                  AND COALESCE((public.sbc_members.referent_permissions->>'can_manage_bar')::boolean, false) = true
              )
          )
    )
);

DROP POLICY IF EXISTS "Lecture commandes bar" ON public.bar_orders;
CREATE POLICY "Lecture commandes bar"
ON public.bar_orders FOR SELECT
USING (
    buyer_id = auth.uid()
    OR EXISTS (
        SELECT 1 FROM public.sbc_members
        WHERE public.sbc_members.id = auth.uid()
          AND public.sbc_members.role::text IN ('admin', 'referent')
    )
);

DROP POLICY IF EXISTS "Gestion mouvements stock bar" ON public.bar_stock_movements;
CREATE POLICY "Gestion mouvements stock bar"
ON public.bar_stock_movements FOR ALL
USING (
    EXISTS (
        SELECT 1 FROM public.sbc_members
        WHERE public.sbc_members.id = auth.uid()
          AND (
              public.sbc_members.role::text = 'admin'
              OR (
                  public.sbc_members.role::text = 'referent'
                  AND COALESCE((public.sbc_members.referent_permissions->>'can_manage_bar')::boolean, false) = true
              )
          )
    )
);

-- 3. public.blacklist
DROP POLICY IF EXISTS "blacklist_admin_all" ON public.blacklist;
CREATE POLICY "blacklist_admin_all" ON public.blacklist
    FOR ALL
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.sbc_members
            WHERE sbc_members.id = auth.uid()
              AND sbc_members.role::text = 'admin'
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.sbc_members
            WHERE sbc_members.id = auth.uid()
              AND sbc_members.role::text = 'admin'
        )
    );

-- 4. public.member_assigned_keys
DROP POLICY IF EXISTS "member_assigned_keys_admin_all" ON public.member_assigned_keys;
CREATE POLICY "member_assigned_keys_admin_all" ON public.member_assigned_keys
    FOR ALL
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.sbc_members
            WHERE sbc_members.id = auth.uid()
              AND sbc_members.role::text = 'admin'
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.sbc_members
            WHERE sbc_members.id = auth.uid()
              AND sbc_members.role::text = 'admin'
        )
    );

-- 5. Tables ASBL (Assemblées Générales)
DROP POLICY IF EXISTS "ag_admin_all" ON public.sbc_asbl_general_assemblies;
CREATE POLICY "ag_admin_all" ON public.sbc_asbl_general_assemblies
    FOR ALL
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.sbc_members
            WHERE sbc_members.id = auth.uid()
              AND sbc_members.role::text = 'admin'
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.sbc_members
            WHERE sbc_members.id = auth.uid()
              AND sbc_members.role::text = 'admin'
        )
    );

DROP POLICY IF EXISTS "ag_resolutions_admin_all" ON public.sbc_asbl_ag_resolutions;
CREATE POLICY "ag_resolutions_admin_all" ON public.sbc_asbl_ag_resolutions
    FOR ALL
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.sbc_members
            WHERE sbc_members.id = auth.uid()
              AND sbc_members.role::text = 'admin'
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.sbc_members
            WHERE sbc_members.id = auth.uid()
              AND sbc_members.role::text = 'admin'
        )
    );

DROP POLICY IF EXISTS "ag_signatures_admin_all" ON public.sbc_asbl_ag_signatures;
CREATE POLICY "ag_signatures_admin_all" ON public.sbc_asbl_ag_signatures
    FOR ALL
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.sbc_members
            WHERE sbc_members.id = auth.uid()
              AND sbc_members.role::text = 'admin'
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.sbc_members
            WHERE sbc_members.id = auth.uid()
              AND sbc_members.role::text = 'admin'
        )
    );
