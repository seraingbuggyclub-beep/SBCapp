'use client';

import React from 'react';
import { AlertTriangle, ShieldAlert } from 'lucide-react';
import { MemberProfile } from '@/types/models';

interface SeasonAlertsBannerProps {
  seasonYear: number;
  unpaidAdmins: MemberProfile[];
  pendingReferents: MemberProfile[];
  onSelectMemberName: (name: string) => void;
}

export default function SeasonAlertsBanner({
  seasonYear,
  unpaidAdmins,
  pendingReferents,
  onSelectMemberName,
}: SeasonAlertsBannerProps) {
  if (unpaidAdmins.length === 0 && pendingReferents.length === 0) return null;

  const formatName = (m: MemberProfile) =>
    `${m.first_name || ''} ${m.last_name || ''}`.trim() || m.email || 'Pilote';

  return (
    <div className="space-y-2.5">
      {unpaidAdmins.length > 0 && (
        <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/35 text-amber-300 text-xs font-mono flex flex-wrap items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400" />
          <span className="font-bold uppercase tracking-wider">
            Cotisation {seasonYear} à régulariser (Admins) :
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {unpaidAdmins.map((admin) => (
              <button
                key={admin.id}
                type="button"
                onClick={() => onSelectMemberName(formatName(admin))}
                className="px-2 py-0.5 rounded bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-200 text-[11px] font-bold cursor-pointer transition-colors"
              >
                {formatName(admin)}
              </button>
            ))}
          </div>
          <span className="text-amber-300/70 text-[11px]">
            (accès administrateur maintenu automatiquement)
          </span>
        </div>
      )}

      {pendingReferents.length > 0 && (
        <div className="p-3 rounded-lg bg-cyan-500/10 border border-cyan-500/35 text-cyan-200 text-xs font-mono flex flex-wrap items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0 text-cyan-400" />
          <span className="font-bold uppercase tracking-wider">
            Tampon — Confirmation référent {seasonYear} requise :
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {pendingReferents.map((ref) => (
              <button
                key={ref.id}
                type="button"
                onClick={() => onSelectMemberName(formatName(ref))}
                className="px-2 py-0.5 rounded bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-100 text-[11px] font-bold cursor-pointer transition-colors"
              >
                {formatName(ref)}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
