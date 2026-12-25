import { z } from 'zod';
import { isMinorAge } from '../utils/age';

export const searchPrimaryMemberSchema = z.object({
  query: z
    .string()
    .trim()
    .min(3, 'Saisissez au moins 3 caractères pour rechercher un compte principal.')
    .max(80, 'Recherche trop longue.'),
});

export const createFamilyMemberSchema = z
  .object({
    first_name: z.string().trim().min(2, 'Le prénom doit contenir au moins 2 caractères.').max(80),
    last_name: z.string().trim().min(2, 'Le nom doit contenir au moins 2 caractères.').max(80),
    email: z.string().trim().email('Adresse email invalide.'),
    password: z.string().min(8, 'Le mot de passe doit contenir au moins 8 caractères.').max(128),
    birth_date: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date de naissance invalide.'),
    phone: z.string().trim().max(40).optional().default(''),
    transponder_number: z.string().trim().max(40).optional().default(''),
    roi_accepted: z.boolean().refine((v) => v === true, {
      message: 'Veuillez accepter le Règlement d’Ordre Intérieur (ROI).',
    }),
    insurance_ack: z.boolean().refine((v) => v === true, {
      message: 'Veuillez accepter l’engagement d’assurance FBA.',
    }),
    guardian_name: z.string().trim().max(120).optional().default(''),
    guardian_email: z.string().trim().max(160).optional().default(''),
    guardian_consent: z.boolean().optional().default(false),
  })
  .superRefine((data, ctx) => {
    if (isMinorAge(data.birth_date)) {
      if (!data.guardian_name || !data.guardian_email) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['guardian_name'],
          message: 'Les coordonnées du représentant légal sont requises pour un mineur.',
        });
      }
      if (!data.guardian_consent) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['guardian_consent'],
          message: 'L’autorisation parentale est obligatoire pour un mineur.',
        });
      }
    }
  });

export type CreateFamilyMemberInput = z.infer<typeof createFamilyMemberSchema>;
