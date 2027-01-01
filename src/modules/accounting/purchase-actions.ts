'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { assertAdmin, assertReferentOrAdmin } from '@/lib/auth/assert-role';
import { isValidReceiptStorageKey } from '@/lib/storage/receipts-storage';
import {
  CreatePurchaseInput,
  PurchaseItem,
  createPurchaseSchema,
  reimbursePurchaseSchema,
} from './purchase-schema';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type LooseDb = { from: (t: string) => any; rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: any; error: { message: string } | null }> };

export async function getPurchasesList(): Promise<{
  items: PurchaseItem[];
  isAdmin: boolean;
  error: string | null;
}> {
  try {
    const supabase = await createClient();
    const auth = await assertReferentOrAdmin(supabase, null);
    if (!auth.authorized || !auth.profile) {
      return { items: [], isAdmin: false, error: auth.error || 'Accès refusé.' };
    }

    const db = supabase as unknown as LooseDb;
    const isAdmin = auth.profile.role === 'admin';

    let query = db
      .from('accounting_purchases')
      .select(`
        *,
        submitter:submitted_by (first_name, last_name, email),
        register:register_id (name)
      `)
      .order('created_at', { ascending: false });

    if (!isAdmin) {
      query = query.eq('submitted_by', auth.profile.id);
    }

    const { data, error } = await query;
    if (error) throw error;

    const items: PurchaseItem[] = (data || []).map((row: Record<string, unknown>) => ({
      ...(row as unknown as PurchaseItem),
      amount: Number(row.amount || 0),
    }));

    return { items, isAdmin, error: null };
  } catch (err: unknown) {
    return {
      items: [],
      isAdmin: false,
      error: err instanceof Error ? err.message : 'Erreur chargement achats.',
    };
  }
}

export async function createPurchaseRequest(
  input: CreatePurchaseInput
): Promise<{ success: boolean; status?: string; error: string | null }> {
  const parsed = createPurchaseSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || 'Données invalides.' };
  }

  if (!isValidReceiptStorageKey(parsed.data.receiptStorageKey)) {
    return { success: false, error: 'Clé de justificatif invalide.' };
  }

  try {
    const supabase = await createClient();
    const auth = await assertReferentOrAdmin(supabase, null);
    if (!auth.authorized || !auth.profile) {
      return { success: false, error: auth.error || 'Accès réservé aux admins et référents.' };
    }

    const isAdmin = auth.profile.role === 'admin';
    if (!isAdmin && (!parsed.data.committeeApprovedAck || !parsed.data.invoiceRequestedAck)) {
      return {
        success: false,
        error: 'Veuillez confirmer la validation du comité et la facture au nom de l\'ASBL.',
      };
    }

    const db = supabase as unknown as LooseDb;
    const { data: inserted, error } = await db
      .from('accounting_purchases')
      .insert({
        purchase_date: parsed.data.purchaseDate,
        label: parsed.data.label,
        category: parsed.data.category,
        amount: parsed.data.amount,
        payment_mode: parsed.data.paymentMode,
        register_id: parsed.data.paymentMode === 'CASH_REGISTER' ? parsed.data.registerId : null,
        receipt_storage_key: parsed.data.receiptStorageKey,
        receipt_filename: parsed.data.receiptFilename,
        receipt_mime_type: parsed.data.receiptMimeType,
        status: 'PENDING_VALIDATION',
        committee_approved_ack: isAdmin ? true : parsed.data.committeeApprovedAck,
        invoice_requested_ack: isAdmin ? true : parsed.data.invoiceRequestedAck,
        submitted_by: auth.profile.id,
      })
      .select('id')
      .single();

    if (error || !inserted?.id) {
      return { success: false, error: error?.message || 'Erreur enregistrement achat.' };
    }

    let finalStatus = 'PENDING_VALIDATION';
    // Validation automatique directe si saisi par un administrateur
    if (isAdmin) {
      const { data: rpcData, error: rpcErr } = await db.rpc('approve_purchase_atomic', {
        p_purchase_id: inserted.id,
      });
      if (rpcErr) {
        return { success: false, error: rpcErr.message };
      }
      finalStatus = String(rpcData?.status || 'APPROVED');
    }

    revalidatePath('/admin/achats');
    revalidatePath('/admin/comptabilite');
    return { success: true, status: finalStatus, error: null };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Erreur création achat.',
    };
  }
}

export async function approvePurchase(
  purchaseId: string
): Promise<{ success: boolean; error: string | null }> {
  const idCheck = z.string().uuid().safeParse(purchaseId);
  if (!idCheck.success) return { success: false, error: 'Identifiant invalide.' };
  try {
    const supabase = await createClient();
    const auth = await assertAdmin(supabase);
    if (!auth.authorized) return { success: false, error: auth.error || 'Accès refusé.' };

    const db = supabase as unknown as LooseDb;
    const { error } = await db.rpc('approve_purchase_atomic', { p_purchase_id: idCheck.data });
    if (error) return { success: false, error: error.message };

    revalidatePath('/admin/achats');
    revalidatePath('/admin/comptabilite');
    return { success: true, error: null };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'Erreur validation.' };
  }
}

export async function reimbursePurchase(
  input: z.infer<typeof reimbursePurchaseSchema>
): Promise<{ success: boolean; error: string | null }> {
  const parsed = reimbursePurchaseSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || 'Paramètres invalides.' };
  }
  try {
    const supabase = await createClient();
    const auth = await assertAdmin(supabase);
    if (!auth.authorized) return { success: false, error: auth.error || 'Accès refusé.' };

    const db = supabase as unknown as LooseDb;
    const { error } = await db.rpc('reimburse_purchase_atomic', {
      p_purchase_id: parsed.data.purchaseId,
      p_method: parsed.data.method,
      p_register_id: parsed.data.method === 'ESPECES' ? parsed.data.registerId : null,
      p_date: parsed.data.date,
    });
    if (error) return { success: false, error: error.message };

    revalidatePath('/admin/achats');
    revalidatePath('/admin/comptabilite');
    return { success: true, error: null };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'Erreur remboursement.' };
  }
}

export async function rejectPurchase(
  purchaseId: string,
  reason?: string
): Promise<{ success: boolean; error: string | null }> {
  const idCheck = z.string().uuid().safeParse(purchaseId);
  if (!idCheck.success) return { success: false, error: 'Identifiant invalide.' };
  try {
    const supabase = await createClient();
    const auth = await assertAdmin(supabase);
    if (!auth.authorized) return { success: false, error: auth.error || 'Accès refusé.' };

    const db = supabase as unknown as LooseDb;
    const { error } = await db.rpc('reject_purchase_atomic', {
      p_purchase_id: idCheck.data,
      p_reason: reason?.trim() || null,
    });
    if (error) return { success: false, error: error.message };

    revalidatePath('/admin/achats');
    revalidatePath('/admin/comptabilite');
    return { success: true, error: null };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'Erreur refus.' };
  }
}
