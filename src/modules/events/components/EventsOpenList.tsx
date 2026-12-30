'use client';

import React from 'react';
import { Calendar, MapPin, Check, Edit, Lock, ExternalLink, Info } from 'lucide-react';
import RaceRulesModalButton from '@/modules/podium/components/RaceRulesModalButton';
import { getEventTypeBadge } from '@/modules/events/utils/event-type-badge';
import type { RegistrationWithEvent } from '@/modules/events/hooks/useEventsData';
import type { ClubEvent } from '@/types/models';

interface EventsOpenListProps {
  events: ClubEvent[];
  defaultTransponder?: string | null;
  getExistingRegistration: (eventId: string) => RegistrationWithEvent | undefined;
  isWithin48Hours: (eventDate: string, startTime?: string | null) => boolean;
  onStartEdit: (event: ClubEvent, reg: RegistrationWithEvent) => void;
  onSelectEvent: (event: ClubEvent, userTransponder?: string | null) => void;
}

export default function EventsOpenList({
  events,
  defaultTransponder,
  getExistingRegistration,
  isWithin48Hours,
  onStartEdit,
  onSelectEvent,
}: EventsOpenListProps) {
  return (
    <div className="md:col-span-2 space-y-4">
      <h3 className="font-anybody font-black text-sm uppercase tracking-wider text-white sport-skew border-b border-[#353535] pb-2">
        Courses &amp; Compétitions Ouvertes ({events.length})
      </h3>

      {events.length === 0 ? (
        <div className="p-8 text-center text-xs text-foreground/50 font-mono border border-[#353535] rounded">
          Aucun événement prévu pour le moment.
        </div>
      ) : (
        events.map((event) => {
          const typeBadge = getEventTypeBadge(event);
          const canRegister = event.has_registration !== false;
          const existingReg = getExistingRegistration(event.id);
          const isLocked = isWithin48Hours(event.event_date, event.start_time);

          return (
            <div
              key={event.id}
              className="premium-card p-6 rounded-lg border border-[#353535] flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4"
            >
              <div className="space-y-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className={`inline-flex items-center gap-1 text-[9px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 border rounded ${typeBadge.className}`}
                  >
                    <typeBadge.Icon className="w-3 h-3" />
                    {typeBadge.label}
                  </span>

                  {existingReg && (
                    <span className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-[9px] font-mono font-bold uppercase tracking-wider flex items-center gap-1">
                      <Check className="w-3 h-3 stroke-[3]" /> DÉJÀ INSCRIT
                    </span>
                  )}

                  <span className="text-[10px] text-foreground/45 font-mono flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-primary" />
                    {new Date(event.event_date).toLocaleDateString('fr-BE')}
                  </span>
                  {event.location && (
                    <span className="text-[10px] text-foreground/40 font-mono flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-primary" /> {event.location}
                    </span>
                  )}
                </div>
                <h4 className="font-anybody font-black text-lg text-white uppercase sport-skew">
                  {event.title}
                </h4>
                {event.description && (
                  <p className="text-xs text-foreground/60 leading-relaxed font-sans">
                    {event.description}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto shrink-0 justify-end mt-4 sm:mt-0">
                <RaceRulesModalButton eventTitle={event.title} />
                {canRegister ? (
                  existingReg ? (
                    !isLocked ? (
                      <button
                        onClick={() => onStartEdit(event, existingReg)}
                        className="w-full sm:w-auto px-4 py-2 border border-[#353535] hover:border-primary bg-surface hover:bg-surface-high text-white font-anybody font-extrabold uppercase text-xs tracking-wider transition-all sport-skew flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                      >
                        <span className="transform skew-x-8 flex items-center gap-1.5">
                          <Edit className="w-3.5 h-3.5 text-primary" />
                          Modifier mon inscription
                        </span>
                      </button>
                    ) : (
                      <div className="w-full sm:w-auto px-3.5 py-2 bg-surface-dim border border-[#353535] text-foreground/40 font-mono text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-not-allowed select-none rounded">
                        <Lock className="w-3.5 h-3.5 text-secondary/60" />
                        <span>INSCRIPTION VERROUILLÉE (&lt; 48H)</span>
                      </div>
                    )
                  ) : (
                    <button
                      onClick={() => onSelectEvent(event, defaultTransponder)}
                      className="w-full sm:w-auto px-5 py-2 border-2 border-primary text-primary hover:bg-primary hover:text-black font-anybody font-extrabold uppercase text-xs tracking-wider transition-all sport-skew shadow-[2px_2px_0px_#000] cursor-pointer"
                    >
                      <span className="transform skew-x-8">S&apos;inscrire</span>
                    </button>
                  )
                ) : event.external_link ? (
                  <a
                    href={event.external_link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 border-2 border-blue-500/50 bg-blue-500/10 hover:bg-blue-500/20 text-blue-400 font-anybody font-extrabold uppercase text-xs tracking-wider transition-all sport-skew shadow-[2px_2px_0px_#000] cursor-pointer"
                  >
                    <span className="transform skew-x-8 flex items-center gap-1.5">
                      Voir sur le site officiel
                      <ExternalLink className="w-3.5 h-3.5" />
                    </span>
                  </a>
                ) : (
                  <span className="px-3.5 py-1.5 rounded bg-surface border border-[#353535] text-[11px] font-mono text-foreground/50 italic inline-flex items-center gap-1.5">
                    <Info className="w-3.5 h-3.5 shrink-0" />
                    Informatif seul
                  </span>
                )}
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}
