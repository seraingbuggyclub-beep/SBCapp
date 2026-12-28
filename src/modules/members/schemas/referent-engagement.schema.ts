import { z } from 'zod';
import { CURRENT_REFERENT_CONTRACT_VERSION } from '@/types/models';

export const referentEngagementConfigSchema = z.object({
  title: z.string().trim().min(3, 'Titre requis (min. 3 caractères).').max(120),
  version: z.string().trim().min(2, 'Version requise.').max(40),
  intro: z.string().trim().min(10, 'Introduction trop courte.').max(1000),
  section_1_title: z.string().trim().min(2).max(120),
  section_1_body: z.string().trim().min(5).max(2000),
  section_2_title: z.string().trim().min(2).max(120),
  section_2_body: z.string().trim().min(5).max(2000),
  keys_block_title: z.string().trim().min(2).max(120),
  keys_empty_label: z.string().trim().min(2).max(200),
  section_3_title: z.string().trim().min(2).max(120),
  section_3_body: z.string().trim().min(5).max(2000),
  section_4_title: z.string().trim().min(2).max(120),
  section_4_body: z.string().trim().min(5).max(2000),
  section_5_title: z.string().trim().min(2).max(120),
  section_5_body: z.string().trim().min(5).max(2000),
  checkbox_label: z.string().trim().min(5).max(500),
  submit_label: z.string().trim().min(2).max(80),
});

export type ReferentEngagementConfig = z.infer<typeof referentEngagementConfigSchema> & {
  updated_at?: string | null;
};

export type ReferentEngagementConfigInput = z.infer<typeof referentEngagementConfigSchema>;

export const DEFAULT_REFERENT_ENGAGEMENT_CONFIG: ReferentEngagementConfig = {
  title: 'Engagement Référent SBC',
  version: CURRENT_REFERENT_CONTRACT_VERSION,
  intro:
    "Merci {prenom} {nom} de donner un coup de main comme référent au club. Avant d'activer ton accès, voici en résumé les quelques règles de bon sens à respecter :",
  section_1_title: '1. Accueil et pistes',
  section_1_body:
    "Ouvrir et fermer les pistes, accueillir les pilotes et rappeler gentiment de faire le check-in (indispensable pour l'assurance FBA).",
  section_2_title: '2. Clés et matériel',
  section_2_body:
    'Les clés, codes et accès restent strictement personnels (pas de double, pas de prêt à un autre membre). En cas de perte, on prévient vite le comité, et on les rend si on arrête le rôle ou sur simple demande du comité.',
  keys_block_title: 'Matériel & clés confiés en ta possession',
  keys_empty_label: 'Aucun matériel confié pour le moment.',
  section_3_title: '3. Fermeture du site',
  section_3_body:
    "Quand tu es le dernier à partir : couper le courant (stands, compresseur, buvette), fermer les conteneurs et bien verrouiller le cadenas d'entrée.",
  section_4_title: '4. Esprit du club',
  section_4_body:
    "Montrer l'exemple avec le sourire, faire respecter le ROI et la charte de bonne conduite dans le fair-play.",
  section_5_title: '5. Validation',
  section_5_body:
    'En cochant la case ci-dessous, tu confirmes simplement avoir lu et accepté cet engagement moral (date et validation enregistrées dans ton compte SBCapp).',
  checkbox_label:
    "J'ai lu et j'accepte cet engagement moral de référent du Seraing Buggy Club ASBL.",
  submit_label: 'Valider mon engagement',
  updated_at: null,
};

export function formatEngagementIntro(
  template: string,
  firstName?: string | null,
  lastName?: string | null
): string {
  return template
    .replaceAll('{prenom}', (firstName || '').trim())
    .replaceAll('{prénom}', (firstName || '').trim())
    .replaceAll('{nom}', (lastName || '').trim())
    .replace(/\s{2,}/g, ' ')
    .trim();
}
