-- ==============================================================================
-- Migration Lot 4 : Modèles d'emails administratifs (SBC ASBL)
-- Date : 2026-12-26
-- Script idempotent (exécutable plusieurs fois sans erreur)
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.email_templates (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    template_key text NOT NULL UNIQUE,
    name text NOT NULL CHECK (char_length(btrim(name)) > 0),
    subject text NOT NULL CHECK (char_length(btrim(subject)) > 0),
    body text NOT NULL CHECK (char_length(btrim(body)) > 0),
    available_variables text[] NOT NULL DEFAULT '{}',
    is_active boolean NOT NULL DEFAULT true,
    updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.email_templates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Gestion des modeles emails par les admins" ON public.email_templates;
CREATE POLICY "Gestion des modeles emails par les admins"
ON public.email_templates
FOR ALL
TO authenticated
USING (public.is_sbc_admin())
WITH CHECK (public.is_sbc_admin());

INSERT INTO public.email_templates (template_key, name, subject, body, available_variables)
VALUES
(
    'payment_validated',
    'Validation de paiement cotisation',
    'SBC ASBL — Cotisation {saison} validée',
    E'Bonjour {prenom} {nom},\n\nNous vous confirmons la bonne réception de votre cotisation de {montant} EUR pour la saison {saison}.\nVotre accès membre est actif jusqu''au {date_fin}.\n\nÀ très bientôt sur la piste !\nLe Comité — Seraing Buggy Club ASBL',
    ARRAY['prenom', 'nom', 'saison', 'montant', 'date_fin']
),
(
    'pit_lane_brief',
    'Brief Pit-Lane',
    'SBC ASBL — Info Pit-Lane : {titre}',
    E'Bonjour {prenom},\n\nUne nouvelle information a été publiée sur le Pit-Lane :\n\n{contenu}\n\nSportivement,\nLe Comité — Seraing Buggy Club ASBL',
    ARRAY['prenom', 'nom', 'titre', 'contenu']
),
(
    'preregistration_open',
    'Ouverture des inscriptions N+1',
    'SBC ASBL — Ouverture des inscriptions saison {saison}',
    E'Bonjour {prenom},\n\nLes préinscriptions pour la saison {saison} sont désormais ouvertes !\nRendez-vous sur votre espace membre pour choisir votre formule et valider votre dossier.\n\nDate limite / fin de saison : {date_fin}\n\nLe Comité — Seraing Buggy Club ASBL',
    ARRAY['prenom', 'nom', 'saison', 'date_fin']
),
(
    'custom_message',
    'Message libre / groupé',
    'SBC ASBL — Information club',
    E'Bonjour {prenom},\n\n{contenu}\n\nSportivement,\nLe Comité — Seraing Buggy Club ASBL',
    ARRAY['prenom', 'nom', 'saison', 'contenu']
)
ON CONFLICT (template_key) DO NOTHING;
