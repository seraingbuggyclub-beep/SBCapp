import { z } from 'zod';

export const selfServiceOrderItemSchema = z.object({
  item_id: z.string().uuid('Identifiant article invalide.'),
  quantity: z.number().int().min(1, 'Quantité minimale : 1').max(20, 'Quantité maximale par article : 20'),
});

export const selfServiceOrderSchema = z
  .array(selfServiceOrderItemSchema)
  .min(1, 'Sélectionnez au moins une boisson ou un snack.');

export type SelfServiceOrderItemInput = z.infer<typeof selfServiceOrderItemSchema>;
