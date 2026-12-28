'use server';

import { createClient } from '@/lib/supabase/server';
import {
  computeSeasonStandings,
  normalizeParticipantKey,
  SeasonRaceInput,
  SeasonStandingRow,
} from '../utils/standings';

type LooseDb = {
  from: (table: string) => any; // eslint-disable-line @typescript-eslint/no-explicit-any
};

export interface PublicRaceEntry {
  group_label: string;
  group_order: number;
  position_in_group: number;
  overall_position: number;
  points_awarded: number;
  entry_type: 'solo' | 'equipe';
  display_name: string;
  best_lap: string | null;
  participant_key: string;
}

export interface PublicRaceSession {
  id: string;
  event_id: string;
  event_title: string;
  event_date: string;
  event_title_id: string | null;
  season_year: number;
  category_name: string;
  published_at: string | null;
  entries: PublicRaceEntry[];
}

export interface PublicEventTypeInfo {
  id: string;
  name: string;
  registration_mode: 'solo' | 'equipe';
  championship_rounds: number | null;
  drop_rounds_enabled: boolean;
  drop_rounds_count: number;
  rules_markdown: string;
  rules_updated_at: string | null;
}

export interface PublicStandingSlide {
  key: string;
  label: string;
  subtitle: string;
  top3: Array<{ rank: number; display_name: string; value_label: string }>;
}

export interface PublicPodiumDataset {
  sessions: PublicRaceSession[];
  eventTypes: PublicEventTypeInfo[];
  seasons: number[];
}

/**
 * Charge exclusivement les résultats publiés (status = 'publie') et des champs
 * publics conformes au RGPD (zéro email, téléphone ou numéro de licence).
 */
export async function getPublicPodiumData(): Promise<PublicPodiumDataset> {
  try {
    const supabase = await createClient();
    const db = supabase as unknown as LooseDb;

    const [sessionsRes, titlesRes] = await Promise.all([
      db
        .from('race_result_sessions')
        .select(
          'id, event_id, event_title_id, season_year, category_name, published_at, sbc_events(title, event_date)'
        )
        .eq('status', 'publie')
        .order('season_year', { ascending: false })
        .order('published_at', { ascending: false }),
      db
        .from('sbc_event_titles')
        .select(
          'id, name, registration_mode, championship_rounds, drop_rounds_enabled, drop_rounds_count, rules_markdown, rules_updated_at'
        )
        .eq('is_active', true)
        .order('display_order', { ascending: true }),
    ]);

    const rawSessions = sessionsRes.data || [];
    const sessionIds = rawSessions.map((s: any) => String(s.id)); // eslint-disable-line @typescript-eslint/no-explicit-any

    let rawGroups: any[] = []; // eslint-disable-line @typescript-eslint/no-explicit-any
    let rawEntries: any[] = []; // eslint-disable-line @typescript-eslint/no-explicit-any

    if (sessionIds.length > 0) {
      const [gRes, eRes] = await Promise.all([
        db
          .from('race_final_groups')
          .select('id, session_id, label, group_order')
          .in('session_id', sessionIds),
        db
          .from('race_result_entries')
          .select(
            'session_id, group_id, position_in_group, overall_position, points_awarded, entry_type, member_id, team_id, display_name, best_lap'
          )
          .in('session_id', sessionIds)
          .order('overall_position', { ascending: true }),
      ]);
      rawGroups = gRes.data || [];
      rawEntries = eRes.data || [];
    }

    const groupMap = new Map<string, { label: string; group_order: number }>();
    for (const g of rawGroups) {
      groupMap.set(String(g.id), {
        label: String(g.label),
        group_order: Number(g.group_order),
      });
    }

    const entriesBySession = new Map<string, PublicRaceEntry[]>();
    for (const e of rawEntries) {
      const grp = groupMap.get(String(e.group_id)) || { label: 'A', group_order: 1 };
      const sid = String(e.session_id);
      const list = entriesBySession.get(sid) || [];
      list.push({
        group_label: grp.label,
        group_order: grp.group_order,
        position_in_group: Number(e.position_in_group),
        overall_position: Number(e.overall_position),
        points_awarded: Number(e.points_awarded || 0),
        entry_type: e.entry_type === 'equipe' ? 'equipe' : 'solo',
        display_name: String(e.display_name || ''),
        best_lap: e.best_lap ? String(e.best_lap) : null,
        participant_key: normalizeParticipantKey(
          String(e.display_name || ''),
          e.member_id ? String(e.member_id) : null,
          e.team_id ? String(e.team_id) : null
        ),
      });
      entriesBySession.set(sid, list);
    }

    const sessions: PublicRaceSession[] = rawSessions.map((s: any) => { // eslint-disable-line @typescript-eslint/no-explicit-any
      const ev = s.sbc_events || {};
      const evDate = String(ev.event_date || '');
      return {
        id: String(s.id),
        event_id: String(s.event_id),
        event_title: String(ev.title || 'Course'),
        event_date: evDate,
        event_title_id: s.event_title_id ? String(s.event_title_id) : null,
        season_year: Number(s.season_year) || Number(evDate.slice(0, 4)) || new Date().getFullYear(),
        category_name: String(s.category_name),
        published_at: s.published_at ? String(s.published_at) : null,
        entries: entriesBySession.get(String(s.id)) || [],
      };
    });

    sessions.sort((a, b) => b.event_date.localeCompare(a.event_date));

    const eventTypes: PublicEventTypeInfo[] = (titlesRes.data || []).map((t: any) => ({ // eslint-disable-line @typescript-eslint/no-explicit-any
      id: String(t.id),
      name: String(t.name),
      registration_mode: t.registration_mode === 'equipe' ? 'equipe' : 'solo',
      championship_rounds:
        t.championship_rounds !== null && t.championship_rounds !== undefined
          ? Number(t.championship_rounds)
          : null,
      drop_rounds_enabled: Boolean(t.drop_rounds_enabled),
      drop_rounds_count: Number(t.drop_rounds_count || 0),
      rules_markdown: String(t.rules_markdown || ''),
      rules_updated_at: t.rules_updated_at ? String(t.rules_updated_at) : null,
    }));

    const seasons = Array.from(new Set(sessions.map((s) => s.season_year))).sort((a, b) => b - a);
    return { sessions, eventTypes, seasons };
  } catch {
    return { sessions: [], eventTypes: [], seasons: [] };
  }
}

export async function getHomePodiumSlides(): Promise<PublicStandingSlide[]> {
  const { sessions, eventTypes } = await getPublicPodiumData();
  if (sessions.length === 0) return [];

  const slides: PublicStandingSlide[] = [];
  const typeMap = new Map(eventTypes.map((t) => [t.id, t]));

  // Dernières courses publiées (Top 3)
  for (const s of sessions.slice(0, 4)) {
    const top3 = s.entries.slice(0, 3);
    if (top3.length === 0) continue;
    slides.push({
      key: `race:${s.id}`,
      label: `${s.event_title} - ${s.category_name}`,
      subtitle: `${s.event_date} | Résultat de la course`,
      top3: top3.map((e) => ({
        rank: e.overall_position,
        display_name: e.display_name,
        value_label: `${e.points_awarded} pts`,
      })),
    });
  }

  // Classements généraux non vides par saison + type + catégorie
  const groupKeys = new Set<string>();
  for (const s of sessions) {
    if (!s.event_title_id) continue;
    groupKeys.add(`${s.season_year}|${s.event_title_id}|${s.category_name}`);
  }

  for (const gk of Array.from(groupKeys).slice(0, 4)) {
    const [yearStr, typeId, cat] = gk.split('|');
    const seasonYear = Number(yearStr);
    const info = typeMap.get(typeId);
    const matching = sessions.filter(
      (s) => s.season_year === seasonYear && s.event_title_id === typeId && s.category_name === cat
    );
    const raceInputs: SeasonRaceInput[] = matching.map((m) => ({
      session_id: m.id,
      event_id: m.event_id,
      event_date: m.event_date,
      season_year: m.season_year,
      entries: m.entries,
    }));
    const standings: SeasonStandingRow[] = computeSeasonStandings(raceInputs, {
      seasonYear,
      dropRoundsEnabled: Boolean(info?.drop_rounds_enabled),
      dropRoundsCount: Number(info?.drop_rounds_count || 0),
    });
    if (standings.length === 0) continue;
    slides.push({
      key: `gen:${gk}`,
      label: `${info?.name || 'Championnat'} - ${cat}`,
      subtitle: `Classement général ${seasonYear} (${matching.length} manche${matching.length > 1 ? 's' : ''})`,
      top3: standings.slice(0, 3).map((r) => ({
        rank: r.rank,
        display_name: r.display_name,
        value_label: `${r.total_points} pts`,
      })),
    });
  }

  return slides;
}
