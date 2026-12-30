'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { BarSession, BarOrder } from '@/types/models';
import { assertReferentOrAdmin } from '@/lib/auth/assert-role';
import { closeBarSessionSchema, openBarSessionSchema } from '../schemas/buvette.schema';

export interface SessionCashSummaryResult {
  openingCash: number;
  totalCashSales: number;
  totalPayconiqSales: number;
  totalWalletSales: number;
  totalTabSales: number;
  totalCashTopUps: number;
  totalCashTabSettlements: number;
  totalPayconiqAccountMovements: number;
  totalBankAccountMovements: number;
  orphanOrdersCount: number;
  orphanCashSales: number;
  orphanPayconiqSales: number;
  expectedCash: number;
  ordersCount: number;
  error: string | null;
}

const EMPTY_SUMMARY: SessionCashSummaryResult = {
  openingCash: 0,
  totalCashSales: 0,
  totalPayconiqSales: 0,
  totalWalletSales: 0,
  totalTabSales: 0,
  totalCashTopUps: 0,
  totalCashTabSettlements: 0,
  totalPayconiqAccountMovements: 0,
  totalBankAccountMovements: 0,
  orphanOrdersCount: 0,
  orphanCashSales: 0,
  orphanPayconiqSales: 0,
  expectedCash: 0,
  ordersCount: 0,
  error: null,
};

/**
 * Récupère la session de caisse actuellement OUVERTE pour une caisse donnée
 */
export async function getActiveBarSession(registerId?: string | null): Promise<{
  session: BarSession | null;
  error: string | null;
}> {
  try {
    const supabase = await createClient();
    const db = supabase as unknown as {
      from: (t: string) => any; // eslint-disable-line @typescript-eslint/no-explicit-any
    };

    let targetRegisterId = registerId || null;
    if (!targetRegisterId) {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const { data: me } = await db
          .from('sbc_members')
          .select('role, assigned_register_id')
          .eq('id', user.id)
          .maybeSingle();
        if (me?.assigned_register_id) {
          targetRegisterId = me.assigned_register_id;
        } else if (me?.role === 'admin') {
          const { data: adminReg } = await db
            .from('bar_registers')
            .select('id')
            .eq('code', 'ADMIN')
            .maybeSingle();
          targetRegisterId = adminReg?.id || null;
        }
      }
    }

    let query = db
      .from('bar_sessions')
      .select(`
        *,
        opened_by_member:opened_by (first_name, last_name)
      `)
      .eq('status', 'OPEN');

    if (targetRegisterId) {
      query = query.eq('register_id', targetRegisterId);
    } else {
      query = query.order('opened_at', { ascending: false }).limit(1);
    }

    const { data, error } = await query.maybeSingle();

    if (error) throw error;
    if (!data) return { session: null, error: null };

    return {
      session: {
        id: data.id,
        opened_by: data.opened_by,
        opened_at: data.opened_at,
        opening_cash: Number(data.opening_cash),
        opening_breakdown: data.opening_breakdown as Record<string, number> | null,
        closed_by: data.closed_by,
        closed_at: data.closed_at,
        closing_cash_counted: data.closing_cash_counted !== null ? Number(data.closing_cash_counted) : null,
        closing_cash_expected: data.closing_cash_expected !== null ? Number(data.closing_cash_expected) : null,
        closing_breakdown: data.closing_breakdown as Record<string, number> | null,
        cash_difference: data.cash_difference !== null ? Number(data.cash_difference) : null,
        status: data.status as 'OPEN' | 'CLOSED',
        notes: data.notes,
        opened_by_member: data.opened_by_member as { first_name: string; last_name: string } | null,
      },
      error: null,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erreur session';
    return { session: null, error: message };
  }
}

/**
 * Récupère le résumé financier des ventes en direct sur une session (pour le rapport Z)
 */
export async function getSessionCashSummary(
  sessionId: string
): Promise<SessionCashSummaryResult> {
  try {
    const supabase = await createClient();
    const authCheck = await assertReferentOrAdmin(supabase, null, 'can_pos_bar');
    if (!authCheck.authorized) {
      return { ...EMPTY_SUMMARY, error: authCheck.error || 'Accès réservé au personnel buvette.' };
    }
    const { data: session, error: sessErr } = await (supabase as unknown as {
      from: (t: string) => any; // eslint-disable-line @typescript-eslint/no-explicit-any
    })
      .from('bar_sessions')
      .select('opening_cash, opened_at, closed_at, register_id')
      .eq('id', sessionId)
      .single();

    if (sessErr || !session) throw sessErr || new Error('Session introuvable');

    const windowEnd = session.closed_at || new Date().toISOString();

    let orphanQuery = (supabase as unknown as {
      from: (t: string) => any; // eslint-disable-line @typescript-eslint/no-explicit-any
    })
      .from('bar_orders')
      .select('total_amount, payment_method')
      .is('session_id', null)
      .eq('channel', 'POS')
      .gte('created_at', session.opened_at)
      .lte('created_at', windowEnd);
    if (session.register_id) {
      orphanQuery = orphanQuery.eq('register_id', session.register_id);
    }

    const [ordersRes, orphanRes, movementsRes] = await Promise.all([
      supabase
        .from('bar_orders')
        .select('total_amount, payment_method')
        .eq('session_id', sessionId),
      orphanQuery,
      supabase
        .from('bar_account_movements')
        .select('type, payment_method, amount')
        .eq('session_id', sessionId),
    ]);

    if (ordersRes.error) throw ordersRes.error;

    const orders = ordersRes.data || [];
    const orphanOrders = orphanRes.data || [];
    const movements = movementsRes.error ? [] : movementsRes.data || [];

    const openingCash = Number(session.opening_cash || 0);
    let totalCashSales = 0;
    let totalPayconiqSales = 0;
    let totalWalletSales = 0;
    let totalTabSales = 0;

    for (const o of orders) {
      const amt = Number(o.total_amount || 0);
      if (o.payment_method === 'CASH') totalCashSales += amt;
      else if (o.payment_method === 'PAYCONIQ') totalPayconiqSales += amt;
      else if (o.payment_method === 'WALLET') totalWalletSales += amt;
      else if (o.payment_method === 'TAB') totalTabSales += amt;
    }

    let totalCashTopUps = 0;
    let totalCashTabSettlements = 0;
    let totalPayconiqAccountMovements = 0;
    let totalBankAccountMovements = 0;

    for (const m of movements) {
      const amt = Number(m.amount || 0);
      if (m.payment_method === 'ESPECES') {
        if (m.type === 'TOP_UP') totalCashTopUps += amt;
        else if (m.type === 'TAB_SETTLEMENT') totalCashTabSettlements += amt;
      } else if (m.payment_method === 'PAYCONIQ') {
        totalPayconiqAccountMovements += amt;
      } else if (m.payment_method === 'BANQUE') {
        totalBankAccountMovements += amt;
      }
    }

    let orphanCashSales = 0;
    let orphanPayconiqSales = 0;
    for (const o of orphanOrders) {
      const amt = Number(o.total_amount || 0);
      if (o.payment_method === 'CASH') orphanCashSales += amt;
      else if (o.payment_method === 'PAYCONIQ') orphanPayconiqSales += amt;
    }

    const expectedCash = Number(
      (openingCash + totalCashSales + totalCashTopUps + totalCashTabSettlements).toFixed(2)
    );

    return {
      openingCash,
      totalCashSales: Number(totalCashSales.toFixed(2)),
      totalPayconiqSales: Number(totalPayconiqSales.toFixed(2)),
      totalWalletSales: Number(totalWalletSales.toFixed(2)),
      totalTabSales: Number(totalTabSales.toFixed(2)),
      totalCashTopUps: Number(totalCashTopUps.toFixed(2)),
      totalCashTabSettlements: Number(totalCashTabSettlements.toFixed(2)),
      totalPayconiqAccountMovements: Number(totalPayconiqAccountMovements.toFixed(2)),
      totalBankAccountMovements: Number(totalBankAccountMovements.toFixed(2)),
      orphanOrdersCount: orphanOrders.length,
      orphanCashSales: Number(orphanCashSales.toFixed(2)),
      orphanPayconiqSales: Number(orphanPayconiqSales.toFixed(2)),
      expectedCash,
      ordersCount: orders.length,
      error: null,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erreur résumé session';
    return { ...EMPTY_SUMMARY, error: message };
  }
}

/**
 * Ouvre une nouvelle session de caisse POS avec décomposition des espèces
 */
export async function openBarSession(
  openingCash: number,
  notes?: string,
  breakdown?: Record<string, number>,
  registerId?: string | null
): Promise<{ success: boolean; session?: BarSession; error: string | null }> {
  try {
    const supabase = await createClient();
    const authCheck = await assertReferentOrAdmin(supabase, null, 'can_pos_bar');
    if (!authCheck.authorized || !authCheck.user || !authCheck.profile) {
      return { success: false, error: authCheck.error };
    }

    const parsedOpen = openBarSessionSchema.safeParse({
      openingCash: Number(openingCash ?? 0),
      notes,
      breakdown,
      registerId: registerId ?? null,
    });
    if (!parsedOpen.success) {
      return {
        success: false,
        error: parsedOpen.error.issues[0]?.message || 'Paramètres d\'ouverture invalides.',
      };
    }

    const db = supabase as unknown as {
      from: (t: string) => any; // eslint-disable-line @typescript-eslint/no-explicit-any
    };

    let targetRegisterId: string | null = null;
    if (authCheck.profile.role === 'admin') {
      const { data: adminReg } = await db
        .from('bar_registers')
        .select('id')
        .eq('code', 'ADMIN')
        .maybeSingle();
      targetRegisterId = adminReg?.id || null;
      if (!targetRegisterId) {
        return { success: false, error: 'Caisse Administrateurs introuvable.' };
      }
      if (registerId && registerId !== targetRegisterId) {
        return {
          success: false,
          error: 'Accès refusé : un administrateur ne peut ouvrir que la Caisse Administrateurs.',
        };
      }
    } else {
      const { data: me } = await db
        .from('sbc_members')
        .select('assigned_register_id')
        .eq('id', authCheck.user.id)
        .maybeSingle();
      if (!me?.assigned_register_id) {
        return { success: false, error: 'Aucune caisse ne vous est assignée.' };
      }
      if (registerId && registerId !== me.assigned_register_id) {
        return {
          success: false,
          error: 'Accès refusé : vous ne pouvez ouvrir que votre caisse attribuée.',
        };
      }
      targetRegisterId = me.assigned_register_id;
    }

    if (!targetRegisterId) {
      return { success: false, error: 'Caisse cible introuvable.' };
    }

    // Vérifier si une session est déjà ouverte sur CETTE caisse
    const { session: existing } = await getActiveBarSession(targetRegisterId);
    if (existing) {
      return { success: false, error: 'Une session est déjà ouverte sur cette caisse.' };
    }

    const { data, error } = await db
      .from('bar_sessions')
      .insert({
        register_id: targetRegisterId,
        opened_by: authCheck.user.id,
        opening_cash: parsedOpen.data.openingCash,
        opening_breakdown: parsedOpen.data.breakdown || {},
        status: 'OPEN',
        notes: parsedOpen.data.notes?.trim() || null,
      })
      .select()
      .single();

    if (error) throw error;

    revalidatePath('/admin/buvette');
    revalidatePath('/buvette');
    return { success: true, error: null, session: data as unknown as BarSession };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erreur ouverture';
    return { success: false, error: message };
  }
}

/**
 * Clôture une session de caisse (Rapport Z de caisse avec calcul automatique d'écarts et écriture comptable)
 */
export async function closeBarSession(
  sessionId: string,
  closingCashCounted: number,
  notes?: string,
  breakdown?: Record<string, number>
): Promise<{
  success: boolean;
  expectedCash?: number;
  cashDifference?: number;
  totalSales?: number;
  orphanOrdersCount?: number;
  error: string | null;
}> {
  try {
    const supabase = await createClient();
    const authCheck = await assertReferentOrAdmin(supabase, null, 'can_manage_bar');
    if (!authCheck.authorized || !authCheck.user) {
      return { success: false, error: authCheck.error };
    }

    const parsed = closeBarSessionSchema.safeParse({
      sessionId,
      closingCashCounted,
      notes,
      breakdown,
    });
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message || 'Données de clôture invalides.',
      };
    }

    const { data, error: rpcErr } = await supabase.rpc('close_bar_session_atomic', {
      p_session_id: parsed.data.sessionId,
      p_closing_cash_counted: Number(parsed.data.closingCashCounted.toFixed(2)),
      p_notes: parsed.data.notes?.trim() || null,
      p_breakdown: (parsed.data.breakdown || {}) as unknown as import('@/types/database.types').Json,
    });

    if (rpcErr) {
      return { success: false, error: rpcErr.message };
    }

    const result = (data || {}) as {
      expected_cash?: number;
      cash_difference?: number;
      total_sales?: number;
      orphan_orders_count?: number;
    };

    revalidatePath('/admin/buvette');
    revalidatePath('/buvette');
    revalidatePath('/admin/comptabilite');
    return {
      success: true,
      expectedCash: Number(result.expected_cash ?? 0),
      cashDifference: Number(result.cash_difference ?? 0),
      totalSales: Number(result.total_sales ?? 0),
      orphanOrdersCount: Number(result.orphan_orders_count ?? 0),
      error: null,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erreur clôture';
    return { success: false, error: message };
  }
}

/**
 * Récupère l'historique des sessions et dernières commandes
 */
export async function getBarSessionHistory(registerId?: string | null): Promise<{
  sessions: BarSession[];
  recentOrders: BarOrder[];
  error: string | null;
}> {
  try {
    const supabase = await createClient();
    const authCheck = await assertReferentOrAdmin(supabase, null, 'can_pos_bar');
    if (!authCheck.authorized) {
      return { sessions: [], recentOrders: [], error: authCheck.error || 'Accès réservé au personnel buvette.' };
    }
    const db = supabase as unknown as {
      from: (t: string) => any; // eslint-disable-line @typescript-eslint/no-explicit-any
    };

    let sessQuery = db
      .from('bar_sessions')
      .select(`
        *,
        opened_by_member:opened_by (first_name, last_name)
      `)
      .order('opened_at', { ascending: false })
      .limit(20);

    let ordersQuery = db
      .from('bar_orders')
      .select(`
        *,
        buyer:buyer_id (first_name, last_name, email),
        items:bar_order_items (
          id, item_id, quantity, unit_price, total_price,
          bar_items:item_id (name)
        )
      `)
      .order('created_at', { ascending: false })
      .limit(50);

    if (registerId) {
      sessQuery = sessQuery.eq('register_id', registerId);
      ordersQuery = ordersQuery.eq('register_id', registerId);
    }

    const [sessRes, ordersRes] = await Promise.all([sessQuery, ordersQuery]);

    return {
      sessions: (sessRes.data || []) as unknown as BarSession[],
      recentOrders: (ordersRes.data || []) as unknown as BarOrder[],
      error: null,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erreur historique';
    return { sessions: [], recentOrders: [], error: message };
  }
}
