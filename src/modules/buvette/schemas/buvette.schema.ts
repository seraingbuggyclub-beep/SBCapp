import { z } from 'zod';
import { getMinRechargeAmount, roundEur } from '../utils/recharge-options';

export const ALLOWED_BAR_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export const MAX_BAR_IMAGE_SIZE_BYTES = 2 * 1024 * 1024; // 2 Mo

export const barImageFileSchema = z.object({
  size: z
    .number()
    .positive('Fichier vide.')
    .max(MAX_BAR_IMAGE_SIZE_BYTES, 'Fichier trop volumineux (max 2 Mo).'),
  type: z.enum(ALLOWED_BAR_IMAGE_MIME_TYPES, {
    message: 'Format non supporté (JPG, PNG ou WebP uniquement).',
  }),
  name: z.string().min(1).optional(),
});

export const posOrderItemSchema = z.object({
  itemId: z.string().uuid('Identifiant article invalide.'),
  quantity: z
    .number()
    .int('La quantité doit être un entier.')
    .positive('La quantité doit être supérieure à 0.')
    .max(100, 'Quantité maximale par article : 100.'),
});

export const createPosOrderSchema = z.object({
  sessionId: z.string().uuid('Session invalide.').nullable().optional(),
  buyerId: z.string().uuid('Membre invalide.').nullable().optional(),
  items: z.array(posOrderItemSchema).min(1, 'Le panier est vide.'),
  paymentMethod: z.enum(['CASH', 'PAYCONIQ', 'WALLET', 'TAB']),
  cashGiven: z.number().nonnegative('Montant reçu invalide.').optional(),
});

export const memberBalanceAmountSchema = z.object({
  memberId: z.string().uuid('Identifiant membre invalide.'),
  amount: z
    .number({ message: 'Montant invalide.' })
    .finite('Montant invalide.')
    .positive('Le montant doit être strictement supérieur à 0 €.'),
  method: z.string().trim().min(1).max(60),
  note: z.string().trim().max(300, 'Note limitée à 300 caractères.').optional(),
});

export function createBarRechargeAmountSchema(
  netBalance: number,
  isVisitorOrDaily: boolean
) {
  const minAmount = getMinRechargeAmount(netBalance, isVisitorOrDaily);
  const debt = netBalance < 0 ? roundEur(Math.abs(netBalance)) : 0;
  const allowExactSmallDebt = debt > 0 && isVisitorOrDaily && debt < 10;

  return z
    .number({ message: 'Montant invalide.' })
    .finite('Montant invalide.')
    .positive('Le montant doit être strictement supérieur à 0 €.')
    .superRefine((val, ctx) => {
      const rounded = roundEur(val);
      if (allowExactSmallDebt) {
        if (rounded !== debt && rounded < 10) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `Indiquez le montant exact de l'ardoise (${debt.toFixed(2)} €) ou au moins 10.00 €.`,
          });
        }
        return;
      }
      if (rounded < minAmount) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Le montant minimum est de ${minAmount.toFixed(2)} €.`,
        });
      }
    });
}

export function validateBarRechargeAmount(
  amount: number,
  netBalance: number,
  isVisitorOrDaily: boolean
): { valid: true; amount: number } | { valid: false; error: string } {
  const parsed = createBarRechargeAmountSchema(
    netBalance,
    isVisitorOrDaily
  ).safeParse(amount);
  if (!parsed.success) {
    return {
      valid: false,
      error: parsed.error.issues[0]?.message || 'Montant invalide.',
    };
  }
  return { valid: true, amount: roundEur(parsed.data) };
}

export const closeBarSessionSchema = z.object({
  sessionId: z.string().uuid('Identifiant session invalide.'),
  closingCashCounted: z
    .number({ message: 'Montant compté invalide.' })
    .finite('Montant compté invalide.')
    .min(0, 'Le montant compté ne peut pas être négatif.'),
  notes: z.string().max(1000).optional(),
  breakdown: z.record(z.string(), z.number().int().min(0)).optional(),
});

export type BarAccountMovementMethod =
  | 'ESPECES'
  | 'BANQUE'
  | 'PAYCONIQ'
  | 'AJUSTEMENT'
  | 'REPRISE_SOLDE';

export function normalizeBarPaymentMethod(method: string): BarAccountMovementMethod {
  const lower = method.toLowerCase();
  if (lower.includes('reprise')) {
    return 'REPRISE_SOLDE';
  }
  if (lower.includes('ajust')) {
    return 'AJUSTEMENT';
  }
  if (lower.includes('espèce') || lower.includes('espece') || lower.includes('cash')) {
    return 'ESPECES';
  }
  if (lower.includes('payconiq') || lower.includes('qr')) {
    return 'PAYCONIQ';
  }
  return 'BANQUE';
}

export function hasValidImageMagicBytes(
  bytes: Uint8Array,
  mime: (typeof ALLOWED_BAR_IMAGE_MIME_TYPES)[number]
): boolean {
  if (mime === 'image/jpeg') {
    return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (mime === 'image/png') {
    return (
      bytes.length >= 8 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    );
  }
  if (mime === 'image/webp') {
    return (
      bytes.length >= 12 &&
      bytes[0] === 0x52 && // R
      bytes[1] === 0x49 && // I
      bytes[2] === 0x46 && // F
      bytes[3] === 0x46 && // F
      bytes[8] === 0x57 && // W
      bytes[9] === 0x45 && // E
      bytes[10] === 0x42 && // B
      bytes[11] === 0x50 // P
    );
  }
  return false;
}
