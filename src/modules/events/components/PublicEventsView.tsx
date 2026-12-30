'use client';

import React from 'react';
import Link from 'next/link';
import { KeyRound, Calendar, MapPin, ExternalLink } from 'lucide-react';
import RaceRulesModalButton from '@/modules/podium/components/RaceRulesModalButton';
import { getEventTypeBadge } from '@/modules/events/utils/event-type-badge';
import type { ClubEvent } from '@/types/models';

interface PublicEventsViewProps {
  events: ClubEvent[];
}

export default function PublicEventsView({ events }: PublicEventsViewProps) {
  return (
    <div className="max-w-4xl mx-auto space-y-8 py-4">
      <div className="premium-card p-6 md:p-8 rounded-lg border border-[#353535] text-center">
        <KeyRound className="w-12 h-12 text-primary mx-auto mb-3" />
        <h2 className="font-anybody font-black text-xl uppercase tracking-tight sport-skew text-white">
          Connexion Requise pour l&apos;Inscription
        </h2>
        <p className="text-xs text-foreground/50 font-mono mt-1 mb-4">
          Connectez-vous pour vous inscrire officiellement aux courses du club
        </p>
        <Link href="/dashboard" className="premium-btn text-xs">
          <span className="transform skew-x-8">Se connecter</span>
        </Link>
      </div>

      {/* Liste publique des courses */}
      <div className="space-y-4">
        <h3 className="font-anybody font-black text-lg uppercase tracking-tight sport-skew text-white">
          Prochaines Courses &amp; Activités
        </h3>
        {events.length === 0 ? (
          <div className="p-8 text-center text-xs text-foreground/50 font-mono border border-[#353535] rounded">
            Aucun événement programmé pour l&apos;instant.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4">
            {events.map((event) => {
              const typeBadge = getEventTypeBadge(event);
              return (
                <div
                  key={event.id}
                  className="premium-card p-5 rounded-lg border border-[#353535] flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[9px] font-mono font-bold uppercase tracking-wider border ${typeBadge.className}`}
                      >
                        <typeBadge.Icon className="w-3 h-3" />
                        {typeBadge.label}
                      </span>
                      <span className="text-[10px] text-foreground/50 font-mono flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-primary" />
                        {new Date(event.event_date).toLocaleDateString('fr-BE')}
                      </span>
                    </div>
                    <h4 className="font-anybody font-black text-base text-white uppercase sport-skew">
                      {event.title}
                    </h4>
                    {event.description && (
                      <p className="text-xs text-foreground/60 leading-relaxed font-sans">
                        {event.description}
                      </p>
                    )}
                    {event.location && (
                      <p className="text-[10px] text-foreground/40 font-mono flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-primary" /> {event.location}
                      </p>
                    )}
                  </div>
                  <div className="text-right font-mono text-xs text-foreground/50 shrink-0 space-y-1.5 flex flex-col items-end">
                    {event.has_registration !== false ? (
                      <div className="text-primary font-bold">
                        À partir de €{Number(event.registration_fee || 0).toFixed(2)}
                      </div>
                    ) : event.external_link ? (
                      <a
                        href={event.external_link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-blue-400 hover:underline font-bold text-xs"
                      >
                        <span>Site officiel</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    ) : (
                      <span className="text-foreground/40 text-[10px]">Informatif</span>
                    )}
                    <RaceRulesModalButton eventTitle={event.title} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
