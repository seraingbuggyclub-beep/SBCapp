import type { MergedCalendarItem } from '@/types/models';

export interface CalendarColorSpec {
  key: string;
  label: string;
  dotColor: string;
  pillClass: string;
}

export const CALENDAR_COLORS: Record<string, CalendarColorSpec> = {
  astro: {
    key: 'astro',
    label: 'Course Club SBC: Astro 1/10',
    dotColor: '#F97316',
    pillClass: 'bg-orange-500/20 text-orange-300 border border-orange-500/45',
  },
  multi: {
    key: 'multi',
    label: 'Course Club SBC: Multi 1/8',
    dotColor: '#EAB308',
    pillClass: 'bg-amber-500/20 text-amber-300 border border-amber-500/45',
  },
  rallye: {
    key: 'rallye',
    label: 'Course Club SBC: Rallye Game 1/10',
    dotColor: '#C86446',
    pillClass: 'bg-[#C86446]/20 text-[#EE9D84] border border-[#C86446]/50',
  },
  crawler: {
    key: 'crawler',
    label: 'Piste réservée (événement Crawler)',
    dotColor: '#06B6D4',
    pillClass: 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/45',
  },
  sbc_default: {
    key: 'sbc_default',
    label: 'Course Club SBC',
    dotColor: '#F97316',
    pillClass: 'bg-orange-500/20 text-orange-300 border border-orange-500/45',
  },
  champ: {
    key: 'champ',
    label: 'Champ. de Belgique / Ext.',
    dotColor: '#EF4444',
    pillClass: 'bg-red-500/20 text-red-300 border border-red-500/45',
  },
  club_event: {
    key: 'club_event',
    label: 'Événement Club',
    dotColor: '#A855F7',
    pillClass: 'bg-purple-500/20 text-purple-300 border border-purple-500/45',
  },
  meeting: {
    key: 'meeting',
    label: 'Réunion / Activité',
    dotColor: '#10B981',
    pillClass: 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/45',
  },
  work: {
    key: 'work',
    label: 'Travaux',
    dotColor: '#FDE047',
    pillClass: 'bg-yellow-400/15 text-yellow-200 border border-yellow-400/40',
  },
  holiday: {
    key: 'holiday',
    label: 'Fériés BE',
    dotColor: '#3B82F6',
    pillClass: 'bg-blue-500/20 text-blue-300 border border-blue-500/40',
  },
};

export function resolveTrackColorKey(trackName?: string | null): string | null {
  if (!trackName) return null;
  const n = trackName.toLowerCase();
  if (n.includes('crawler') || n.includes('scale')) return 'crawler';
  if (n.includes('rallye') || n.includes('vintage') || n.includes('terre')) return 'rallye';
  if (n.includes('1/8') || n.includes('multi')) return 'multi';
  if (n.includes('1/10') || n.includes('astro')) return 'astro';
  return null;
}

export function getCalendarItemColor(
  item: MergedCalendarItem & { track_name?: string | null }
): CalendarColorSpec {
  if (item.source === 'work_session' || item.event_type === 'work_session') {
    return CALENDAR_COLORS.work;
  }
  if (item.source === 'belgian_holiday') {
    return CALENDAR_COLORS.holiday;
  }
  if (item.event_type === 'belgian_championship') {
    return CALENDAR_COLORS.champ;
  }
  if (item.event_type === 'holiday') {
    const trackKey = resolveTrackColorKey(item.track_name);
    if (trackKey === 'crawler') return CALENDAR_COLORS.crawler;
    return CALENDAR_COLORS.club_event;
  }
  if (item.event_type === 'club_meeting') {
    return CALENDAR_COLORS.meeting;
  }
  const trackKey = resolveTrackColorKey(item.track_name);
  if (trackKey && CALENDAR_COLORS[trackKey]) {
    return CALENDAR_COLORS[trackKey];
  }
  return CALENDAR_COLORS.sbc_default;
}

export function getMonthLegendItems(
  items: (MergedCalendarItem & { track_name?: string | null })[]
): CalendarColorSpec[] {
  const seen = new Map<string, CalendarColorSpec>();
  for (const item of items) {
    const spec = getCalendarItemColor(item);
    if (!seen.has(spec.key)) {
      seen.set(spec.key, spec);
    }
  }
  return Array.from(seen.values());
}
