'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { assertReferentOrAdmin } from '@/lib/auth/assert-role';
import {
  RaceFinalGroupInput,
  ResultStatus,
  SaveRaceResultSessionInput,
  saveRaceResultSessionSchema,
} from '../schemas/podium.schema';
import { computeDayOverallResults } from '../utils/standings';
import { DEFAULT_POINTS_SCALE } from '../utils/default-rules';

type LooseDb = {
  from: (table: string) => any; // eslint-disable-line @typescript-eslint/no-explicit-any
};

export interface ResultsEventOption {
  id: string;
  title: string;
  event_date: string;
  season_year: number;
  categories: string[];
}

export interface ResultsTitleOption {
  id: string;
  name: string;
  registration_mode: 'solo' | 'equipe';
  points_scale: number[];
}

export interface ResultsMemberOption {
  id: string;
  full_name: string;
}

export async function getResultsAdminContext(): Promise<{
  events: ResultsEventOption[];
  titles: ResultsTitleOption[];
  members: ResultsMemberOption[];
  error: string | null;
}> {
  try {
    const supabase = await createClient();
    const auth = await assertReferentOrAdmin(supabase, null, 'can_manage_race_results');
    if (!auth.authorized) {
      return { events: [], titles: [], members: [], error: auth.error };
    }

    const db = supabase as unknown as LooseDb;
    const [eventsRes, titlesRes, membersRes] = await Promise.all([
      db
        .from('sbc_events')
        .select('id, title, event_date, categories, status')
        .neq('status', 'draft')
        .order('event_date', { ascending: true })
        .limit(80),
      db
        .from('sbc_event_titles')
        .select('id, name, registration_mode, points_scale')
        .eq('is_active', true)
        .order('display_order', { ascending: true }),
      db
        .from('sbc_members')
        .select('id, first_name, last_name')
        .order('last_name', { ascending: true }),
    ]);

    const firstErr = eventsRes.error || titlesRes.error || membersRes.error;
    if (firstErr) {
      return { events: [], titles: [], members: [], error: firstErr.message };
    }

    const events: ResultsEventOption[] = (eventsRes.data || []).map((e: any) => { // eslint-disable-line @typescript-eslint/no-explicit-any
      const dateStr = String(e.event_date || '');
      const year = Number(dateStr.slice(0, 4)) || new Date().getFullYear();
      const rawCats = Array.isArray(e.categories) ? e.categories : [];
      const categories = rawCats
        .map((c: any) => (typeof c === 'string' ? c : String(c?.name || ''))) // eslint-disable-line @typescript-eslint/no-explicit-any
        .filter(Boolean);
      return {
        id: String(e.id),
        title: String(e.title || 'Course'),
        event_date: dateStr,
        season_year: year,
        categories: categories.length > 0 ? categories : ['Général'],
      };
    });

    const titles: ResultsTitleOption[] = (titlesRes.data || []).map((t: any) => ({ // eslint-disable-line @typescript-eslint/no-explicit-any
      id: String(t.id),
      name: String(t.name),
      registration_mode: t.registration_mode === 'equipe' ? 'equipe' : 'solo',
      points_scale: Array.isArray(t.points_scale)
        ? t.points_scale.map((n: unknown) => Number(n)).filter((n: number) => Number.isFinite(n) && n >= 0)
        : [...DEFAULT_POINTS_SCALE],
    }));

    const members: ResultsMemberOption[] = (membersRes.data || [])
      .map((m: any) => ({ // eslint-disable-line @typescript-eslint/no-explicit-any
        id: String(m.id),
        full_name: `${m.first_name || ''} ${m.last_name || ''}`.trim(),
      }))
      .filter((m: ResultsMemberOption) => m.full_name.length > 0);

    return { events, titles, members, error: null };
  } catch (err: unknown) {
    return {
      events: [],
      titles: [],
      members: [],
      error: err instanceof Error ? err.message : 'Erreur chargement contexte résultats.',
    };
  }
}

export async function getResultSessionForEvent(
  eventId: string,
  categoryName: string
): Promise<{
  session: {
    id: string;
    event_title_id: string | null;
    status: ResultStatus;
    groups: RaceFinalGroupInput[];
  } | null;
  error: string | null;
}> {
  try {
    const supabase = await createClient();
    const auth = await assertReferentOrAdmin(supabase, null, 'can_manage_race_results');
    if (!auth.authorized) return { session: null, error: auth.error };

    const db = supabase as unknown as LooseDb;
    const { data: sess, error: sErr } = await db
      .from('race_result_sessions')
      .select('id, event_title_id, status')
      .eq('event_id', eventId)
      .eq('category_name', categoryName)
      .maybeSingle();

    if (sErr) return { session: null, error: sErr.message };
    if (!sess) return { session: null, error: null };

    const [{ data: groups }, { data: entries }] = await Promise.all([
      db.from('race_final_groups').select('id, label, group_order').eq('session_id', sess.id).order('group_order', { ascending: true }),
      db.from('race_result_entries').select('id, group_id, position_in_group, entry_type, member_id, team_id, display_name, best_lap, source_note').eq('session_id', sess.id).order('position_in_group', { ascending: true }),
    ]);

    const entriesByGroup = new Map<string, any[]>(); // eslint-disable-line @typescript-eslint/no-explicit-any
    for (const entry of entries || []) {
      const list = entriesByGroup.get(entry.group_id) || [];
      list.push(entry);
      entriesByGroup.set(entry.group_id, list);
    }

    return {
      session: {
        id: String(sess.id),
        event_title_id: sess.event_title_id ? String(sess.event_title_id) : null,
        status: sess.status === 'publie' ? 'publie' : 'brouillon',
        groups: (groups || []).map((g: any) => ({ // eslint-disable-line @typescript-eslint/no-explicit-any
          id: String(g.id),
          label: String(g.label),
          group_order: Number(g.group_order),
          entries: (entriesByGroup.get(g.id) || []).map((e: any, idx: number) => ({ // eslint-disable-line @typescript-eslint/no-explicit-any
            id: String(e.id),
            position_in_group: idx + 1,
            entry_type: e.entry_type === 'equipe' ? 'equipe' : 'solo',
            member_id: e.member_id ? String(e.member_id) : null,
            team_id: e.team_id ? String(e.team_id) : null,
            display_name: String(e.display_name || ''),
            best_lap: e.best_lap ? String(e.best_lap) : null,
            source_note: e.source_note ? String(e.source_note) : null,
          })),
        })),
      },
      error: null,
    };
  } catch (err: unknown) {
    return { session: null, error: err instanceof Error ? err.message : 'Erreur lecture session.' };
  }
}

export async function saveRaceResultSession(
  input: SaveRaceResultSessionInput
): Promise<{ success: boolean; sessionId?: string; error: string | null }> {
  const parsed = saveRaceResultSessionSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || 'Données invalides.' };
  }

  try {
    const supabase = await createClient();
    const auth = await assertReferentOrAdmin(supabase, null, 'can_manage_race_results');
    if (!auth.authorized || !auth.user) {
      return { success: false, error: auth.error || 'Accès refusé.' };
    }

    const db = supabase as unknown as LooseDb;
    let pointsScale = [...DEFAULT_POINTS_SCALE];
    if (parsed.data.event_title_id) {
      const { data: tRow } = await db
        .from('sbc_event_titles')
        .select('points_scale')
        .eq('id', parsed.data.event_title_id)
        .maybeSingle();
      if (tRow && Array.isArray(tRow.points_scale)) {
        pointsScale = tRow.points_scale.map((n: unknown) => Number(n)).filter((n: number) => Number.isFinite(n) && n >= 0);
      }
    }

    const now = new Date().toISOString();
    const { data: sess, error: sessErr } = await db
      .from('race_result_sessions')
      .upsert(
        {
          ...(parsed.data.session_id ? { id: parsed.data.session_id } : {}),
          event_id: parsed.data.event_id,
          event_title_id: parsed.data.event_title_id ?? null,
          season_year: parsed.data.season_year,
          category_name: parsed.data.category_name,
          status: parsed.data.status,
          published_at: parsed.data.status === 'publie' ? now : null,
          updated_by: auth.user.id,
          updated_at: now,
        },
        { onConflict: 'event_id,category_name' }
      )
      .select('id')
      .single();

    if (sessErr || !sess) return { success: false, error: sessErr?.message || 'Erreur session.' };
    const sessionId = String(sess.id);

    // Remplacement atomique des finales et entrées
    await db.from('race_final_groups').delete().eq('session_id', sessionId);

    const sortedGroups = [...parsed.data.groups].sort((a, b) => a.group_order - b.group_order);
    const { data: insertedGroups, error: gErr } = await db
      .from('race_final_groups')
      .insert(sortedGroups.map((g, idx) => ({ session_id: sessionId, label: g.label, group_order: idx + 1 })))
      .select('id, group_order');

    if (gErr || !insertedGroups) return { success: false, error: gErr?.message || 'Erreur finales.' };

    const groupIdByOrder = new Map<number, string>();
    for (const g of insertedGroups) groupIdByOrder.set(Number(g.group_order), String(g.id));

    const computed = computeDayOverallResults(
      sortedGroups.map((g, idx) => ({ ...g, group_order: idx + 1 })),
      pointsScale
    );

    if (computed.length > 0) {
      const { error: eErr } = await db.from('race_result_entries').insert(
        computed.map((row) => ({
          session_id: sessionId,
          group_id: groupIdByOrder.get(row.group_order),
          position_in_group: row.position_in_group,
          overall_position: row.overall_position,
          points_awarded: row.points_awarded,
          entry_type: row.entry_type,
          member_id: row.member_id,
          team_id: row.team_id,
          display_name: row.display_name,
          best_lap: row.best_lap,
          source_note: row.source_note,
        }))
      );
      if (eErr) return { success: false, error: eErr.message };
    }

    revalidatePath('/podium');
    revalidatePath('/');
    revalidatePath('/admin/resultats');
    return { success: true, sessionId, error: null };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'Erreur sauvegarde résultats.' };
  }
}
