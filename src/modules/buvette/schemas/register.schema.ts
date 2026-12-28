import { z } from 'zod';

export const BAR_REGISTER_CODES = ['ADMIN', 'REF_1', 'REF_2', 'REF_3', 'REF_4'] as const;
export type BarRegisterCode = (typeof BAR_REGISTER_CODES)[number];

export const updateRegisterNameSchema = z.object({
  registerId: z.string().uuid('Identifiant caisse invalide.'),
  name: z
    .string()
    .trim()
    .min(2, 'Nom trop court (min. 2 caractères).')
    .max(60, 'Nom trop long (max. 60 caractères).'),
});

export const BAR_CASH_MOVEMENT_TYPES = [
  'FLOAT_IN',
  'TRANSFER_TO_ADMIN',
  'SKIM_OUT',
  'ADJUSTMENT',
] as const;
export type BarCashMovementType = (typeof BAR_CASH_MOVEMENT_TYPES)[number];

export const registerCashMovementSchema = z
  .object({
    registerId: z.string().uuid('Identifiant caisse invalide.'),
    type: z.enum(BAR_CASH_MOVEMENT_TYPES),
    amount: z
      .number({ message: 'Montant invalide.' })
      .finite('Montant invalide.')
      .positive('Le montant doit être strictement supérieur à 0 €.'),
    countedWithReferent: z.boolean().default(false),
    witnessMemberId: z.string().uuid('Témoin invalide.').nullable().optional(),
    note: z.string().trim().max(400, 'Note limitée à 400 caractères.').optional(),
    createAccounting: z.boolean().default(true),
    sessionId: z.string().uuid().nullable().optional(),
  })
  .refine(
    (data) => !data.countedWithReferent || Boolean(data.witnessMemberId),
    {
      message: 'Sélectionnez le référent témoin pour un comptage à deux.',
      path: ['witnessMemberId'],
    }
  );

export const stockAuditLineSchema = z.object({
  itemId: z.string().uuid('Article invalide.'),
  countedQty: z
    .number({ message: 'Quantité invalide.' })
    .int('La quantité doit être un entier.')
    .min(0, 'La quantité ne peut pas être négative.'),
});

export const submitStockAuditSchema = z.object({
  registerId: z.string().uuid('Caisse invalide.').nullable().optional(),
  notes: z.string().trim().max(500).optional(),
  lines: z.array(stockAuditLineSchema).min(1, 'Au moins un article requis.'),
});

export const assignRegisterSchema = z.string().uuid('Caisse invalide.').nullable().optional();

export interface BarRegisterItem {
  id: string;
  code: BarRegisterCode;
  name: string;
  is_admin_register: boolean;
  current_float: number;
  is_active: boolean;
  updated_at?: string;
}

export interface BarRegisterCashMovementItem {
  id: string;
  register_id: string;
  register_name?: string;
  type: BarCashMovementType;
  amount: number;
  counted_with_referent: boolean;
  witness_member_id: string | null;
  witness_name?: string | null;
  note: string | null;
  created_by_name?: string | null;
  validation_status?: 'PENDING' | 'APPROVED' | 'REJECTED';
  created_at: string;
}
