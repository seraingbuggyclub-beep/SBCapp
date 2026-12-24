'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { BarSession, BarOrder } from '@/types/models';
import { assertReferentOrAdmin } from '@/lib/auth/assert-role';
import { closeBarSessionSchema } from '../schemas/buvette.schema';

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
 * Récupère la session de caisse actuellement OUVERTE
 */
export async function getActiveBarSession(): Promise<{
  session: BarSession | null;
  error: string | null;
}> {
  try {
    const supabase = await createClient();

    const { data, error } = await supabase
      .from('bar_sessions')
      .select(`
        *,
        opened_by_member:opened_by (first_name, last_name)
      `)
      .eq('status', 'OPEN')
      .maybeSingle();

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
    const { data: session, error: sessErr } = await supabase
      .from('bar_sessions')
      .select('opening_cash, opened_at, closed_at')
      .eq('id', sessionId)
      .single();

    if (sessErr || !session) throw sessErr || new Error('Session introuvable');

    const windowEnd = session.closed_at || new Date().toISOString();

    const [ordersRes, orphanRes, movementsRes] = await Promise.all([
      supabase
        .from('bar_orders')
        .select('total_amount, payment_method')
        .eq('session_id', sessionId),
      supabase
        .from('bar_orders')
        .select('total_amount, payment_method')
        .is('session_id', null)
        .eq('channel', 'POS')
        .gte('created_at', session.opened_at)
        .lte('created_at', windowEnd),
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
  breakdown?: Record<string, number>
): Promise<{ success: boolean; session?: BarSession; error: string | null }> {
  try {
    const supabase = await createClient();
    const authCheck = await assertReferentOrAdmin(supabase, null, 'can_manage_bar');
    if (!authCheck.authorized || !authCheck.user) {
      return { success: false, error: authCheck.error };
    }

    // Vérifier si une session est déjà ouverte
    const { session: existing } = await getActiveBarSession();
    if (existing) {
      return { success: false, error: 'Une session de caisse est déjà ouverte.' };
    }

    const { data, error } = await supabase
      .from('bar_sessions')
      .insert({
        opened_by: authCheck.user.id,
        opening_cash: Number(openingCash || 0),
        opening_breakdown: breakdown || {},
        status: 'OPEN',
        notes: notes?.trim() || null,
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

    // 1. Récupérer la session et vérifier qu'elle est encore ouverte
    const { data: session, error: sessErr } = await supabase
      .from('bar_sessions')
      .select('*')
      .eq('id', parsed.data.sessionId)
      .single();

    if (sessErr || !session) return { success: false, error: 'Session introuvable' };
    if (session.status === 'CLOSED') {
      return { success: false, error: 'Cette session de caisse est déjà clôturée.' };
    }

    // 2. Calculer le résumé complet (commandes session + recharges/ardoises + détection orphelines)
    const summary = await getSessionCashSummary(parsed.data.sessionId);
    if (summary.error) return { success: false, error: summary.error };

    const totalAllSales = Number(
      (
        summary.totalCashSales +
        summary.totalPayconiqSales +
        summary.totalWalletSales +
        summary.totalTabSales
      ).toFixed(2)
    );
    const expectedCash = summary.expectedCash;
    const counted = Number(parsed.data.closingCashCounted.toFixed(2));
    const cashDifference = Number((counted - expectedCash).toFixed(2));

    const orphanNote =
      summary.orphanOrdersCount > 0
        ? `[Alerte: ${summary.orphanOrdersCount} commande(s) POS sans session détectée(s) — Cash ${summary.orphanCashSales.toFixed(2)} € / Payconiq ${summary.orphanPayconiqSales.toFixed(2)} €]`
        : '';
    const finalNotes = [parsed.data.notes?.trim() || session.notes || '', orphanNote]
      .filter(Boolean)
      .join(' | ');

    // 3. Verrouillage atomique de la clôture (idempotence contre double-clic / concurrence)
    const now = new Date().toISOString();
    const { data: closedRow, error: updateErr } = await supabase
      .from('bar_sessions')
      .update({
        status: 'CLOSED',
        closed_by: authCheck.user.id,
        closed_at: now,
        closing_cash_counted: counted,
        closing_cash_expected: expectedCash,
        closing_breakdown: parsed.data.breakdown || {},
        cash_difference: cashDifference,
        notes: finalNotes || null,
      })
      .eq('id', parsed.data.sessionId)
      .eq('status', 'OPEN')
      .select('id')
      .maybeSingle();

    if (updateErr) throw updateErr;
    if (!closedRow) {
      return { success: false, error: 'Cette session de caisse est déjà clôturée.' };
    }

    // 4. Synchronisation Comptable Automatique idempotente dans accounting_transactions
    const shortId = parsed.data.sessionId.slice(0, 8);
    const txDate = now.split('T')[0];

    const { data: existingTx } = await supabase
      .from('accounting_transactions')
      .select('description')
      .eq('source_type', 'BAR_SESSION')
      .eq('source_id', parsed.data.sessionId);

    const existingDescriptions = new Set((existingTx || []).map((t) => t.description));
    const cashAccountMovements = Number(
      (summary.totalCashTopUps + summary.totalCashTabSettlements).toFixed(2)
    );

    const candidateEntries: {
      payment_method: 'ESPECES' | 'PAYCONIQ' | 'BANQUE';
      amount: number;
      description: string;
    }[] = [
      {
        payment_method: 'ESPECES',
        amount: summary.totalCashSales,
        description: `Recette Buvette Espèces - Clôture Z #${shortId}`,
      },
      {
        payment_method: 'PAYCONIQ',
        amount: summary.totalPayconiqSales,
        description: `Recette Buvette Payconiq - Clôture Z #${shortId}`,
      },
      {
        payment_method: 'ESPECES',
        amount: cashAccountMovements,
        description: `Recharges & Ardoises Espèces - Clôture Z #${shortId}`,
      },
      {
        payment_method: 'PAYCONIQ',
        amount: summary.totalPayconiqAccountMovements,
        description: `Recharges & Ardoises Payconiq - Clôture Z #${shortId}`,
      },
      {
        payment_method: 'BANQUE',
        amount: summary.totalBankAccountMovements,
        description: `Recharges & Ardoises Virement - Clôture Z #${shortId}`,
      },
    ];

    const entriesToInsert = candidateEntries
      .filter((e) => e.amount > 0 && !existingDescriptions.has(e.description))
      .map((e) => ({
        date: txDate,
        type: 'RECETTE' as const,
        category: 'BUVETTE' as const,
        payment_method: e.payment_method,
        amount: e.amount,
        description: e.description,
        source_type: 'BAR_SESSION' as const,
        source_id: parsed.data.sessionId,
        author_id: authCheck.user!.id,
      }));

    if (entriesToInsert.length > 0) {
      const { error: txErr } = await supabase
        .from('accounting_transactions')
        .insert(entriesToInsert);
      if (txErr) {
        console.error('[closeBarSession] Erreur sync comptable:', txErr);
      }
    }

    revalidatePath('/admin/buvette');
    revalidatePath('/buvette');
    revalidatePath('/admin/comptabilite');
    return {
      success: true,
      expectedCash,
      cashDifference,
      totalSales: totalAllSales,
      orphanOrdersCount: summary.orphanOrdersCount,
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
export async function getBarSessionHistory(): Promise<{
  sessions: BarSession[];
  recentOrders: BarOrder[];
  error: string | null;
}> {
  try {
    const supabase = await createClient();

    const [sessRes, ordersRes] = await Promise.all([
      supabase
        .from('bar_sessions')
        .select(`
          *,
          opened_by_member:opened_by (first_name, last_name)
        `)
        .order('opened_at', { ascending: false })
        .limit(20),
      supabase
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
        .limit(50),
    ]);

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
