'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { assertReferentOrAdmin } from '@/lib/auth/assert-role';
import { registrationModeSchema } from '@/modules/events/schemas/event-params.schema';

type LooseDb = {
  from: (table: string) => any; // eslint-disable-line @typescript-eslint/no-explicit-any
};

export const saveRaceRulesSchema = z.object({
  event_title_id: z.string().uuid('Type de course invalide.'),
  registration_mode: registrationModeSchema,
  championship_rounds: z.number().int().min(1).max(50).nullable().optional(),
  drop_rounds_enabled: z.boolean(),
  drop_rounds_count: z.number().int().min(0).max(20),
  points_scale: z
    .array(z.number().finite('Point invalide.').min(0, 'Point négatif interdit.'))
    .max(100, 'Maximum 100 positions.'),
  rules_markdown: z.string().max(20000, 'Règlement trop long (max. 20 000 car.).'),
  reason: z
    .string()
    .trim()
    .min(3, 'Le motif de la modification est obligatoire (min. 3 caractères).')
    .max(300, 'Motif trop long (max. 300 caractères).'),
});

export type SaveRaceRulesInput = z.infer<typeof saveRaceRulesSchema>;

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
): Promise<{ data: RaceRulesAuditEntry[]; error: string | null }> {
  if (!z.string().uuid().safeParse(eventTitleId).success) {
    return { data: [], error: 'Identifiant invalide.' };
  }

  try {
    const supabase = await createClient();
    const auth = await assertReferentOrAdmin(supabase, null, 'can_edit_race_rules');
    if (!auth.authorized) return { data: [], error: auth.error };

    const db = supabase as unknown as LooseDb;
    const { data, error } = await db
      .from('race_rules_audit_log')
      .select('id, event_title_id, changed_by_name, reason, changes, created_at')
      .eq('event_title_id', eventTitleId)
      .order('created_at', { ascending: false })
      .limit(50);

    if (error) return { data: [], error: error.message };
    return {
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
    return { data: [], error: err instanceof Error ? err.message : 'Erreur lecture historique.' };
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
    const { data: current, error: cErr } = await db
      .from('sbc_event_titles')
      .select(
        'registration_mode, championship_rounds, drop_rounds_enabled, drop_rounds_count, points_scale, rules_markdown'
      )
      .eq('id', parsed.data.event_title_id)
      .single();

    if (cErr || !current) {
      return { success: false, error: cErr?.message || 'Type de course introuvable.' };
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

    revalidatePath('/admin/resultats');
    revalidatePath('/admin');
    revalidatePath('/podium');
    revalidatePath('/');
    return { success: true, error: null };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'Erreur sauvegarde.' };
  }
}
