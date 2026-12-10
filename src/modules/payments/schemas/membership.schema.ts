import { z } from 'zod';

export const membershipFormulaSchema = z.enum(['with_fba', 'without_fba', 'special']);

export const submitMembershipChoiceSchema = z
  .object({
    user_id: z.string().uuid('Identifiant utilisateur invalide.'),
    year: z.number().int().min(2020).max(2100),
    formula: membershipFormulaSchema,
    special_rate_id: z.string().nullable().optional(),
    license_number: z.string().trim().max(64).nullable().optional(),
    includes_belgian_championship: z.boolean(),
    fba_waiver_accepted: z.boolean().optional().default(false),
  })
  .superRefine((data, ctx) => {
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

export const updatePricingSchema = z.object({
  year: z.number().int().min(2020).max(2100),
  price_with_fba: z.number().min(0).optional(),
  price_without_fba: z.number().min(0).optional(),
  belgian_championship_fee: z.number().min(0).optional(),
  discount_enabled: z.boolean().optional(),
  discount_amount: z.number().min(0).optional(),
  discount_label: z.string().max(120).optional(),
  discount_start_date: z.string().nullable().optional(),
  discount_end_date: z.string().nullable().optional(),
  preregistration_start_date: z.string().nullable().optional(),
});

export type SubmitMembershipChoiceParsed = z.infer<typeof submitMembershipChoiceSchema>;
