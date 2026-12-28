'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { assertAdmin, assertReferentOrAdmin } from '@/lib/auth/assert-role';

type LooseDb = {
  from: (table: string) => any; // eslint-disable-line @typescript-eslint/no-explicit-any
  rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: any; error: { message: string } | null }>; // eslint-disable-line @typescript-eslint/no-explicit-any
};

const validationActionSchema = z.object({
  id: z.string().uuid('Identifiant invalide.'),
  action: z.enum(['APPROVE', 'REJECT']),
});

export interface RegisterPaymentBreakdown {
  register_id: string;
  cash_sales: number;
  payconiq_sales: number;
  wallet_sales: number;
  tab_sales: number;
  cash_account_movements: number;
  payconiq_account_movements: number;
  bank_account_movements: number;
}

export interface PendingZClosureItem {
  id: string;
  register_id: string;
  register_name: string;
  opened_at: string;
  closed_at: string | null;
  opening_cash: number;
  closing_cash_counted: number;
  closing_cash_expected: number;
  cash_difference: number;
  notes: string | null;
}

/**
 * Ventilation des paiements par caisse (Espèces / QR Code / Portefeuille / Ardoise)
 * Distingue clairement ventes POS (bar_orders) vs recharges & règlements (bar_account_movements).
 * Cloisonnée automatiquement par RLS pour les référents.
 */
export async function getRegisterPaymentBreakdowns(
  registerId?: string | null
): Promise<{ breakdowns: Record<string, RegisterPaymentBreakdown>; error: string | null }> {
  try {
    const supabase = await createClient();
    const auth = await assertReferentOrAdmin(supabase, null);
    if (!auth.authorized) return { breakdowns: {}, error: auth.error };

    const db = supabase as unknown as LooseDb;
    let ordersQuery = db
      .from('bar_orders')
      .select('register_id, payment_method, total_amount')
      .eq('channel', 'POS');
    let mvtsQuery = db
      .from('bar_account_movements')
      .select('register_id, payment_method, amount');

    if (registerId) {
      ordersQuery = ordersQuery.eq('register_id', registerId);
      mvtsQuery = mvtsQuery.eq('register_id', registerId);
    }

    const [ordersRes, mvtsRes] = await Promise.all([ordersQuery, mvtsQuery]);
    if (ordersRes.error) throw ordersRes.error;

    const map: Record<string, RegisterPaymentBreakdown> = {};
    const ensure = (id: string) => {
      if (!map[id]) {
        map[id] = {
          register_id: id,
          cash_sales: 0,
          payconiq_sales: 0,
          wallet_sales: 0,
          tab_sales: 0,
          cash_account_movements: 0,
          payconiq_account_movements: 0,
          bank_account_movements: 0,
        };
      }
      return map[id];
    };

    for (const o of ordersRes.data || []) {
      if (!o.register_id) continue;
      const b = ensure(String(o.register_id));
      const amt = Number(o.total_amount || 0);
      if (o.payment_method === 'CASH') b.cash_sales += amt;
      else if (o.payment_method === 'PAYCONIQ') b.payconiq_sales += amt;
      else if (o.payment_method === 'WALLET') b.wallet_sales += amt;
      else if (o.payment_method === 'TAB') b.tab_sales += amt;
    }

    for (const m of mvtsRes.data || []) {
      if (!m.register_id) continue;
      const b = ensure(String(m.register_id));
      const amt = Number(m.amount || 0);
      if (m.payment_method === 'ESPECES') b.cash_account_movements += amt;
      else if (m.payment_method === 'PAYCONIQ') b.payconiq_account_movements += amt;
      else if (m.payment_method === 'BANQUE') b.bank_account_movements += amt;
    }

    return { breakdowns: map, error: null };
  } catch (err: unknown) {
    return { breakdowns: {}, error: err instanceof Error ? err.message : 'Erreur ventilation paiements.' };
  }
}

/**
 * Récupère les clôtures Z en attente de validation admin.
 */
export async function getPendingZClosures(): Promise<{
  sessions: PendingZClosureItem[];
  error: string | null;
}> {
  try {
    const supabase = await createClient();
    const auth = await assertAdmin(supabase);
    if (!auth.authorized) return { sessions: [], error: auth.error };

    const db = supabase as unknown as LooseDb;
    const { data, error } = await db
      .from('bar_sessions')
      .select(`
        id, register_id, opened_at, closed_at, opening_cash, closing_cash_counted,
        closing_cash_expected, cash_difference, notes,
        register:register_id (name)
      `)
      .eq('status', 'CLOSED')
      .eq('validation_status', 'PENDING')
      .order('closed_at', { ascending: false });

    if (error) throw error;

    return {
      sessions: (data || []).map((s: any) => ({ // eslint-disable-line @typescript-eslint/no-explicit-any
        id: s.id,
        register_id: s.register_id,
        register_name: s.register?.name || 'Caisse',
        opened_at: s.opened_at,
        closed_at: s.closed_at,
        opening_cash: Number(s.opening_cash || 0),
        closing_cash_counted: Number(s.closing_cash_counted || 0),
        closing_cash_expected: Number(s.closing_cash_expected || 0),
        cash_difference: Number(s.cash_difference || 0),
        notes: s.notes,
      })),
      error: null,
    };
  } catch (err: unknown) {
    return { sessions: [], error: err instanceof Error ? err.message : 'Erreur clôtures en attente.' };
  }
}

/**
 * Valide ou refuse un mouvement de caisse (ponction / fond de caisse / ajustement) — admin only.
 */
export async function validateRegisterCashMovement(
  movementId: string,
  action: 'APPROVE' | 'REJECT'
): Promise<{ success: boolean; error: string | null }> {
  const parsed = validationActionSchema.safeParse({ id: movementId, action });
  if (!parsed.success) return { success: false, error: 'Paramètres de validation invalides.' };

  try {
    const supabase = await createClient();
    const auth = await assertAdmin(supabase);
    if (!auth.authorized) return { success: false, error: auth.error };

    const db = supabase as unknown as LooseDb;
    const { error } = await db.rpc('validate_register_cash_movement_atomic', {
      p_movement_id: parsed.data.id,
      p_action: parsed.data.action,
    });
    if (error) return { success: false, error: error.message };

    revalidatePath('/admin/comptabilite');
    revalidatePath('/admin/buvette');
    return { success: true, error: null };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'Erreur validation mouvement.' };
  }
}

/**
 * Valide ou refuse une clôture Z avant écriture en comptabilité — admin only.
 */
export async function validateBarSessionZ(
  sessionId: string,
  action: 'APPROVE' | 'REJECT'
): Promise<{ success: boolean; error: string | null }> {
  const parsed = validationActionSchema.safeParse({ id: sessionId, action });
  if (!parsed.success) return { success: false, error: 'Paramètres de validation invalides.' };

  try {
    const supabase = await createClient();
    const auth = await assertAdmin(supabase);
    if (!auth.authorized) return { success: false, error: auth.error };

    const db = supabase as unknown as LooseDb;
    const { error } = await db.rpc('validate_bar_session_z_atomic', {
      p_session_id: parsed.data.id,
      p_action: parsed.data.action,
    });
    if (error) return { success: false, error: error.message };

    revalidatePath('/admin/comptabilite');
    revalidatePath('/admin/buvette');
    return { success: true, error: null };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'Erreur validation clôture fin de journée.' };
  }
}
