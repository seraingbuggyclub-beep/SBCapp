'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { assertReferentOrAdmin } from '@/lib/auth/assert-role';
import { saveRaceRulesSchema, type SaveRaceRulesInput } from '../schemas/podium.schema';

type LooseDb = {
  from: (table: string) => any; // eslint-disable-line @typescript-eslint/no-explicit-any
};

export interface RaceRulesAuditEntry {
  id: string;
  event_title_id: string;
  changed_by_name: string;
  reason: string;
  changes: Record<string, { before: unknown; after: unknown }>;
  created_at: string;
}

const AUDITED_FIELDS = [
  'registration_mode',
  'championship_rounds',
  'drop_rounds_enabled',
  'drop_rounds_count',
  'points_scale',
  'rules_markdown',
] as const;

export async function getRaceRulesAuditLog(
  eventTitleId: string
): Promise<{ data: RaceRulesAuditEntry[]; auditActive: boolean; error: string | null }> {
  if (!z.string().uuid().safeParse(eventTitleId).success) {
    return { data: [], auditActive: false, error: 'Identifiant invalide.' };
  }

  try {
    const supabase = await createClient();
    const auth = await assertReferentOrAdmin(supabase, null, 'can_edit_race_rules');
    if (!auth.authorized) return { data: [], auditActive: false, error: auth.error };

    const db = supabase as unknown as LooseDb;
    const currentYear = new Date().getFullYear();
    const [{ data, error }, { count: publishedCount }] = await Promise.all([
      db
        .from('race_rules_audit_log')
        .select('id, event_title_id, changed_by_name, reason, changes, created_at')
        .eq('event_title_id', eventTitleId)
        .order('created_at', { ascending: false })
        .limit(50),
      db
        .from('race_result_sessions')
        .select('id', { count: 'exact', head: true })
        .eq('event_title_id', eventTitleId)
        .eq('season_year', currentYear)
        .eq('status', 'publie'),
    ]);

    if (error) return { data: [], auditActive: Boolean(publishedCount && publishedCount > 0), error: error.message };
    return {
      auditActive: Boolean(publishedCount && publishedCount > 0),
      data: (data || []).map((row: any) => ({ // eslint-disable-line @typescript-eslint/no-explicit-any
        id: String(row.id),
        event_title_id: String(row.event_title_id),
        changed_by_name: String(row.changed_by_name || 'Inconnu'),
        reason: String(row.reason || ''),
        changes: (row.changes && typeof row.changes === 'object' ? row.changes : {}) as Record<
          string,
          { before: unknown; after: unknown }
        >,
        created_at: String(row.created_at),
      })),
      error: null,
    };
  } catch (err: unknown) {
    return {
      data: [],
      auditActive: false,
      error: err instanceof Error ? err.message : 'Erreur lecture historique.',
    };
  }
}

export async function saveRaceRulesWithAudit(
  input: SaveRaceRulesInput
): Promise<{ success: boolean; error: string | null }> {
  const parsed = saveRaceRulesSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || 'Données invalides.' };
  }

  try {
    const supabase = await createClient();
    const auth = await assertReferentOrAdmin(supabase, null, 'can_edit_race_rules');
    if (!auth.authorized || !auth.user) {
      return { success: false, error: auth.error || 'Accès refusé.' };
    }

    const db = supabase as unknown as LooseDb;
    const currentYear = new Date().getFullYear();
    const [{ data: current, error: cErr }, { count: publishedCount }] = await Promise.all([
      db
        .from('sbc_event_titles')
        .select(
          'registration_mode, championship_rounds, drop_rounds_enabled, drop_rounds_count, points_scale, rules_markdown'
        )
        .eq('id', parsed.data.event_title_id)
        .single(),
      db
        .from('race_result_sessions')
        .select('id', { count: 'exact', head: true })
        .eq('event_title_id', parsed.data.event_title_id)
        .eq('season_year', currentYear)
        .eq('status', 'publie'),
    ]);

    if (cErr || !current) {
      return { success: false, error: cErr?.message || 'Type de course introuvable.' };
    }

    const auditActive = Boolean(publishedCount && publishedCount > 0);
    if (auditActive && parsed.data.reason.trim().length < 3) {
      return {
        success: false,
        error: 'Le motif de la modification est obligatoire (min. 3 caractères).',
      };
    }

    const nextValues: Record<string, unknown> = {
      registration_mode: parsed.data.registration_mode,
      championship_rounds: parsed.data.championship_rounds ?? null,
      drop_rounds_enabled: parsed.data.drop_rounds_enabled,
      drop_rounds_count: parsed.data.drop_rounds_enabled ? parsed.data.drop_rounds_count : 0,
      points_scale: parsed.data.points_scale,
      rules_markdown: parsed.data.rules_markdown,
    };

    const changes: Record<string, { before: unknown; after: unknown }> = {};
    for (const field of AUDITED_FIELDS) {
      const before = current[field] ?? null;
      const after = nextValues[field] ?? null;
      if (JSON.stringify(before) !== JSON.stringify(after)) {
        changes[field] = { before, after };
      }
    }

    if (Object.keys(changes).length === 0) {
      return { success: false, error: 'Aucun changement détecté à enregistrer.' };
    }

    const now = new Date().toISOString();
    const { error: uErr } = await db
      .from('sbc_event_titles')
      .update({ ...nextValues, rules_updated_at: now, updated_at: now })
      .eq('id', parsed.data.event_title_id);

    if (uErr) return { success: false, error: uErr.message };

    if (auditActive) {
      const authorName =
        `${auth.profile?.first_name || ''} ${auth.profile?.last_name || ''}`.trim() ||
        auth.user.email ||
        'Administrateur';

      const { error: aErr } = await db.from('race_rules_audit_log').insert({
        event_title_id: parsed.data.event_title_id,
        changed_by: auth.user.id,
        changed_by_name: authorName,
        reason: parsed.data.reason,
        changes,
      });

      if (aErr) return { success: false, error: `Règlement sauvé, mais erreur audit : ${aErr.message}` };
    }

    revalidatePath('/admin/resultats');
    revalidatePath('/admin');
    revalidatePath('/podium');
    revalidatePath('/');
    return { success: true, error: null };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'Erreur sauvegarde.' };
  }
}
