'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { assertAdmin, assertReferentOrAdmin } from '@/lib/auth/assert-role';
import { submitStockAuditSchema } from '../schemas/register.schema';

type LooseDb = {
  from: (table: string) => any; // eslint-disable-line @typescript-eslint/no-explicit-any
  rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: any; error: { message: string } | null }>; // eslint-disable-line @typescript-eslint/no-explicit-any
};

export interface StockAuditSummary {
  id: string;
  register_id: string | null;
  register_name: string | null;
  counted_by_name: string | null;
  counted_at: string;
  notes: string | null;
  lines: {
    id: string;
    item_id: string;
    item_name: string;
    theoretical_qty: number;
    counted_qty: number;
    drift_qty: number;
    unit_cost: number;
    unit_price: number;
  }[];
  total_drift_cost: number;
  total_drift_selling: number;
}

/**
 * Enregistre un audit physique de stock et calcule atomiquement la dérive par boisson.
 * Formule : derive = comptage_reel - stock_theorique.
 * Admin uniquement (stock central unique).
 */
export async function submitStockAudit(input: {
  registerId?: string | null;
  notes?: string;
  lines: { itemId: string; countedQty: number }[];
}): Promise<{ success: boolean; auditId?: string; driftItemsCount?: number; error: string | null }> {
  const parsed = submitStockAuditSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || 'Données audit invalides.' };
  }

  try {
    const supabase = await createClient();
    const auth = await assertAdmin(supabase);
    if (!auth.authorized) return { success: false, error: auth.error };

    const db = supabase as unknown as LooseDb;
    const rpcLines = parsed.data.lines.map((l) => ({
      item_id: l.itemId,
      counted_qty: l.countedQty,
    }));

    const { data, error } = await db.rpc('record_stock_audit_atomic', {
      p_lines: rpcLines,
      p_register_id: parsed.data.registerId ?? null,
      p_notes: parsed.data.notes || null,
    });

    if (error) return { success: false, error: error.message };

    revalidatePath('/admin/buvette');
    revalidatePath('/admin/comptabilite');
    return {
      success: true,
      auditId: (data as { audit_id?: string } | null)?.audit_id,
      driftItemsCount: Number((data as { drift_items_count?: number } | null)?.drift_items_count ?? 0),
      error: null,
    };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'Erreur enregistrement audit.' };
  }
}

/**
 * Récupère l'historique des audits de stock & dérives (cloisonné par RLS pour référents).
 */
export async function getStockAudits(
  registerId?: string | null
): Promise<{ audits: StockAuditSummary[]; error: string | null }> {
  try {
    const supabase = await createClient();
    const auth = await assertReferentOrAdmin(supabase, null);
    if (!auth.authorized) return { audits: [], error: auth.error };

    const db = supabase as unknown as LooseDb;
    let query = db
      .from('bar_stock_audits')
      .select(`
        id, register_id, counted_at, notes,
        register:register_id (name),
        author:counted_by (first_name, last_name),
        lines:bar_stock_audit_lines (
          id, item_id, theoretical_qty, counted_qty, drift_qty, unit_cost, unit_price,
          item:item_id (name)
        )
      `)
      .order('counted_at', { ascending: false })
      .limit(15);

    if (registerId) {
      query = query.eq('register_id', registerId);
    }

    const { data, error } = await query;
    if (error) throw error;

    const audits: StockAuditSummary[] = (data || []).map((a: any) => { // eslint-disable-line @typescript-eslint/no-explicit-any
      const lines = (a.lines || []).map((l: any) => ({ // eslint-disable-line @typescript-eslint/no-explicit-any
        id: l.id,
        item_id: l.item_id,
        item_name: l.item?.name || 'Article',
        theoretical_qty: Number(l.theoretical_qty || 0),
        counted_qty: Number(l.counted_qty || 0),
        drift_qty: Number(l.drift_qty || 0),
        unit_cost: Number(l.unit_cost || 0),
        unit_price: Number(l.unit_price || 0),
      }));

      const total_drift_cost = lines.reduce(
        (sum: number, l: { drift_qty: number; unit_cost: number }) => sum + l.drift_qty * l.unit_cost,
        0
      );
      const total_drift_selling = lines.reduce(
        (sum: number, l: { drift_qty: number; unit_price: number }) => sum + l.drift_qty * l.unit_price,
        0
      );

      return {
        id: a.id,
        register_id: a.register_id,
        register_name: a.register?.name || 'Stock central',
        counted_by_name: a.author ? `${a.author.first_name || ''} ${a.author.last_name || ''}`.trim() : null,
        counted_at: a.counted_at,
        notes: a.notes,
        lines,
        total_drift_cost: Number(total_drift_cost.toFixed(2)),
        total_drift_selling: Number(total_drift_selling.toFixed(2)),
      };
    });

    return { audits, error: null };
  } catch (err: unknown) {
    return { audits: [], error: err instanceof Error ? err.message : 'Erreur lecture audits.' };
  }
}
