import { z } from 'zod';

export const registerForEventSchema = z.object({
  event_id: z.string().uuid('Événement invalide.'),
  member_id: z.string().uuid('Membre invalide.'),
  selected_categories: z.array(
    z.object({
      name: z.string().min(1),
      fee: z.number().nonnegative(),
      type: z.string().optional(),
    })
  ).min(1, 'Veuillez sélectionner au moins une catégorie.'),
  selected_meals: z.array(
    z.object({
      name: z.string().min(1),
      quantity: z.number().int().min(0).max(10),
      unit_price: z.number().nonnegative(),
    })
  ).optional().default([]),
  transponder_id: z.string().trim().nullable().optional(),
  race_category: z.string().optional(),
});

export const updateEventRegistrationSchema = z.object({
  registrationId: z.string().uuid('Inscription invalide.'),
  selected_categories: z.array(
    z.object({
      name: z.string().min(1),
      fee: z.number().nonnegative().optional(),
      type: z.string().optional(),
    })
  ).min(1, 'Veuillez sélectionner au moins une catégorie.'),
  selected_meals: z.array(
    z.object({
      name: z.string().min(1),
      quantity: z.number().int().min(0).max(10),
      unit_price: z.number().nonnegative().optional(),
    })
  ).optional().default([]),
  transponder_id: z.string().trim().nullable().optional(),
  race_category: z.string().optional(),
});

export const validateEventRegistrationSchema = z.object({
  registrationId: z.string().uuid('Inscription invalide.'),
  paymentMethod: z.enum(['bank_transfer', 'cash', 'free', 'virement', 'autre']),
});

export const cancelEventRegistrationSchema = z.object({
  registrationId: z.string().uuid('Inscription invalide.'),
});
