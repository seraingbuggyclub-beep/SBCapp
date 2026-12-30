'use client';

import { WifiOff, RotateCcw } from 'lucide-react';

export default function OfflinePage() {
  return (
    <div className="flex-1 flex items-center justify-center px-4 py-12 bg-background text-foreground">
      <div className="w-full max-w-md rounded-xl border border-[#353535] bg-surface p-6 sm:p-8 text-center shadow-[6px_6px_0px_#000000] space-y-5">
        <div className="mx-auto w-14 h-14 rounded-full bg-primary/10 border border-primary/30 flex items-center justify-center text-primary">
          <WifiOff className="w-7 h-7" aria-hidden="true" />
        </div>

        <div className="space-y-2">
          <h1 className="font-anybody font-black text-2xl uppercase tracking-tight text-white sport-skew">
            Connexion perdue
          </h1>
          <p className="text-sm text-foreground/70 leading-relaxed">
            Impossible de charger cette page sans accès internet. Vérifiez votre réseau
            puis réessayez.
          </p>
        </div>

        <button
          type="button"
          onClick={() => window.location.reload()}
          className="w-full min-h-[44px] px-5 py-3 inline-flex items-center justify-center gap-2 rounded bg-primary text-black font-anybody font-black uppercase text-xs tracking-wider border border-black shadow-[3px_3px_0px_#000] hover:bg-secondary hover:text-white transition-all cursor-pointer"
        >
          <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Réessayer</span>
        </button>
      </div>
    </div>
  );
}
