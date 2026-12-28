import type {
  ComputedResultRow,
  RaceFinalGroupInput,
} from '../schemas/podium.schema';
import { getPointsForPosition } from './default-rules';

/**
 * Enchaîne les finales par `group_order` selon leur nombre réel de participants
 * (ex. 8 en A donc le 1er de B est 9e au général) et attribue les points.
 */
export function computeDayOverallResults(
  groups: RaceFinalGroupInput[],
  pointsScale: number[]
): ComputedResultRow[] {
  const sortedGroups = [...groups].sort((a, b) => a.group_order - b.group_order);
  const results: ComputedResultRow[] = [];
  let cursor = 1;

  for (const group of sortedGroups) {
    const sortedEntries = [...group.entries].sort(
      (a, b) => a.position_in_group - b.position_in_group
    );
    sortedEntries.forEach((entry, idx) => {
      const overallPosition = cursor++;
      results.push({
        group_label: group.label.trim(),
        group_order: group.group_order,
        position_in_group: idx + 1,
        overall_position: overallPosition,
        points_awarded: getPointsForPosition(overallPosition, pointsScale),
        entry_type: entry.entry_type,
        member_id: entry.member_id ?? null,
        team_id: entry.team_id ?? null,
        display_name: entry.display_name.trim(),
        best_lap: entry.best_lap?.trim() || null,
        source_note: entry.source_note ?? null,
      });
    });
  }

  return results;
}

export interface SeasonRaceInput {
  session_id: string;
  event_id: string;
  event_date: string;
  season_year: number;
  entries: Array<{
    participant_key: string;
    display_name: string;
    entry_type: 'solo' | 'equipe';
    overall_position: number;
    points_awarded: number;
  }>;
}

export interface SeasonStandingRow {
  participant_key: string;
  display_name: string;
  entry_type: 'solo' | 'equipe';
  round_points: Array<{ event_id: string; points: number; position: number | null; dropped: boolean }>;
  total_points: number;
  raw_points: number;
  wins: number;
  last_round_position: number | null;
  rank: number;
}

export function normalizeParticipantKey(
  displayName: string,
  memberId?: string | null,
  teamId?: string | null
): string {
  if (teamId) return `team:${teamId}`;
  if (memberId) return `member:${memberId}`;
  return `name:${displayName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()}`;
}

/**
 * Calcule le classement général saison filtré par `seasonYear` avec :
 * - manche(s) flottante(s) (retrait des pires scores ou absences si activé),
 * - départage : (1) points retenus, (2) victoires, (3) meilleure place à la dernière manche.
 */
export function computeSeasonStandings(
  races: SeasonRaceInput[],
  options: {
    seasonYear: number;
    dropRoundsEnabled: boolean;
    dropRoundsCount: number;
  }
): SeasonStandingRow[] {
  const seasonRaces = races
    .filter((r) => r.season_year === options.seasonYear)
    .sort((a, b) => a.event_date.localeCompare(b.event_date));

  if (seasonRaces.length === 0) return [];

  const participantMap = new Map<
    string,
    { display_name: string; entry_type: 'solo' | 'equipe'; byEvent: Map<string, { points: number; position: number }> }
  >();

  for (const race of seasonRaces) {
    for (const entry of race.entries) {
      if (!participantMap.has(entry.participant_key)) {
        participantMap.set(entry.participant_key, {
          display_name: entry.display_name,
          entry_type: entry.entry_type,
          byEvent: new Map(),
        });
      }
      participantMap.get(entry.participant_key)!.byEvent.set(race.event_id, {
        points: entry.points_awarded,
        position: entry.overall_position,
      });
    }
  }

  const dropCount = options.dropRoundsEnabled
    ? Math.max(0, Math.min(options.dropRoundsCount, Math.max(0, seasonRaces.length - 1)))
    : 0;
  const lastEventId = seasonRaces[seasonRaces.length - 1].event_id;

  const rows: SeasonStandingRow[] = [];
  for (const [key, data] of participantMap.entries()) {
    const scores = seasonRaces.map((r) => {
      const hit = data.byEvent.get(r.event_id);
      return {
        event_id: r.event_id,
        points: hit ? hit.points : 0,
        position: hit ? hit.position : null,
        dropped: false,
      };
    });

    if (dropCount > 0) {
      const indices = scores
        .map((s, idx) => ({ idx, points: s.points }))
        .sort((a, b) => a.points - b.points);
      for (let i = 0; i < dropCount; i++) {
        scores[indices[i].idx].dropped = true;
      }
    }

    const rawPoints = scores.reduce((sum, s) => sum + s.points, 0);
    const totalPoints = scores.filter((s) => !s.dropped).reduce((sum, s) => sum + s.points, 0);
    const wins = scores.filter((s) => s.position === 1).length;
    const lastRoundPosition = data.byEvent.get(lastEventId)?.position ?? null;

    rows.push({
      participant_key: key,
      display_name: data.display_name,
      entry_type: data.entry_type,
      round_points: scores,
      total_points: totalPoints,
      raw_points: rawPoints,
      wins,
      last_round_position: lastRoundPosition,
      rank: 0,
    });
  }

  rows.sort((a, b) => {
    if (b.total_points !== a.total_points) return b.total_points - a.total_points;
    if (b.wins !== a.wins) return b.wins - a.wins;
    const posA = a.last_round_position ?? Number.MAX_SAFE_INTEGER;
    const posB = b.last_round_position ?? Number.MAX_SAFE_INTEGER;
    if (posA !== posB) return posA - posB;
    return a.display_name.localeCompare(b.display_name, 'fr');
  });

  rows.forEach((row, idx) => {
    row.rank = idx + 1;
  });

  return rows;
}
