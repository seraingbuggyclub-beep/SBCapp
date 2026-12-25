import { z } from 'zod';

export const membershipFormulaSchema = z.enum(['with_fba', 'without_fba', 'special']);

export const submitMembershipChoiceSchema = z
  .object({
    user_id: z.string().uuid('Identifiant utilisateur invalide.'),
    year: z.number().int().min(2020).max(2100),
    formula: membershipFormulaSchema,
    special_rate_id: z.string().nullable().optional(),
    primary_member_id: z.string().uuid('Compte principal invalide.').nullable().optional(),
    license_number: z.string().trim().max(64).nullable().optional(),
    includes_belgian_championship: z.boolean(),
    fba_waiver_accepted: z.boolean().optional().default(false),
  })
  .superRefine((data, ctx) => {
    if (data.formula === 'special' && data.special_rate_id === 'family') {
      if (!data.primary_member_id) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['primary_member_id'],
          message: 'Veuillez sélectionner le compte principal rattaché pour le Tarif Famille.',
        });
      } else if (data.primary_member_id === data.user_id) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['primary_member_id'],
          message: 'Un membre ne peut pas se rattacher à lui-même.',
        });
      }
    }
    if (data.formula === 'without_fba') {
      if (!data.license_number || data.license_number.trim().length < 3) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['license_number'],
          message: 'Le numéro de licence FBA valide est obligatoire pour la formule sans assurance club.',
        });
      }
      if (!data.fba_waiver_accepted) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['fba_waiver_accepted'],
          message: 'Vous devez accepter la décharge de responsabilité FBA pour choisir cette formule.',
        });
      }
    }
  });

export const rejectFbaSupplementSchema = z.object({
  paymentId: z.string().uuid('Identifiant de paiement invalide.'),
});

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const pricingPeriodSchema = z
  .object({
    id: z.string().min(1, 'Identifiant de période requis.'),
    label: z.string().max(80, 'Libellé trop long (80 car. max).').optional().default(''),
    start_date: z.string().regex(isoDateRegex, 'Date de début invalide (AAAA-MM-JJ).'),
    end_date: z.string().regex(isoDateRegex, 'Date de fin invalide (AAAA-MM-JJ).'),
    base_fee: z.number().min(0, 'Le tarif de base ne peut pas être négatif.'),
  })
  .superRefine((period, ctx) => {
    if (period.start_date > period.end_date) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['end_date'],
        message: `La date de fin doit être postérieure ou égale à la date de début (${period.start_date}).`,
      });
    }
  });

export const pricingPeriodsArraySchema = z
  .array(pricingPeriodSchema)
  .superRefine((periods, ctx) => {
    const sorted = [...periods].sort((a, b) => a.start_date.localeCompare(b.start_date));
    for (let i = 1; i < sorted.length; i++) {
      const prev = sorted[i - 1];
      const curr = sorted[i];
      if (prev.end_date >= curr.start_date) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Chevauchement détecté entre les périodes ${prev.start_date} -> ${prev.end_date} et ${curr.start_date} -> ${curr.end_date}.`,
        });
      }
    }
  });

export const updatePricingSchema = z.object({
  year: z.number().int().min(2020).max(2100),
  price_with_fba: z.number().min(0).optional(),
  price_without_fba: z.number().min(0).optional(),
  fba_insurance_fee: z.number().min(0, 'Le montant assurance FBA ne peut pas être négatif.').optional(),
  belgian_championship_fee: z.number().min(0).optional(),
  pricing_periods: pricingPeriodsArraySchema.optional(),
  discount_enabled: z.boolean().optional(),
  discount_amount: z.number().min(0).optional(),
  discount_label: z.string().max(120).optional(),
  discount_start_date: z.string().nullable().optional(),
  discount_end_date: z.string().nullable().optional(),
  discount_apply_to_fba_club: z.boolean().optional(),
  discount_apply_to_without_fba: z.boolean().optional(),
  preregistration_enabled: z.boolean().optional(),
  preregistration_start_date: z.string().nullable().optional(),
  annual_registrations_open: z.boolean().optional(),
});

export const membershipCalculationResultSchema = z.object({
  base: z.number().min(0),
  championship: z.number().min(0),
  discount: z.number().min(0),
  total: z.number().min(0),
});

export type SubmitMembershipChoiceParsed = z.infer<typeof submitMembershipChoiceSchema>;
