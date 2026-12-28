-- ==============================================================================
-- Migration : Configuration éditable de l'Engagement Référent SBC
-- Table singleton public.referent_engagement_config (id = 'default')
-- Seraing Buggy Club (ASBL)
-- Script idempotent (à exécuter manuellement dans le SQL Editor Supabase)
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.referent_engagement_config (
  id text PRIMARY KEY DEFAULT 'default' CHECK (id = 'default'),
  title text NOT NULL,
  version text NOT NULL DEFAULT '2026-V1',
  intro text NOT NULL,
  section_1_title text NOT NULL,
  section_1_body text NOT NULL,
  section_2_title text NOT NULL,
  section_2_body text NOT NULL,
  keys_block_title text NOT NULL,
  keys_empty_label text NOT NULL,
  section_3_title text NOT NULL,
  section_3_body text NOT NULL,
  section_4_title text NOT NULL,
  section_4_body text NOT NULL,
  section_5_title text NOT NULL,
  section_5_body text NOT NULL,
  checkbox_label text NOT NULL,
  submit_label text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES public.sbc_members(id) ON DELETE SET NULL
);

ALTER TABLE public.referent_engagement_config ENABLE ROW LEVEL SECURITY;

-- Lecture autorisée aux utilisateurs authentifiés (texte non confidentiel, compatible simulation admin)
DROP POLICY IF EXISTS "referent_engagement_config_select_auth" ON public.referent_engagement_config;
CREATE POLICY "referent_engagement_config_select_auth"
  ON public.referent_engagement_config
  FOR SELECT
  TO authenticated
  USING (true);

-- Écriture strictement réservée aux administrateurs
DROP POLICY IF EXISTS "referent_engagement_config_insert_admin" ON public.referent_engagement_config;
CREATE POLICY "referent_engagement_config_insert_admin"
  ON public.referent_engagement_config
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_sbc_admin());

DROP POLICY IF EXISTS "referent_engagement_config_update_admin" ON public.referent_engagement_config;
CREATE POLICY "referent_engagement_config_update_admin"
  ON public.referent_engagement_config
  FOR UPDATE
  TO authenticated
  USING (public.is_sbc_admin())
  WITH CHECK (public.is_sbc_admin());

DROP POLICY IF EXISTS "referent_engagement_config_delete_admin" ON public.referent_engagement_config;
CREATE POLICY "referent_engagement_config_delete_admin"
  ON public.referent_engagement_config
  FOR DELETE
  TO authenticated
  USING (public.is_sbc_admin());

-- Initialisation avec le texte actuel 2026-V1 (ne réécrase pas une config déjà modifiée)
INSERT INTO public.referent_engagement_config (
  id,
  title,
  version,
  intro,
  section_1_title,
  section_1_body,
  section_2_title,
  section_2_body,
  keys_block_title,
  keys_empty_label,
  section_3_title,
  section_3_body,
  section_4_title,
  section_4_body,
  section_5_title,
  section_5_body,
  checkbox_label,
  submit_label
) VALUES (
  'default',
  'Engagement Référent SBC',
  '2026-V1',
  'Merci {prenom} {nom} de donner un coup de main comme référent au club. Avant d''activer ton accès, voici en résumé les quelques règles de bon sens à respecter :',
  '1. Accueil et pistes',
  'Ouvrir et fermer les pistes, accueillir les pilotes et rappeler gentiment de faire le check-in (indispensable pour l''assurance FBA).',
  '2. Clés et matériel',
  'Les clés, codes et accès restent strictement personnels (pas de double, pas de prêt à un autre membre). En cas de perte, on prévient vite le comité, et on les rend si on arrête le rôle ou sur simple demande du comité.',
  'Matériel & clés confiés en ta possession',
  'Aucun matériel confié pour le moment.',
  '3. Fermeture du site',
  'Quand tu es le dernier à partir : couper le courant (stands, compresseur, buvette), fermer les conteneurs et bien verrouiller le cadenas d''entrée.',
  '4. Esprit du club',
  'Montrer l''exemple avec le sourire, faire respecter le ROI et la charte de bonne conduite dans le fair-play.',
  '5. Validation',
  'En cochant la case ci-dessous, tu confirmes simplement avoir lu et accepté cet engagement moral (date et validation enregistrées dans ton compte SBCapp).',
  'J''ai lu et j''accepte cet engagement moral de référent du Seraing Buggy Club ASBL.',
  'Valider mon engagement'
)
ON CONFLICT (id) DO NOTHING;
