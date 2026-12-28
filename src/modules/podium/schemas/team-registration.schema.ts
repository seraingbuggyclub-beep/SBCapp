import { z } from 'zod';

export const teamPaymentModeSchema = z.enum(['global', 'individual']);
export type TeamPaymentMode = z.infer<typeof teamPaymentModeSchema>;

export const teamMemberInputSchema = z.object({
  member_id: z.string().uuid().nullable().optional(),
  display_name: z
    .string()
    .trim()
    .min(2, 'Nom du pilote requis (min. 2 caractères).')
    .max(100, 'Nom trop long (max. 100 caractères).'),
  license_number: z.string().trim().max(40).nullable().optional(),
});

export const createTeamRegistrationSchema = z.object({
  event_id: z.string().uuid('Événement invalide.'),
  category_name: z
    .string()
    .trim()
    .min(2, 'Catégorie requise.')
    .max(80, 'Catégorie trop longue.'),
  team_name: z
    .string()
    .trim()
    .min(2, 'Nom de l’équipe requis (min. 2 caractères).')
    .max(80, 'Nom de l’équipe trop long (max. 80 caractères).'),
  payment_mode: teamPaymentModeSchema,
  members: z
    .array(teamMemberInputSchema)
    .min(2, 'Une équipe Endurance doit compter au moins 2 pilotes.')
    .max(10, 'Maximum 10 pilotes par équipe.'),
});

export const markTeamPaymentSchema = z.object({
  target: z.enum(['team', 'member']),
  id: z.string().uuid('Identifiant invalide.'),
  status: z.enum(['pending', 'paid', 'cancelled']),
});

export type TeamMemberInput = z.infer<typeof teamMemberInputSchema>;
export type CreateTeamRegistrationInput = z.infer<typeof createTeamRegistrationSchema>;
export type MarkTeamPaymentInput = z.infer<typeof markTeamPaymentSchema>;

/** Nettoie une chaîne pour la communication SEPA EPC (banques belges, max 140 car.). */
export function sanitizeSepaText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9 .\-/]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Construit la communication structurée :
 * `Nom Prenom equipe NomEquipe` (tronquée proprement à 140 caractères).
 */
export function buildTeamSepaCommunication(personName: string, teamName: string): string {
  const cleanPerson = sanitizeSepaText(personName);
  const cleanTeam = sanitizeSepaText(teamName);
  const raw = `${cleanPerson} equipe ${cleanTeam}`.trim();
  return raw.slice(0, 140);
}
