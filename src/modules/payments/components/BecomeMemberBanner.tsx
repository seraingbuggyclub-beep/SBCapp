'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight, UserPlus } from 'lucide-react';

interface BecomeMemberBannerProps {
  year: number;
  isAuthenticated: boolean;
  onOpenPayment?: () => void;
}

export default function BecomeMemberBanner({
  year,
  isAuthenticated,
  onOpenPayment,
}: BecomeMemberBannerProps) {
  return (
    <div className="p-4 sm:p-5 rounded-xl border border-primary/35 bg-primary/10 text-white font-mono text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="flex items-start sm:items-center gap-3 min-w-0">
        <div className="w-9 h-9 rounded-lg bg-primary/15 border border-primary/35 flex items-center justify-center text-primary shrink-0">
          <UserPlus className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <strong className="font-anybody font-black text-base uppercase text-white block">
            Devenir membre {year}
          </strong>
          <span className="text-foreground/80 text-[11px]">
            {isAuthenticated
              ? `Activez votre adhésion annuelle ${year} pour accéder à la piste, au code cadenas et aux courses.`
              : `Connectez-vous ou créez un compte pour activer votre adhésion annuelle ${year}.`}
          </span>
        </div>
      </div>

      {onOpenPayment ? (
        <button
          type="button"
          onClick={onOpenPayment}
          className="premium-btn text-xs px-4 py-2.5 inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
        >
          <span className="transform skew-x-8 inline-flex items-center gap-1.5">
            <span>Devenir membre {year}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </button>
      ) : (
        <Link
          href={`/dashboard?renew=${year}`}
          className="premium-btn text-xs px-4 py-2.5 inline-flex items-center justify-center gap-1.5 shrink-0"
        >
          <span className="transform skew-x-8 inline-flex items-center gap-1.5">
            <span>{isAuthenticated ? `Devenir membre ${year}` : 'Connexion / Adhésion'}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </Link>
      )}
    </div>
  );
}
