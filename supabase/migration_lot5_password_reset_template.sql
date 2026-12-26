-- ==============================================================================
-- Migration Lot 5 : Modèle email de réinitialisation de mot de passe
-- Date : 2026-12-26
-- Script idempotent (exécutable plusieurs fois sans erreur)
-- ==============================================================================

INSERT INTO public.email_templates (template_key, name, subject, body, available_variables)
VALUES (
    'password_reset',
    'Réinitialisation de mot de passe',
    'SBC ASBL — Réinitialisation de votre mot de passe',
    E'Bonjour {prenom},\n\nVous avez demandé la réinitialisation de votre mot de passe sur la plateforme Seraing Buggy Club ASBL.\n\nCliquez sur le lien ci-dessous pour choisir un nouveau mot de passe :\n{lien_reset}\n\nSi vous n''êtes pas à l''origine de cette demande, vous pouvez ignorer cet email en toute sécurité.\n\nLe Comité — Seraing Buggy Club ASBL',
    ARRAY['prenom', 'lien_reset']
)
ON CONFLICT (template_key) DO NOTHING;
