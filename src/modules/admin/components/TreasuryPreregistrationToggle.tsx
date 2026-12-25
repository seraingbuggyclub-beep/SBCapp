'use client';

import React from 'react';
import { Calendar, Lock, CheckCircle2, Clock } from 'lucide-react';

interface TreasuryPreregistrationToggleProps {
  selectedYear: number;
  preregistrationEnabled: boolean;
  preregistrationStartDate: string;
  onChangeEnabled: (enabled: boolean) => void;
  onChangeDate: (newDate: string) => void;
}

function formatDateFr(isoDate: string): string {
  const [y, m, d] = isoDate.split('-');
  return y && m && d ? `${d}/${m}/${y}` : isoDate;
}

export default function TreasuryPreregistrationToggle({
  selectedYear,
  preregistrationEnabled,
  preregistrationStartDate,
  onChangeEnabled,
  onChangeDate,
}: TreasuryPreregistrationToggleProps) {
  const isEnabled = Boolean(preregistrationEnabled);
  const today = new Date().toISOString().split('T')[0];
  const isOpenNow = isEnabled && Boolean(preregistrationStartDate) && today >= preregistrationStartDate;

  const handleToggle = (checked: boolean) => {
    onChangeEnabled(checked);
    if (checked && !preregistrationStartDate) {
      onChangeDate(today);
    }
  };

  return (
    <div className="pt-4 border-t border-[#353535]/70 space-y-3 font-mono text-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Calendar className="w-4 h-4 text-primary shrink-0" />
          <span className="font-anybody font-bold text-xs uppercase tracking-wider text-white">
            Ouvrir les réinscriptions pour la saison {selectedYear}
          </span>

          {/* Badge d'état en direct */}
          {!isEnabled ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-zinc-800 border border-[#353535] text-foreground/60 text-[10px]">
              <Lock className="w-3 h-3" />
              Fermé aux membres
            </span>
          ) : isOpenNow ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-green-500/15 border border-green-500/40 text-green-400 text-[10px] font-bold">
              <CheckCircle2 className="w-3 h-3" />
              Ouvert aux membres
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-yellow-500/15 border border-yellow-500/40 text-yellow-300 text-[10px] font-bold">
              <Clock className="w-3 h-3" />
              Programmé pour le {formatDateFr(preregistrationStartDate)}
            </span>
          )}
        </div>

        <label className="relative inline-flex items-center cursor-pointer shrink-0">
          <input
            type="checkbox"
            checked={isEnabled}
            onChange={(e) => handleToggle(e.target.checked)}
            className="sr-only peer"
          />
          <div className="w-11 h-6 bg-zinc-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-zinc-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary" />
          <span className="ml-2 text-xs font-mono text-white">
            {isEnabled ? 'Activé' : 'Désactivé'}
          </span>
        </label>
      </div>

      {isEnabled && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center p-3 rounded-xl bg-background/60 border border-[#353535] animate-fade-in">
          <div className="space-y-1">
            <label className="text-foreground/70 block">
              Date d&apos;ouverture ({selectedYear}) :
            </label>
            <input
              type="date"
              value={preregistrationStartDate}
              onChange={(e) => onChangeDate(e.target.value)}
              className="w-full sm:w-64 bg-background border border-[#353535] rounded-lg px-3 py-2 text-white focus:outline-none focus:border-primary"
              required
            />
          </div>
          <p className="text-[11px] text-foreground/55 leading-relaxed">
            À partir de cette date, les nouvelles inscriptions et paiements basculent strictement sur la saison {selectedYear}. Désactiver le toggle coupe la bascule sans effacer la date.
          </p>
        </div>
      )}
    </div>
  );
}
