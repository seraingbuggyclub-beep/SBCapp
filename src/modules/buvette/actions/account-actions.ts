'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { MemberBalanceItem } from '@/types/models';
import { assertReferentOrAdmin } from '@/lib/auth/assert-role';
import { isSuperAdmin } from '@/modules/admin/permissions';
import {
  BarAccountMovementMethod,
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
    const isBarReferent = callerProfile.role === 'referent';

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

    // Règle multi-caisses : un référent peut encaisser en espèces uniquement sur sa caisse assignée.
    const db = supabase as unknown as {
      from: (t: string) => any; // eslint-disable-line @typescript-eslint/no-explicit-any
    };
    let callerRegisterId: string | null = null;
    if (isBarReferent && !isAdmin && !isSuper) {
      const { data: me } = await db
        .from('sbc_members')
        .select('assigned_register_id')
        .eq('id', callerProfile.id)
        .maybeSingle();
      callerRegisterId = me?.assigned_register_id || null;
      if (normalizedMethod === 'ESPECES' && !callerRegisterId) {
        return {
          success: false,
          error: 'Aucune caisse ne vous est assignée pour encaisser en espèces.',
        };
      }
    } else if (isAdmin || isSuper) {
      const { data: adminReg } = await db
        .from('bar_registers')
        .select('id')
        .eq('code', 'ADMIN')
        .maybeSingle();
      callerRegisterId = adminReg?.id || null;
    }

    const { data: member, error: memErr } = await supabase
      .from('sbc_members')
      .select('wallet_balance, tab_balance')
      .eq('id', parsed.data.memberId)
      .single();

    if (memErr || !member) return { success: false, error: 'Membre introuvable' };

    const currentWallet = Number(member.wallet_balance || 0);
    const currentTab = Number(member.tab_balance || 0);
    const amountNum = Number(parsed.data.amount);

    // Un crédit apure d'abord l'ardoise existante, puis alimente le portefeuille
    const appliedToTab = Number(Math.min(currentTab, amountNum).toFixed(2));
    const newTabBalance = Number(Math.max(0, currentTab - appliedToTab).toFixed(2));
    const remainingCredit = Number((amountNum - appliedToTab).toFixed(2));
    const newWalletBalance = Number((currentWallet + remainingCredit).toFixed(2));

    const { error: updateErr } = await supabase
      .from('sbc_members')
      .update({
        wallet_balance: newWalletBalance,
        tab_balance: newTabBalance,
      })
      .eq('id', parsed.data.memberId);

    if (updateErr) throw updateErr;

    // Les ajustements / reprises ne sont jamais rattachés à une session de caisse Z
    const targetSessionId = isAdjustment || !callerRegisterId
      ? null
      : (
          await db
            .from('bar_sessions')
            .select('id')
            .eq('status', 'OPEN')
            .eq('register_id', callerRegisterId)
            .maybeSingle()
        ).data?.id ?? null;

    const movementRows: {
      session_id: string | null;
      register_id: string | null;
      member_id: string;
      type: 'TOP_UP' | 'TAB_SETTLEMENT';
      payment_method: BarAccountMovementMethod;
      amount: number;
      note: string | null;
      admin_id: string | null;
    }[] = [];

    if (appliedToTab > 0) {
      movementRows.push({
        session_id: targetSessionId,
        register_id: isAdjustment ? null : callerRegisterId,
        member_id: parsed.data.memberId,
        type: 'TAB_SETTLEMENT',
        payment_method: normalizedMethod,
        amount: appliedToTab,
        note: parsed.data.note ?? null,
        admin_id: authCheck.user?.id ?? null,
      });
    }
    if (remainingCredit > 0) {
      movementRows.push({
        session_id: targetSessionId,
        register_id: isAdjustment ? null : callerRegisterId,
        member_id: parsed.data.memberId,
        type: 'TOP_UP',
        payment_method: normalizedMethod,
        amount: remainingCredit,
        note: parsed.data.note ?? null,
        admin_id: authCheck.user?.id ?? null,
      });
    }
    if (movementRows.length > 0) {
      const { error: movErr } = await db
        .from('bar_account_movements')
        .insert(movementRows);
      if (movErr) {
        console.error('[topUpMemberWallet] Erreur journalisation mouvement:', movErr);
      }
    }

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

    const callerProfile = authCheck.profile;
    const isSuper = isSuperAdmin(callerProfile.email);
    const isAdmin = callerProfile.role === 'admin';
    const isBarReferent = callerProfile.role === 'referent';

    const parsed = memberBalanceAmountSchema.safeParse({ memberId, amount, method });
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message || 'Montant de règlement invalide',
      };
    }

    const normalizedMethod = normalizeBarPaymentMethod(parsed.data.method);

    const db = supabase as unknown as {
      from: (t: string) => any; // eslint-disable-line @typescript-eslint/no-explicit-any
    };
    let callerRegisterId: string | null = null;
    if (isBarReferent && !isAdmin && !isSuper) {
      const { data: me } = await db
        .from('sbc_members')
        .select('assigned_register_id')
        .eq('id', callerProfile.id)
        .maybeSingle();
      callerRegisterId = me?.assigned_register_id || null;
      if (normalizedMethod === 'ESPECES' && !callerRegisterId) {
        return {
          success: false,
          error: 'Aucune caisse ne vous est assignée pour encaisser en espèces.',
        };
      }
    } else if (isAdmin || isSuper) {
      const { data: adminReg } = await db
        .from('bar_registers')
        .select('id')
        .eq('code', 'ADMIN')
        .maybeSingle();
      callerRegisterId = adminReg?.id || null;
    }

    const { data: member, error: memErr } = await supabase
      .from('sbc_members')
      .select('tab_balance')
      .eq('id', parsed.data.memberId)
      .single();

    if (memErr || !member) return { success: false, error: 'Membre introuvable' };

    const currentTab = Number(member.tab_balance || 0);
    const appliedAmount = Math.min(currentTab, parsed.data.amount);
    if (appliedAmount <= 0) {
      return { success: false, error: 'Aucune ardoise à régler pour ce membre.' };
    }

    const newTabBalance = Number(Math.max(0, currentTab - appliedAmount).toFixed(2));

    const { error: updateErr } = await supabase
      .from('sbc_members')
      .update({ tab_balance: newTabBalance })
      .eq('id', parsed.data.memberId);

    if (updateErr) throw updateErr;

    const { data: openSession } = callerRegisterId
      ? await db
          .from('bar_sessions')
          .select('id')
          .eq('status', 'OPEN')
          .eq('register_id', callerRegisterId)
          .maybeSingle()
      : { data: null };

    await db.from('bar_account_movements').insert({
      session_id: openSession?.id ?? null,
      register_id: callerRegisterId,
      member_id: parsed.data.memberId,
      type: 'TAB_SETTLEMENT',
      payment_method: normalizedMethod,
      amount: appliedAmount,
      admin_id: authCheck.user?.id ?? null,
    });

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
