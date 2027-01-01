import { z } from 'zod';

export const PURCHASE_PAYMENT_MODES = [
  'ASBL_CARD',
  'CASH_REGISTER',
  'PERSONAL_ADVANCE',
] as const;

export type PurchasePaymentMode = (typeof PURCHASE_PAYMENT_MODES)[number];

export const PURCHASE_STATUSES = [
  'PENDING_VALIDATION',
  'APPROVED',
  'TO_REIMBURSE',
  'REIMBURSED',
  'REJECTED',
] as const;

export type PurchaseStatus = (typeof PURCHASE_STATUSES)[number];

export const PURCHASE_MODE_LABELS: Record<PurchasePaymentMode, string> = {
  ASBL_CARD: 'Compte / Carte ASBL',
  CASH_REGISTER: 'Caisse espèces',
  PERSONAL_ADVANCE: 'Avance perso — à rembourser',
};

export const PURCHASE_STATUS_LABELS: Record<PurchaseStatus, string> = {
  PENDING_VALIDATION: 'En attente de validation',
  APPROVED: 'Validé',
  TO_REIMBURSE: 'À rembourser',
  REIMBURSED: 'Remboursé',
  REJECTED: 'Refusé',
};

export const EXPENSE_CATEGORIES = [
  'ACHAT_BUVETTE',
  'ACHAT_MATERIEL',
  'TRAVAUX_PISTE',
  'CARBURANT_TONTE',
  'ENERGIE_ELECTRICITE',
  'ASSURANCE_FBA',
  'FRAIS_DIVERS',
  'REMBOURSEMENT',
] as const;

export const createPurchaseSchema = z
  .object({
    purchaseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date invalide (AAAA-MM-JJ).'),
    label: z.string().trim().min(3, 'Libellé trop court (min. 3 caractères).').max(200),
    category: z.enum(EXPENSE_CATEGORIES),
    amount: z.number().finite().positive('Le montant doit être supérieur à 0.').max(100000),
    paymentMode: z.enum(PURCHASE_PAYMENT_MODES),
    registerId: z.string().uuid().nullable().optional(),
    receiptStorageKey: z.string().trim().min(5, 'Pièce justificative obligatoire.'),
    receiptFilename: z.string().trim().min(1).max(160),
    receiptMimeType: z.string().trim().min(3).max(80),
    committeeApprovedAck: z.boolean(),
    invoiceRequestedAck: z.boolean(),
  })
  .refine(
    (data) => data.paymentMode !== 'CASH_REGISTER' || Boolean(data.registerId),
    {
      message: 'Veuillez sélectionner la caisse espèces utilisée.',
      path: ['registerId'],
    }
  );

export type CreatePurchaseInput = z.infer<typeof createPurchaseSchema>;

export const reimbursePurchaseSchema = z
  .object({
    purchaseId: z.string().uuid(),
    method: z.enum(['BANQUE', 'ESPECES']),
    registerId: z.string().uuid().nullable().optional(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date invalide.'),
  })
  .refine((d) => d.method !== 'ESPECES' || Boolean(d.registerId), {
    message: 'Veuillez choisir la caisse espèces pour le remboursement.',
    path: ['registerId'],
  });

export interface PurchaseItem {
  id: string;
  purchase_date: string;
  label: string;
  category: string;
  amount: number;
  payment_mode: PurchasePaymentMode;
  register_id: string | null;
  receipt_storage_key: string;
  receipt_filename: string;
  receipt_mime_type: string;
  status: PurchaseStatus;
  committee_approved_ack: boolean;
  invoice_requested_ack: boolean;
  submitted_by: string | null;
  validated_by: string | null;
  validated_at: string | null;
  reimbursed_at: string | null;
  reimbursement_method: 'BANQUE' | 'ESPECES' | null;
  rejection_reason: string | null;
  created_at: string;
  submitter?: { first_name: string | null; last_name: string | null; email: string | null } | null;
  register?: { name: string | null } | null;
}
