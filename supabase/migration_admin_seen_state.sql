-- =========================================================================
-- MÉMORISATION DU DERNIER PASSAGE ADMIN SUR LES NOUVEAUX INSCRITS
-- =========================================================================
-- Table dédiée (ne modifie pas sbc_members ni son trigger de sécurité).
-- Chaque admin ou référent habilité (can_view_members_registry) dispose
-- de son propre horodatage synchronisé entre PC et mobile.

CREATE TABLE IF NOT EXISTS public.sbc_admin_seen_state (
    user_id UUID PRIMARY KEY REFERENCES public.sbc_members(id) ON DELETE CASCADE,
    last_seen_members_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.sbc_admin_seen_state ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Lecture seen_state personnel admin ou referent" ON public.sbc_admin_seen_state;
CREATE POLICY "Lecture seen_state personnel admin ou referent" ON public.sbc_admin_seen_state
    FOR SELECT USING (
        auth.uid() = user_id
        AND EXISTS (
            SELECT 1 FROM public.sbc_members m
            WHERE m.id = auth.uid()
            AND (
                m.role = 'admin'
                OR (
                    m.role = 'referent'
                    AND COALESCE((m.referent_permissions->>'can_view_members_registry')::boolean, false) = true
                )
            )
        )
    );

DROP POLICY IF EXISTS "Ecriture seen_state personnel admin ou referent" ON public.sbc_admin_seen_state;
CREATE POLICY "Ecriture seen_state personnel admin ou referent" ON public.sbc_admin_seen_state
    FOR INSERT WITH CHECK (
        auth.uid() = user_id
        AND EXISTS (
            SELECT 1 FROM public.sbc_members m
            WHERE m.id = auth.uid()
            AND (
                m.role = 'admin'
                OR (
                    m.role = 'referent'
                    AND COALESCE((m.referent_permissions->>'can_view_members_registry')::boolean, false) = true
                )
            )
        )
    );

DROP POLICY IF EXISTS "Mise a jour seen_state personnel admin ou referent" ON public.sbc_admin_seen_state;
CREATE POLICY "Mise a jour seen_state personnel admin ou referent" ON public.sbc_admin_seen_state
    FOR UPDATE USING (
        auth.uid() = user_id
        AND EXISTS (
            SELECT 1 FROM public.sbc_members m
            WHERE m.id = auth.uid()
            AND (
                m.role = 'admin'
                OR (
                    m.role = 'referent'
                    AND COALESCE((m.referent_permissions->>'can_view_members_registry')::boolean, false) = true
                )
            )
        )
    )
    WITH CHECK (auth.uid() = user_id);

-- Initialisation à now() pour éviter de faire remonter tout l'historique existant
INSERT INTO public.sbc_admin_seen_state (user_id, last_seen_members_at, updated_at)
SELECT id, now(), now()
FROM public.sbc_members
WHERE role IN ('admin', 'referent')
ON CONFLICT (user_id) DO NOTHING;
