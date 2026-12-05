-- ==============================================================================
-- Migration : Durcissement RLS (bar_order_items & gdpr_processing_register)
-- Date : 2026-12-05
-- Seraing Buggy Club (ASBL)
-- ==============================================================================

-- 1. Verrouillage de public.bar_order_items
-- Remplace les policies permissives (USING (true) / WITH CHECK (true))
-- Autorise uniquement :
--   - le propriétaire de la commande (bar_orders.buyer_id = auth.uid())
--   - le vendeur POS de la commande (bar_orders.seller_id = auth.uid())
--   - les administrateurs et référents buvette/POS (can_manage_bar ou can_pos_bar)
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
                        OR m.email = 'stefga1@gmail.com'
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
                        OR m.email = 'stefga1@gmail.com'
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

-- 2. Restriction de public.gdpr_processing_register aux utilisateurs authentifiés
ALTER TABLE public.gdpr_processing_register ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Lecture registre traitements par tous ou admins" ON public.gdpr_processing_register;
DROP POLICY IF EXISTS "Lecture registre traitements par utilisateurs authentifies" ON public.gdpr_processing_register;
CREATE POLICY "Lecture registre traitements par utilisateurs authentifies"
ON public.gdpr_processing_register
FOR SELECT
TO authenticated
USING (true);
