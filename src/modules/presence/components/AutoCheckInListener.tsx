'use client';

import React from 'react';
import { ShieldCheck, X } from 'lucide-react';
import { useAutoCheckIn } from '../hooks/useAutoCheckIn';

export default function AutoCheckInListener() {
  const { toastMessage, dismissToast } = useAutoCheckIn();

  if (!toastMessage) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-[max(1rem,env(safe-area-inset-right))] left-4 sm:left-auto z-50 max-w-sm flex items-center gap-3 px-4 py-3 rounded-lg bg-[#161616] border border-success/50 text-white shadow-[0_8px_30px_rgba(0,0,0,0.6)] animate-fade-in"
    >
      <div className="w-8 h-8 rounded-full bg-success/15 border border-success/40 flex items-center justify-center shrink-0 text-success">
        <ShieldCheck className="w-4 h-4" />
      </div>
      <p className="flex-1 text-xs font-mono font-bold text-white leading-snug">
        {toastMessage}
      </p>
      <button
        type="button"
        onClick={dismissToast}
        aria-label="Fermer la notification"
        className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded text-foreground/50 hover:text-white transition-colors cursor-pointer shrink-0"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}
