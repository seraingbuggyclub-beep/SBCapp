export interface UpcomingTrackEvent {
  id: string;
  title: string;
  event_date: string;
  track_id: string | null;
}

export interface TrackReservationStatus {
  mode: 'none' | 'notice' | 'reserved';
  eventTitle?: string;
  eventDate?: string;
  formattedDate?: string;
  label?: string;
}

function getBrusselsDateString(now: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Brussels',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(now);
}

function diffDaysYmd(targetYmd: string, baseYmd: string): number {
  const [ty, tm, td] = targetYmd.split('-').map(Number);
  const [by, bm, bd] = baseYmd.split('-').map(Number);
  const targetUtc = Date.UTC(ty, tm - 1, td);
  const baseUtc = Date.UTC(by, bm - 1, bd);
  return Math.round((targetUtc - baseUtc) / 86400000);
}

function formatDayMonth(ymd: string): string {
  const [, m, d] = ymd.split('-');
  return `${d}/${m}`;
}

/**
 * Calcule l'etat dynamique de reservation d'une piste selon les evenements a venir:
 * - J-1 et J0 (delta 0..1) : piste reservee (indisponible)
 * - J-7 a J-2 (delta 2..7) : piste accessible avec notification
 * - Sinon (J+1 ou > J+7) : statut manuel de la piste
 */
export function computeTrackReservationStatus(
  trackId: string,
  upcomingEvents: UpcomingTrackEvent[],
  now: Date = new Date()
): TrackReservationStatus {
  const todayYmd = getBrusselsDateString(now);

  const candidates = upcomingEvents
    .filter((ev) => ev.track_id === trackId && ev.event_date >= todayYmd)
    .map((ev) => ({ ev, delta: diffDaysYmd(ev.event_date, todayYmd) }))
    .filter((x) => x.delta >= 0 && x.delta <= 7)
    .sort((a, b) => a.delta - b.delta);

  if (candidates.length === 0) {
    return { mode: 'none' };
  }

  const nearest = candidates[0];
  const formattedDate = formatDayMonth(nearest.ev.event_date);

  if (nearest.delta <= 1) {
    return {
      mode: 'reserved',
      eventTitle: nearest.ev.title,
      eventDate: nearest.ev.event_date,
      formattedDate,
      label: `Réservée pour : ${nearest.ev.title}`,
    };
  }

  return {
    mode: 'notice',
    eventTitle: nearest.ev.title,
    eventDate: nearest.ev.event_date,
    formattedDate,
    label: `Piste réservée le ${formattedDate}`,
  };
}
