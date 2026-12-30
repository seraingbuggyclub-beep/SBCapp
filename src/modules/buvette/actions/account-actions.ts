'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { MemberBalanceItem } from '@/types/models';
import { assertReferentOrAdmin } from '@/lib/auth/assert-role';
import { isSuperAdmin } from '@/modules/admin/permissions';
import {
  memberBalanceAmountSchema,
  normalizeBarPaymentMethod,
} from '../schemas/buvette.schema';
import { computeNetBarBalance } from '../utils/balance';

/**
 * Récupère la liste des comptes membres ayant une ardoise ou un portefeuille
 */
export async function getMembersBalancesList(): Promise<{
  data: MemberBalanceItem[];
  error: string | null;
}> {
  try {
    const supabase = await createClient();
    const authCheck = await assertReferentOrAdmin(supabase, null, 'can_pos_bar');
    if (!authCheck.authorized) {
      return { data: [], error: authCheck.error || 'Accès réservé au personnel buvette.' };
    }

    const { data, error } = await supabase
      .from('sbc_members')
      .select('id, first_name, last_name, email, phone, wallet_balance, tab_balance')
      .order('last_name', { ascending: true });

    if (error) throw error;

    const list: MemberBalanceItem[] = (data || []).map((m) => ({
      id: m.id,
      first_name: m.first_name,
      last_name: m.last_name,
      email: m.email,
      phone: m.phone,
      wallet_balance: Number(m.wallet_balance || 0),
      tab_balance: Number(m.tab_balance || 0),
    }));

    return { data: list, error: null };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erreur comptes';
    return { data: [], error: message };
  }
}

/**
 * Recharger le portefeuille d'un membre (Créditer un pack de 10 € min.)
 */
export async function topUpMemberWallet(
  memberId: string,
  amount: number,
  method: string = 'Virement',
  note?: string
): Promise<{ success: boolean; newBalance?: number; error: string | null }> {
  try {
    const supabase = await createClient();
    const authCheck = await assertReferentOrAdmin(supabase, null, 'can_manage_bar');
    if (!authCheck.authorized || !authCheck.profile) {
      return { success: false, error: authCheck.error };
    }

    const callerProfile = authCheck.profile;
    const isSuper = isSuperAdmin(callerProfile.email);
    const isAdmin = callerProfile.role === 'admin';

    const parsed = memberBalanceAmountSchema.safeParse({
      memberId,
      amount,
      method,
      note: note?.trim() ? note.trim() : undefined,
    });
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message || 'Montant de recharge invalide',
      };
    }

    const normalizedMethod = normalizeBarPaymentMethod(parsed.data.method);
    const isAdjustment =
      normalizedMethod === 'AJUSTEMENT' || normalizedMethod === 'REPRISE_SOLDE';

    // Règle stricte : ajustements / reprises de solde réservés aux Administrateurs
    if (isAdjustment && !isAdmin && !isSuper) {
      return {
        success: false,
        error: 'Les ajustements et reprises de solde sont réservés aux Administrateurs.',
      };
    }

    const { data: rpcData, error: rpcErr } = await (supabase.rpc as unknown as (
      fn: string,
      args: Record<string, unknown>
    ) => Promise<{
      data: { new_wallet_balance?: number; new_tab_balance?: number } | null;
      error: { message: string } | null;
    }>)('top_up_member_wallet_atomic', {
      p_member_id: parsed.data.memberId,
      p_amount: Number(parsed.data.amount.toFixed(2)),
      p_payment_method: normalizedMethod,
      p_note: parsed.data.note ?? null,
    });

    if (rpcErr) {
      return { success: false, error: rpcErr.message };
    }

    const newWalletBalance = Number(rpcData?.new_wallet_balance ?? 0);
    const newTabBalance = Number(rpcData?.new_tab_balance ?? 0);
    const newBalance = computeNetBarBalance(newWalletBalance, newTabBalance);

    revalidatePath('/admin/buvette');
    revalidatePath('/buvette');
    revalidatePath('/dashboard');
    return { success: true, newBalance, error: null };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erreur rechargement';
    return { success: false, error: message };
  }
}

/**
 * Régler / solder l'ardoise d'un membre
 */
export async function settleMemberTab(
  memberId: string,
  amount: number,
  method: string = 'Espèces'
): Promise<{ success: boolean; newTabBalance?: number; error: string | null }> {
  try {
    const supabase = await createClient();
    const authCheck = await assertReferentOrAdmin(supabase, null, 'can_manage_bar');
    if (!authCheck.authorized || !authCheck.profile) {
      return { success: false, error: authCheck.error };
    }

    const parsed = memberBalanceAmountSchema.safeParse({ memberId, amount, method });
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message || 'Montant de règlement invalide',
      };
    }

    const normalizedMethod = normalizeBarPaymentMethod(parsed.data.method);
    if (normalizedMethod === 'AJUSTEMENT' || normalizedMethod === 'REPRISE_SOLDE') {
      return {
        success: false,
        error: 'Mode de paiement non autorisé pour un règlement d’ardoise.',
      };
    }

    const { data: rpcData, error: rpcErr } = await (supabase.rpc as unknown as (
      fn: string,
      args: Record<string, unknown>
    ) => Promise<{
      data: { new_tab_balance?: number } | null;
      error: { message: string } | null;
    }>)('settle_member_tab_atomic', {
      p_member_id: parsed.data.memberId,
      p_amount: Number(parsed.data.amount.toFixed(2)),
      p_payment_method: normalizedMethod,
    });

    if (rpcErr) {
      return { success: false, error: rpcErr.message };
    }

    const newTabBalance = Number(rpcData?.new_tab_balance ?? 0);

    revalidatePath('/admin/buvette');
    return { success: true, newTabBalance, error: null };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erreur règlement ardoise';
    return { success: false, error: message };
  }
}

/**
 * Recherche rapide d'un membre pour le POS ou scan QR
 */
export async function getMemberBarDetails(memberId: string): Promise<{
  data: MemberBalanceItem | null;
  error: string | null;
}> {
  try {
    const supabase = await createClient();
    const authCheck = await assertReferentOrAdmin(supabase, null, 'can_pos_bar');
    if (!authCheck.authorized) {
      return { data: null, error: authCheck.error || 'Accès réservé au personnel buvette.' };
    }

    const { data, error } = await supabase
      .from('sbc_members')
      .select('id, first_name, last_name, email, phone, wallet_balance, tab_balance')
      .eq('id', memberId)
      .maybeSingle();

    if (error || !data) return { data: null, error: 'Membre non trouvé' };

    return {
      data: {
        id: data.id,
        first_name: data.first_name,
        last_name: data.last_name,
        email: data.email,
        phone: data.phone,
        wallet_balance: Number(data.wallet_balance || 0),
        tab_balance: Number(data.tab_balance || 0),
      },
      error: null,
    };
  } catch {
    return { data: null, error: 'Erreur recherche membre' };
  }
}
