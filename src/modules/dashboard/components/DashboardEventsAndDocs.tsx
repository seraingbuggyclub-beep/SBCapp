'use client';

import React from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  ChevronRight,
  FileText,
  MapPin,
  Trophy,
} from 'lucide-react';
import { formatCurrency, formatDate } from '@/lib/utils/formatters';

export interface MemberRegistrationItem {
  id: string;
  race_category: string;
  total_paid: number;
  sbc_events: {
    title: string;
    location: string;
    event_date: string;
  };
}

interface DashboardEventsAndDocsProps {
  registrations: MemberRegistrationItem[];
  onOpenDocModal: (doc: 'roi' | 'charte') => void;
}

export default function DashboardEventsAndDocs({
  registrations,
  onOpenDocModal,
}: DashboardEventsAndDocsProps) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Mes Engagements Courses */}
      <div className="premium-card p-6 rounded-lg border border-[#353535] space-y-4">
        <div className="flex items-center justify-between border-b border-[#353535] pb-3">
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-primary" />
            <h3 className="font-anybody font-black text-sm uppercase sport-skew text-white">
              Mes Engagements Courses ({registrations.length})
            </h3>
          </div>
          <Link
            href="/events"
            className="text-[10px] font-mono text-primary hover:underline flex items-center gap-1"
          >
            Calendrier complet <ArrowRight className="w-3 h-3" />
          </Link>
        </div>

        {registrations.length === 0 ? (
          <div className="py-8 text-center text-foreground/40 font-mono text-xs space-y-2">
            <Trophy className="w-8 h-8 mx-auto text-foreground/20" />
            <p>Aucune course encodée actuellement.</p>
            <Link href="/events" className="text-primary hover:underline block text-[11px]">
              Consulter les prochaines courses ouvertes →
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {registrations.map((reg) => (
              <div
                key={reg.id}
                className="p-3.5 bg-surface-dim rounded border border-[#353535] space-y-1.5 hover:border-[#454545] transition-colors"
              >
                <div className="flex items-center justify-between">
                  <span className="font-anybody font-bold text-xs uppercase sport-skew text-white">
                    {reg.sbc_events?.title || 'Événement Club'}
                  </span>
                  <span className="text-[10px] font-mono text-success font-bold px-2 py-0.5 rounded bg-success/10 border border-success/20">
                    {formatCurrency(reg.total_paid)} • Enregistré
                  </span>
                </div>
                <div className="text-[11px] font-mono text-foreground/60">
                  Catégorie : <strong className="text-primary">{reg.race_category}</strong>
                </div>
                <div className="flex items-center gap-4 text-[10px] font-mono text-foreground/40 pt-1">
                  <span className="flex items-center gap-1">
                    <Calendar className="w-3 h-3 text-primary" />
                    {formatDate(reg.sbc_events?.event_date)}
                  </span>
                  <span className="flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-primary" />
                    {reg.sbc_events?.location || 'Seraing'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Documents Officiels & Règlements */}
      <div className="premium-card p-6 rounded-lg border border-[#353535] space-y-4">
        <div className="flex items-center justify-between border-b border-[#353535] pb-3">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-primary" />
            <h3 className="font-anybody font-black text-sm uppercase sport-skew text-white">
              Documents & Règlements ASBL
            </h3>
          </div>
          <span className="text-[10px] font-mono text-foreground/40">SBC Seraing</span>
        </div>

        <p className="text-xs font-mono text-foreground/60 leading-relaxed">
          Consultez les textes réglementaires régissant la pratique sur la piste et les engagements
          sportifs des membres.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
          <button
            onClick={() => onOpenDocModal('roi')}
            className="p-4 rounded-lg bg-surface hover:bg-surface-high border border-[#353535] hover:border-primary text-left transition-all cursor-pointer group flex flex-col justify-between space-y-3"
          >
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="font-anybody font-black text-xs uppercase sport-skew text-white group-hover:text-primary transition-colors">
                  Règlement d&apos;Ordre Intérieur (ROI)
                </span>
                <FileText className="w-4 h-4 text-primary shrink-0" />
              </div>
              <p className="text-[10px] font-mono text-foreground/50 leading-relaxed">
                Sécurité piste, ramassage, horaires et respect des installations.
              </p>
            </div>
            <div className="text-[10px] font-mono text-primary flex items-center gap-1 uppercase font-bold">
              <span>Lire le ROI</span> <ChevronRight className="w-3 h-3" />
            </div>
          </button>

          <button
            onClick={() => onOpenDocModal('charte')}
            className="p-4 rounded-lg bg-surface hover:bg-surface-high border border-[#353535] hover:border-primary text-left transition-all cursor-pointer group flex flex-col justify-between space-y-3"
          >
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="font-anybody font-black text-xs uppercase sport-skew text-white group-hover:text-primary transition-colors">
                  Charte de Bienveillance et de Comportement
                </span>
                <Award className="w-4 h-4 text-primary shrink-0" />
              </div>
              <p className="text-[10px] font-mono text-foreground/50 leading-relaxed">
                Fair-play, convivialité, entraide et esprit de club.
              </p>
            </div>
            <div className="text-[10px] font-mono text-primary flex items-center gap-1 uppercase font-bold">
              <span>Lire la Charte</span> <ChevronRight className="w-3 h-3" />
            </div>
          </button>
        </div>
      </div>
    </div>
  );
}
