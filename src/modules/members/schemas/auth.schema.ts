import { z } from 'zod';
import { isMinorAge } from '../utils/age';

export const signUpRoleSchema = z.enum(['member', 'daily_member', 'visitor']);
export type SignUpRole = z.infer<typeof signUpRoleSchema>;

const baseProfileFields = {
  id: z.string().uuid('Identifiant utilisateur invalide.'),
  email: z.string().trim().email('Adresse email invalide.'),
  first_name: z.string().trim().min(2, 'Le prénom doit contenir au moins 2 caractères.'),
  last_name: z.string().trim().min(2, 'Le nom doit contenir au moins 2 caractères.'),
  phone: z.string().trim().nullable().optional(),
  street_number: z.string().trim().nullable().optional(),
  zip_code: z.string().trim().nullable().optional(),
  city: z.string().trim().nullable().optional(),
  birth_date: z.string().trim().nullable().optional(),
  transponder_number: z.string().trim().nullable().optional(),
  license_number: z.string().trim().nullable().optional(),
  roi_accepted: z.boolean().optional().default(false),
  roi_accepted_at: z.string().nullable().optional(),
  insurance_ack: z.boolean().optional().default(false),
  insurance_ack_at: z.string().nullable().optional(),
  guardian_name: z.string().trim().nullable().optional(),
  guardian_email: z.string().trim().nullable().optional(),
  guardian_consent_at: z.string().nullable().optional(),
  consent_email_club_news: z.boolean().optional().default(false),
  consent_email_events: z.boolean().optional().default(false),
  consent_image_rights: z.boolean().optional().default(false),
};

export const createMemberProfileSchema = z
  .object({
    ...baseProfileFields,
    role: signUpRoleSchema.default('visitor'),
  })
  .superRefine((data, ctx) => {
    if (data.role === 'member' || data.role === 'daily_member') {
      if (!data.roi_accepted) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['roi_accepted'],
          message: "Vous devez accepter le Règlement d'Ordre Intérieur (ROI).",
        });
      }
      if (!data.insurance_ack) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['insurance_ack'],
          message: "L'acceptation de l'engagement d'assurance FBA est obligatoire pour les pilotes.",
        });
      }
      if (!data.phone) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['phone'],
          message: 'Le numéro de téléphone est obligatoire.',
        });
      }
    }

    if (data.role === 'member') {
      if (!data.street_number) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['street_number'], message: 'La rue et le numéro sont obligatoires.' });
      }
      if (!data.zip_code) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['zip_code'], message: 'Le code postal est obligatoire.' });
      }
      if (!data.city) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['city'], message: 'La ville est obligatoire.' });
      }
      if (!data.birth_date) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['birth_date'], message: 'La date de naissance est obligatoire.' });
      }
    }

    if (data.birth_date && isMinorAge(data.birth_date)) {
      if (!data.guardian_name || !data.guardian_email || !data.guardian_consent_at) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['guardian_name'],
          message: "L'autorisation et les coordonnées d'un représentant légal sont obligatoires pour un pilote mineur.",
        });
      }
    }
  });

export const upgradeToAnnualSchema = z
  .object({
    id: z.string().uuid('Identifiant utilisateur invalide.'),
    phone: z.string().trim().min(6, 'Le numéro de téléphone est obligatoire.'),
    street_number: z.string().trim().min(2, 'La rue et le numéro sont obligatoires.'),
    zip_code: z.string().trim().min(2, 'Le code postal est obligatoire.'),
    city: z.string().trim().min(2, 'La ville est obligatoire.'),
    birth_date: z.string().trim().min(4, 'La date de naissance est obligatoire.'),
    transponder_number: z.string().trim().nullable().optional(),
    roi_accepted: z.literal(true, { message: "Vous devez accepter le Règlement d'Ordre Intérieur (ROI)." }),
    insurance_ack: z.literal(true, { message: "L'acceptation de l'assurance FBA est obligatoire." }),
    guardian_name: z.string().trim().nullable().optional(),
    guardian_email: z.string().trim().nullable().optional(),
    guardian_consent: z.boolean().optional().default(false),
  })
  .superRefine((data, ctx) => {
    if (isMinorAge(data.birth_date)) {
      if (!data.guardian_name || !data.guardian_email || !data.guardian_consent) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['guardian_name'],
          message: "L'autorisation d'un représentant légal est obligatoire pour un pilote mineur.",
        });
      }
    }
  });

export type CreateMemberProfileSchemaInput = z.infer<typeof createMemberProfileSchema>;
export type UpgradeToAnnualInput = z.infer<typeof upgradeToAnnualSchema>;
