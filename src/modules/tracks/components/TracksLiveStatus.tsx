'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { TrackItem } from '@/types/models';
import { getTracks } from '../actions';
import { getUpcomingTrackReservations } from '@/modules/events/params-actions';
import { computeTrackReservationStatus, UpcomingTrackEvent } from '../utils/track-reservation';
import WeatherWidget from './WeatherWidget';
import { AlertTriangle, CheckCircle2, Activity, Clock, Wrench, CalendarClock, CalendarX2 } from 'lucide-react';

interface TracksLiveStatusProps {
  initialTracks?: TrackItem[];
  initialUpcomingEvents?: UpcomingTrackEvent[];
  title?: string;
  hideWeather?: boolean;
}

function getReopeningInfo(dateStr?: string | null) {
  if (!dateStr) return null;
  try {
    const target = new Date(dateStr);
    const now = new Date();
    const diffMs = target.getTime() - now.getTime();
    const diffMins = Math.round(diffMs / 60000);

    const timeString = target.toLocaleTimeString('fr-BE', { hour: '2-digit', minute: '2-digit' });
    const isToday = target.toDateString() === now.toDateString();
    const dateLabel = isToday ? '' : ` le ${target.toLocaleDateString('fr-BE', { day: '2-digit', month: '2-digit' })}`;

    let relative = '';
    if (diffMins > 0) {
      if (diffMins < 60) {
        relative = ` (dans ${diffMins} min)`;
      } else {
        const hours = Math.floor(diffMins / 60);
        const remainingMins = diffMins % 60;
        relative = remainingMins > 0 ? ` (~${hours}h${remainingMins < 10 ? '0' : ''}${remainingMins})` : ` (~${hours}h)`;
      }
    }

    return {
      text: `Réouverture prévue vers ${timeString}${dateLabel}`,
      relative,
    };
  } catch {
    return null;
  }
}

export default function TracksLiveStatus({
  initialTracks,
  initialUpcomingEvents,
  title = 'Direct Circuit & Météo SBC',
  hideWeather = false,
}: TracksLiveStatusProps) {
  const hasInitialTracks = Boolean(initialTracks && initialTracks.length > 0);
  const [tracks, setTracks] = useState<TrackItem[]>(initialTracks || []);
  const [upcomingEvents, setUpcomingEvents] = useState<UpcomingTrackEvent[]>(
    initialUpcomingEvents || []
  );
  const [loading, setLoading] = useState(!hasInitialTracks);

  const fetchTracks = useCallback(async () => {
    const [res, evRes] = await Promise.all([
      getTracks(),
      getUpcomingTrackReservations(),
    ]);
    if (res.data) {
      setTracks(res.data);
    }
    setUpcomingEvents(evRes.events || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!hasInitialTracks) {
      fetchTracks();
    }
    // Rafraîchissement périodique toutes les 60 secondes
    const interval = setInterval(fetchTracks, 60000);
    return () => clearInterval(interval);
  }, [hasInitialTracks, fetchTracks]);

  return (
    <div className="w-full space-y-4">
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#353535] pb-3 min-w-0">
        <div className="flex items-center gap-2 min-w-0">
          <Activity className="w-5 h-5 text-primary animate-pulse shrink-0" />
          <h2 className="font-anybody font-black text-lg md:text-xl uppercase tracking-tight sport-skew text-white break-words min-w-0">
            {title}
          </h2>
        </div>
        <span className="text-[11px] font-mono text-foreground/50 break-words">
          Mise à jour en temps réel par les commissaires de piste
        </span>
      </div>

      {/* Étage 1 : Bandeau Météo pleine largeur */}
      {!hideWeather && (
        <div className="w-full">
          <WeatherWidget />
        </div>
      )}

      {/* Étage 2 : Grille uniforme des pistes */}
      <div className="w-full flex flex-wrap justify-center gap-4 items-stretch">
        {loading && tracks.length === 0 ? (
          <div className="w-full p-8 text-center border border-[#353535] rounded-xl bg-surface/50 text-xs font-mono text-foreground/40 animate-pulse">
            Chargement des statuts de piste...
          </div>
        ) : (
          tracks.map((track) => {
            const reservation = track.id
              ? computeTrackReservationStatus(track.id, upcomingEvents)
              : { mode: 'none' as const };
            const isReserved = reservation.mode === 'reserved';
            const isOpen = isReserved ? false : track.is_open;
            const reopeningInfo = !isOpen && !isReserved ? getReopeningInfo(track.reopening_at) : null;
            const isIndefinite = !isOpen && !isReserved && track.closure_type === 'INDEFINITE_WORKS';
            const displayMessage = track.status_message || track.closure_reason;

            return (
              <div
                key={track.id || track.name}
                className={`relative w-full md:w-[calc(50%-0.5rem)] lg:w-[calc(33.333%-0.7rem)] rounded-xl p-3.5 border transition-all duration-300 min-h-[125px] flex flex-col justify-between overflow-hidden shadow-[3px_3px_0px_#000] ${isReserved
                    ? 'bg-cyan-950/20 border-cyan-500/45 hover:border-cyan-400/75'
                    : isOpen
                      ? 'bg-surface/80 border-green-500/30 hover:border-green-500/60'
                      : isIndefinite
                        ? 'bg-amber-950/20 border-amber-500/40 hover:border-amber-500/70'
                        : 'bg-red-950/20 border-red-500/40 hover:border-red-500/70'
                  }`}
              >
                {/* Background glow when open/closed */}
                <div
                  className={`absolute -top-10 -right-10 w-24 h-24 rounded-full blur-2xl pointer-events-none ${isReserved ? 'bg-cyan-500/15' : isOpen ? 'bg-green-500/10' : isIndefinite ? 'bg-amber-500/15' : 'bg-red-500/15'
                    }`}
                />

                {/* Top: Track Name & Status Light */}
                <div className="flex items-start justify-between gap-1 relative z-10">
                  <span className="font-anybody font-black text-xs uppercase tracking-tight text-white leading-tight whitespace-normal break-words">
                    {track.name?.replace(/^piste\s+/i, '') || track.name}
                  </span>

                  {/* Pastille / Lampe d'état */}
                  <div className="flex items-center shrink-0 pt-0.5">
                    {isReserved ? (
                      <span className="h-3 w-3 rounded-full bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.85)]" />
                    ) : isOpen ? (
                      <span className="h-3 w-3 rounded-full bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.8)]" />
                    ) : isIndefinite ? (
                      <span className="h-3 w-3 rounded-full bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.8)]" />
                    ) : (
                      <span className="h-3 w-3 rounded-full bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.8)]" />
                    )}
                  </div>
                </div>

                {/* Bottom: Status Label & Closure Details */}
                <div className="mt-3 relative z-10 space-y-1">
                  {isReserved ? (
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5 text-cyan-300 font-mono text-[11px] font-bold">
                        <CalendarX2 className="w-3.5 h-3.5 shrink-0" />
                        <span>Réservée</span>
                      </div>
                      <p className="text-[10px] font-mono text-cyan-200/90 line-clamp-2">
                        {reservation.label}
                      </p>
                    </div>
                  ) : isOpen ? (
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5 text-green-400 font-mono text-[11px] font-bold">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span>Ouverte</span>
                      </div>
                      {reservation.mode === 'notice' && (
                        <div className="flex items-center gap-1 text-[10px] font-mono text-amber-300">
                          <CalendarClock className="w-3 h-3 shrink-0" />
                          <span>{reservation.label}</span>
                        </div>
                      )}
                      {displayMessage && (
                        <p
                          className="text-[10px] font-mono text-foreground/60 line-clamp-1"
                          title={displayMessage}
                        >
                          {displayMessage}
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5 text-red-400 font-mono text-[11px] font-bold">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span className="leading-tight">Fermée</span>
                      </div>

                      {/* Motif et durée de fermeture */}
                      {isIndefinite ? (
                        <div className="flex items-center gap-1 text-[10px] font-mono text-amber-400 font-medium">
                          <Wrench className="w-3 h-3 shrink-0" />
                          <span>Travaux en cours (Indéterminé)</span>
                        </div>
                      ) : reopeningInfo ? (
                        <div className="flex items-start gap-1 text-[10px] font-mono text-foreground/80 leading-tight">
                          <Clock className="w-3 h-3 shrink-0 text-primary mt-0.5" />
                          <div>
                            <span className="text-red-300">{reopeningInfo.text}</span>
                            {reopeningInfo.relative && (
                              <span className="text-foreground/50 font-bold ml-1">{reopeningInfo.relative}</span>
                            )}
                          </div>
                        </div>
                      ) : null}

                      {/* Motif textuel si spécifié */}
                      {displayMessage && (
                        <p
                          className="text-[10px] font-mono text-foreground/50 italic line-clamp-2"
                          title={displayMessage}
                        >
                          {displayMessage}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
