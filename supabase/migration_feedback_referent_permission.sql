-- =========================================================================
-- PERMISSION RÉFÉRENT GRANULAIRE POUR IDÉES & SIGNALEMENTS (LECTURE SEULE)
-- =========================================================================
-- Restreint la lecture des signalements/bugs (non-IDEA) aux :
--   - idées publiques (type = 'IDEA') pour tout utilisateur connecté,
--   - tickets dont l'utilisateur est l'auteur,
--   - administrateurs (role = 'admin'),
--   - référents disposant explicitement de referent_permissions->>'can_view_feedback' = 'true'.
-- Les policies UPDATE et DELETE restent strictement réservées aux admins
-- (et à l'auteur pour DELETE).

DROP POLICY IF EXISTS "Lecture des feedbacks autorisés" ON public.sbc_feedbacks;
CREATE POLICY "Lecture des feedbacks autorisés" ON public.sbc_feedbacks
    FOR SELECT USING (
        (type = 'IDEA' AND auth.uid() IS NOT NULL)
        OR (author_id = auth.uid())
        OR EXISTS (
            SELECT 1 FROM public.sbc_members
            WHERE public.sbc_members.id = auth.uid()
            AND (
                public.sbc_members.role = 'admin'
                OR (
                    public.sbc_members.role = 'referent'
                    AND COALESCE((public.sbc_members.referent_permissions->>'can_view_feedback')::boolean, false) = true
                )
            )
        )
    );
