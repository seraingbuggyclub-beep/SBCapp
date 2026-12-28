'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { BarPaymentMethod, Json } from '@/types/models';
import { selfServiceOrderSchema } from '../schemas/self-service.schema';

/**
 * Commande Frigo Libre-service via RPC atomique SECURITY DEFINER.
 * Applique côté DB le contrôle d'éligibilité et la règle zéro découvert pour visitor / daily_member.
 */
export async function submitSelfServiceOrder(
  items: { productId?: string; itemId?: string; quantity: number }[]
): Promise<{
  success: boolean;
  orderId?: string;
  newBalance?: number;
  error: string | null;
}> {
  try {
    const normalizedItems = (items || []).map((i) => ({
      item_id: i.productId || i.itemId || '',
      quantity: Number(i.quantity || 0),
    }));

    const parsed = selfServiceOrderSchema.safeParse(normalizedItems);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message || 'Panier invalide.',
      };
    }

    const supabase = await createClient();
    const { data, error } = await supabase.rpc('submit_bar_self_service_order', {
      p_items: parsed.data as unknown as Json,
    });

    if (error) {
      return { success: false, error: error.message };
    }

    const result = (data || {}) as { order_id?: string; new_balance?: number };

    revalidatePath('/buvette/self-service');
    revalidatePath('/buvette');
    revalidatePath('/dashboard');
    revalidatePath('/admin/buvette');

    return {
      success: true,
      orderId: result.order_id,
      newBalance: result.new_balance !== undefined ? Number(result.new_balance) : undefined,
      error: null,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erreur libre-service';
    return { success: false, error: message };
  }
}

/**
 * Récupère les données à jour du membre connecté pour le libre-service
 */
export async function getMemberSelfServiceData(): Promise<{
  data: {
    id: string;
    first_name: string;
    last_name: string;
    wallet_balance: number;
    tab_balance: number;
    email: string;
    role?: string;
    payment_status?: string;
    buvette_status?: string;
  } | null;
  error: string | null;
}> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { data: null, error: 'Non authentifié' };

    const { data: member, error } = await supabase
      .from('sbc_members')
      .select('id, first_name, last_name, email, wallet_balance, tab_balance, role, payment_status, buvette_status')
      .eq('id', user.id)
      .single();

    if (error || !member) return { data: null, error: error?.message || 'Membre introuvable' };

    return {
      data: {
        id: member.id,
        first_name: member.first_name,
        last_name: member.last_name,
        email: member.email,
        wallet_balance: Number(member.wallet_balance || 0),
        tab_balance: Number(member.tab_balance || 0),
        role: member.role,
        payment_status: member.payment_status,
        buvette_status: member.buvette_status,
      },
      error: null,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erreur profil membre';
    return { data: null, error: message };
  }
}

/**
 * Commande Frigo Libre-service (Alias pour rétrocompatibilité)
 */
export async function createSelfServiceOrder(input: {
  buyerId: string;
  items: { itemId: string; quantity: number }[];
  paymentMethod: BarPaymentMethod;
}): Promise<{
  success: boolean;
  orderId?: string;
  newBalance?: number;
  error: string | null;
}> {
  return submitSelfServiceOrder(input.items);
}
