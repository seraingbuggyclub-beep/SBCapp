'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { assertAdmin, assertReferentOrAdmin } from '@/lib/auth/assert-role';
import {
  eventTitleParamSchema,
  EventTitleParamRow,
  RegistrationMode,
} from './schemas/event-params.schema';
import { DEFAULT_POINTS_SCALE } from '@/modules/podium/utils/default-rules';

type LooseDb = {
  from: (table: string) => any; // eslint-disable-line @typescript-eslint/no-explicit-any
};

function parsePointsScale(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [...DEFAULT_POINTS_SCALE];
  const nums = raw.map((v) => Number(v)).filter((n) => Number.isFinite(n) && n >= 0);
  return nums.length > 0 ? nums : [...DEFAULT_POINTS_SCALE];
}

export async function getEventTitleParams(): Promise<{
  data: EventTitleParamRow[];
  error: string | null;
}> {
  try {
    const supabase = await createClient();
    const db = supabase as unknown as LooseDb;
    const { data, error } = await db
      .from('sbc_event_titles')
      .select(
        'id, name, event_type, has_round, display_order, is_active, registration_mode, championship_rounds, drop_rounds_enabled, drop_rounds_count, points_scale, rules_markdown, rules_updated_at'
      )
      .eq('is_active', true)
      .order('display_order', { ascending: true })
      .order('name', { ascending: true });

    if (error) return { data: [], error: error.message };
    return {
      data: (data || []).map((r: any) => ({ // eslint-disable-line @typescript-eslint/no-explicit-any
        id: String(r.id),
        name: String(r.name),
        event_type: r.event_type || null,
        has_round: Boolean(r.has_round),
        display_order: Number(r.display_order || 0),
        is_active: Boolean(r.is_active ?? true),
        registration_mode: (r.registration_mode === 'equipe' ? 'equipe' : 'solo') as RegistrationMode,
        championship_rounds:
          r.championship_rounds !== null && r.championship_rounds !== undefined
            ? Number(r.championship_rounds)
            : null,
        drop_rounds_enabled: Boolean(r.drop_rounds_enabled),
        drop_rounds_count: Number(r.drop_rounds_count || 0),
        points_scale: parsePointsScale(r.points_scale),
        rules_markdown: String(r.rules_markdown || ''),
        rules_updated_at: r.rules_updated_at ? String(r.rules_updated_at) : null,
      })),
      error: null,
    };
  } catch (err: unknown) {
    return { data: [], error: err instanceof Error ? err.message : 'Erreur lecture modèles titres.' };
  }
}

export async function upsertEventTitleParam(input: {
  id?: string;
  name: string;
  event_type?: 'sbc_race' | 'belgian_championship' | 'holiday' | 'club_meeting' | null;
  has_round?: boolean;
  display_order?: number;
  registration_mode?: RegistrationMode;
  championship_rounds?: number | null;
  drop_rounds_enabled?: boolean;
  drop_rounds_count?: number;
  points_scale?: number[];
  rules_markdown?: string;
}): Promise<{ success: boolean; error: string | null }> {
  const parsed = eventTitleParamSchema.safeParse({
    ...input,
    event_type: input.event_type || null,
    has_round: Boolean(input.has_round),
    registration_mode: input.registration_mode || 'solo',
    championship_rounds: input.championship_rounds ?? null,
    drop_rounds_enabled: Boolean(input.drop_rounds_enabled),
    drop_rounds_count: Number(input.drop_rounds_count || 0),
    points_scale: input.points_scale ?? DEFAULT_POINTS_SCALE,
    rules_markdown: input.rules_markdown ?? '',
  });
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || 'Données invalides.' };
  }
  try {
    const supabase = await createClient();
    const auth = parsed.data.id
      ? await assertReferentOrAdmin(supabase, null, 'can_edit_race_rules')
      : await assertAdmin(supabase);
    if (!auth.authorized) return { success: false, error: auth.error };

    const now = new Date().toISOString();
    const db = supabase as unknown as LooseDb;
    const payload = {
      name: parsed.data.name,
      event_type: parsed.data.event_type ?? null,
      has_round: parsed.data.has_round,
      display_order: parsed.data.display_order,
      registration_mode: parsed.data.registration_mode,
      championship_rounds: parsed.data.championship_rounds ?? null,
      drop_rounds_enabled: parsed.data.drop_rounds_enabled,
      drop_rounds_count: parsed.data.drop_rounds_enabled ? parsed.data.drop_rounds_count : 0,
      points_scale: parsed.data.points_scale,
      rules_markdown: parsed.data.rules_markdown,
      rules_updated_at: now,
      updated_at: now,
    };

    const { error } = parsed.data.id
      ? await db.from('sbc_event_titles').update(payload).eq('id', parsed.data.id)
      : await db.from('sbc_event_titles').insert(payload);

    if (error) return { success: false, error: error.message };
    revalidatePath('/admin');
    revalidatePath('/admin/events');
    return { success: true, error: null };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'Erreur sauvegarde modèle.' };
  }
}

export async function deleteEventTitleParam(
  id: string
): Promise<{ success: boolean; error: string | null }> {
  try {
    const supabase = await createClient();
    const auth = await assertAdmin(supabase);
    if (!auth.authorized) return { success: false, error: auth.error };

    const db = supabase as unknown as LooseDb;
    const { error } = await db.from('sbc_event_titles').delete().eq('id', id);
    if (error) return { success: false, error: error.message };
    revalidatePath('/admin');
    revalidatePath('/admin/events');
    return { success: true, error: null };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'Erreur suppression modèle.' };
  }
}
