'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { assertAdmin, assertReferentOrAdmin } from '@/lib/auth/assert-role';
import {
  BarCashMovementType,
  BarRegisterCashMovementItem,
  BarRegisterCode,
  BarRegisterItem,
  registerCashMovementSchema,
  updateRegisterNameSchema,
} from '../schemas/register.schema';

// Cast minimal car les nouvelles tables seront générées dans database.types.ts après exécution SQL
type LooseDb = {
  from: (table: string) => any; // eslint-disable-line @typescript-eslint/no-explicit-any
  rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: any; error: { message: string } | null }>; // eslint-disable-line @typescript-eslint/no-explicit-any
};

function mapRegister(r: Record<string, unknown>): BarRegisterItem {
  return {
    id: String(r.id),
    code: String(r.code) as BarRegisterCode,
    name: String(r.name),
    is_admin_register: Boolean(r.is_admin_register),
    current_float: Number(r.current_float || 0),
    is_active: Boolean(r.is_active ?? true),
    updated_at: r.updated_at ? String(r.updated_at) : undefined,
  };
}

/**
 * Liste les caisses visibles par l'utilisateur connecté :
 * - Admin : les 5 caisses
 * - Référent : uniquement sa caisse assignée
 */
export async function getBarRegisters(): Promise<{
  registers: BarRegisterItem[];
  isAdmin: boolean;
  assignedRegisterId: string | null;
  error: string | null;
}> {
  try {
    const supabase = await createClient();
    const auth = await assertReferentOrAdmin(supabase, null);
    if (!auth.authorized || !auth.profile) {
      return { registers: [], isAdmin: false, assignedRegisterId: null, error: auth.error };
    }

    const db = supabase as unknown as LooseDb;
    const isAdmin = auth.profile.role === 'admin';

    const { data: me } = await db
      .from('sbc_members')
      .select('assigned_register_id')
      .eq('id', auth.profile.id)
      .maybeSingle();

    const assignedRegisterId: string | null = me?.assigned_register_id || null;

    let query = db
      .from('bar_registers')
      .select('id, code, name, is_admin_register, current_float, is_active, updated_at')
      .order('code', { ascending: true });

    if (!isAdmin) {
      if (!assignedRegisterId) {
        return { registers: [], isAdmin: false, assignedRegisterId: null, error: null };
      }
      query = query.eq('id', assignedRegisterId);
    }

    const { data, error } = await query;
    if (error) throw error;

    return {
      registers: (data || []).map((r: Record<string, unknown>) => mapRegister(r)),
      isAdmin,
      assignedRegisterId,
      error: null,
    };
  } catch (err: unknown) {
    return {
      registers: [],
      isAdmin: false,
      assignedRegisterId: null,
      error: err instanceof Error ? err.message : 'Erreur lecture caisses.',
    };
  }
}

/**
 * Récupère les 4 caisses référents (pour le sélecteur dans ReferentPermissionsModal)
 */
export async function getReferentRegisterOptions(): Promise<{
  options: BarRegisterItem[];
  error: string | null;
}> {
  try {
    const supabase = await createClient();
    const auth = await assertAdmin(supabase);
    if (!auth.authorized) return { options: [], error: auth.error };

    const db = supabase as unknown as LooseDb;
    const { data, error } = await db
      .from('bar_registers')
      .select('id, code, name, is_admin_register, current_float, is_active')
      .eq('is_admin_register', false)
      .order('code', { ascending: true });

    if (error) throw error;
    return {
      options: (data || []).map((r: Record<string, unknown>) => mapRegister(r)),
      error: null,
    };
  } catch (err: unknown) {
    return { options: [], error: err instanceof Error ? err.message : 'Erreur options caisses.' };
  }
}

/**
 * Renomme une caisse (admin uniquement)
 */
export async function updateBarRegisterName(
  registerId: string,
  name: string
): Promise<{ success: boolean; error: string | null }> {
  const parsed = updateRegisterNameSchema.safeParse({ registerId, name });
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || 'Nom invalide.' };
  }

  try {
    const supabase = await createClient();
    const auth = await assertAdmin(supabase);
    if (!auth.authorized) return { success: false, error: auth.error };

    const db = supabase as unknown as LooseDb;
    const { error } = await db
      .from('bar_registers')
      .update({ name: parsed.data.name, updated_at: new Date().toISOString() })
      .eq('id', parsed.data.registerId);

    if (error) throw error;
    revalidatePath('/admin/buvette');
    revalidatePath('/admin/comptabilite');
    revalidatePath('/buvette');
    return { success: true, error: null };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'Erreur renommage caisse.' };
  }
}

/**
 * Enregistre un fond de caisse (FLOAT_IN), une ponction banque (SKIM_OUT) ou un ajustement (admin only)
 * avec traçabilité anti-litige (compté à 2 avec témoin référent ou admin seul).
 */
export async function recordRegisterCashMovement(input: {
  registerId: string;
  type: BarCashMovementType;
  amount: number;
  countedWithReferent: boolean;
  witnessMemberId?: string | null;
  note?: string;
  createAccounting?: boolean;
  sessionId?: string | null;
}): Promise<{ success: boolean; newFloat?: number; error: string | null }> {
  const parsed = registerCashMovementSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || 'Données invalides.' };
  }

  try {
    const supabase = await createClient();
    const auth = await assertAdmin(supabase);
    if (!auth.authorized) return { success: false, error: auth.error };

    const db = supabase as unknown as LooseDb;
    const { data, error } = await db.rpc('register_cash_movement_atomic', {
      p_register_id: parsed.data.registerId,
      p_type: parsed.data.type,
      p_amount: Number(parsed.data.amount.toFixed(2)),
      p_counted_with_referent: parsed.data.countedWithReferent,
      p_witness_member_id: parsed.data.countedWithReferent ? parsed.data.witnessMemberId ?? null : null,
      p_note: parsed.data.note || null,
      p_create_accounting: parsed.data.createAccounting,
      p_session_id: parsed.data.sessionId ?? null,
    });

    if (error) return { success: false, error: error.message };

    revalidatePath('/admin/buvette');
    revalidatePath('/admin/comptabilite');
    return {
      success: true,
      newFloat: Number((data as { new_float?: number } | null)?.new_float ?? 0),
      error: null,
    };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'Erreur mouvement caisse.' };
  }
}

/**
 * Historique cloisonné des mouvements de caisse (ponctions, fonds de caisse, ajustements).
 */
export async function getRegisterCashMovements(
  registerId?: string | null
): Promise<{ movements: BarRegisterCashMovementItem[]; error: string | null }> {
  try {
    const supabase = await createClient();
    const auth = await assertReferentOrAdmin(supabase, null);
    if (!auth.authorized || !auth.profile) return { movements: [], error: auth.error };

    const db = supabase as unknown as LooseDb;
    let query = db
      .from('bar_register_cash_movements')
      .select(`
        id, register_id, type, amount, counted_with_referent, witness_member_id, note, validation_status, created_at,
        register:register_id (name),
        witness:witness_member_id (first_name, last_name),
        author:created_by (first_name, last_name)
      `)
      .order('created_at', { ascending: false })
      .limit(50);

    if (registerId) {
      query = query.eq('register_id', registerId);
    }

    const { data, error } = await query;
    if (error) throw error;

    const movements: BarRegisterCashMovementItem[] = (data || []).map((m: any) => ({ // eslint-disable-line @typescript-eslint/no-explicit-any
      id: m.id,
      register_id: m.register_id,
      register_name: m.register?.name || undefined,
      type: m.type,
      amount: Number(m.amount || 0),
      counted_with_referent: Boolean(m.counted_with_referent),
      witness_member_id: m.witness_member_id,
      witness_name: m.witness ? `${m.witness.first_name || ''} ${m.witness.last_name || ''}`.trim() : null,
      note: m.note,
      created_by_name: m.author ? `${m.author.first_name || ''} ${m.author.last_name || ''}`.trim() : null,
      validation_status: m.validation_status || 'APPROVED',
      created_at: m.created_at,
    }));

    return { movements, error: null };
  } catch (err: unknown) {
    return { movements: [], error: err instanceof Error ? err.message : 'Erreur historique mouvements.' };
  }
}

/**
 * Liste des référents éligibles comme témoin lors d'un comptage à deux (admin uniquement).
 */
export async function getWitnessCandidates(): Promise<{
  members: { id: string; label: string; role: string }[];
  error: string | null;
}> {
  try {
    const supabase = await createClient();
    const auth = await assertAdmin(supabase);
    if (!auth.authorized) return { members: [], error: auth.error };

    const { data, error } = await supabase
      .from('sbc_members')
      .select('id, first_name, last_name, role')
      .in('role', ['referent', 'admin'])
      .order('last_name', { ascending: true });

    if (error) throw error;
    return {
      members: (data || []).map((m) => ({
        id: m.id,
        label: `${m.first_name || ''} ${m.last_name || ''}`.trim() || 'Membre',
        role: m.role,
      })),
      error: null,
    };
  } catch (err: unknown) {
    return { members: [], error: err instanceof Error ? err.message : 'Erreur liste témoins.' };
  }
}
