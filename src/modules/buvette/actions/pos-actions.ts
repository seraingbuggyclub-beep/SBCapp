'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { BarPaymentMethod, Json } from '@/types/models';
import { assertReferentOrAdmin } from '@/lib/auth/assert-role';
import { createPosOrderSchema } from '../schemas/buvette.schema';

/**
 * Crée et encaisse une commande sur le POS tactile via la RPC transactionnelle create_bar_pos_order.
 * Garantit l'atomicité (solde + commande + lignes + stock dans une seule transaction DB),
 * agrège les quantités par article et applique la règle zéro découvert sur TAB.
 */
export async function createPosOrder(input: {
  sessionId?: string | null;
  registerId?: string | null;
  buyerId?: string | null;
  items: { itemId: string; quantity: number }[];
  paymentMethod: BarPaymentMethod;
  cashGiven?: number;
}): Promise<{
  success: boolean;
  orderId?: string;
  changeDue?: number;
  newBalance?: number;
  error: string | null;
}> {
  try {
    const supabase = await createClient();
    const authCheck = await assertReferentOrAdmin(supabase, null, 'can_pos_bar');
    if (!authCheck.authorized || !authCheck.user) {
      return { success: false, error: authCheck.error };
    }

    const parsed = createPosOrderSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message || 'Données de commande POS invalides.',
      };
    }

    const rpcItems = parsed.data.items.map((line) => ({
      item_id: line.itemId,
      quantity: line.quantity,
    }));

    const db = supabase as unknown as {
      from: (table: string) => any; // eslint-disable-line @typescript-eslint/no-explicit-any
    };

    let allowedRegisterId: string | null = null;
    if (authCheck.profile?.role === 'admin') {
      const { data: adminReg } = await db
        .from('bar_registers')
        .select('id')
        .eq('code', 'ADMIN')
        .maybeSingle();
      allowedRegisterId = adminReg?.id || null;
      if (!allowedRegisterId) {
        return { success: false, error: 'Caisse Administrateurs introuvable.' };
      }
      if (input.registerId && input.registerId !== allowedRegisterId) {
        return {
          success: false,
          error: 'Accès refusé : un administrateur ne peut encaisser que sur la Caisse Administrateurs.',
        };
      }
    } else {
      const { data: me } = await db
        .from('sbc_members')
        .select('assigned_register_id')
        .eq('id', authCheck.user.id)
        .maybeSingle();
      allowedRegisterId = me?.assigned_register_id || null;
      if (!allowedRegisterId) {
        return {
          success: false,
          error: 'Aucune caisse ne vous est attribuée. Contactez un administrateur.',
        };
      }
      if (input.registerId && input.registerId !== allowedRegisterId) {
        return {
          success: false,
          error: 'Accès refusé : vous ne pouvez encaisser que sur votre caisse attribuée.',
        };
      }
    }

    const { data, error } = await (supabase.rpc as unknown as (
      fn: string,
      args: Record<string, unknown>
    ) => Promise<{ data: unknown; error: { message: string } | null }>)('create_bar_pos_order', {
      p_items: rpcItems as unknown as Json,
      p_payment_method: parsed.data.paymentMethod,
      p_session_id: parsed.data.sessionId ?? null,
      p_buyer_id: parsed.data.buyerId ?? null,
      p_cash_given: parsed.data.cashGiven ?? null,
      p_register_id: allowedRegisterId,
    });

    if (error) {
      return { success: false, error: error.message };
    }

    const result = (data || {}) as {
      order_id?: string;
      change_due?: number;
      new_balance?: number;
    };

    revalidatePath('/admin/buvette');
    revalidatePath('/buvette');
    revalidatePath('/dashboard');

    return {
      success: true,
      orderId: result.order_id,
      changeDue: result.change_due !== undefined ? Number(result.change_due) : 0,
      newBalance: result.new_balance !== undefined ? Number(result.new_balance) : 0,
      error: null,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erreur encaissement';
    return { success: false, error: message };
  }
}
