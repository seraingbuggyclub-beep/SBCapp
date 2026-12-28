'use client';

import React from 'react';
import { AlertTriangle, Eye, EyeOff, Loader2, Lock, Unlock } from 'lucide-react';
import {
  LOCK_CODE_REVEAL_SECONDS,
  useLockCodeReveal,
} from '@/modules/members/hooks/useLockCodeReveal';

interface DashboardLockCodeCardProps {
  isPaid: boolean;
  onOpenPayment: () => void;
}

export default function DashboardLockCodeCard({
  isPaid,
  onOpenPayment,
}: DashboardLockCodeCardProps) {
  const { revealedCode, isVisible, isLoading, errorMsg, secondsLeft, toggleReveal } =
    useLockCodeReveal();

  return (
    <div className="premium-card p-5 rounded-lg border border-[#353535] flex flex-col justify-between space-y-3 relative overflow-hidden">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          {isPaid ? (
            <Unlock className="w-5 h-5 text-success" />
          ) : (
            <Lock className="w-5 h-5 text-secondary" />
          )}
          <h3 className="font-anybody font-black text-sm uppercase sport-skew text-white">
            Cadenas Club
          </h3>
        </div>
        <span
          className={`px-2 py-0.5 rounded text-[9px] font-mono font-bold uppercase tracking-wider border ${
            isPaid
              ? 'bg-success/15 border-success/30 text-success'
              : 'bg-secondary/15 border-secondary/30 text-secondary'
          }`}
        >
          {isPaid ? 'Accès Ouvert' : 'Verrouillé'}
        </span>
      </div>

      <div className="py-1">
        {isPaid ? (
          <div className="flex flex-col items-center text-center gap-2">
            <span className="text-[10px] font-mono text-foreground/45 uppercase tracking-wider block">
              Combinaison Active
            </span>
            <div className="flex items-center justify-center gap-2.5 w-full">
              <div className="text-3xl font-mono font-bold tracking-widest text-primary bg-background/80 px-4 py-1.5 rounded border border-primary/30 inline-flex items-center justify-center gap-2 min-h-[48px]">
                <span className="leading-none">{isVisible && revealedCode ? revealedCode : '••••'}</span>
                {isVisible && secondsLeft > 0 && (
                  <span className="text-xs font-mono text-primary/75 tabular-nums leading-none">
                    ({secondsLeft}s)
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={toggleReveal}
                disabled={isLoading}
                aria-label={isVisible ? 'Masquer le code cadenas' : 'Afficher le code cadenas'}
                title={
                  isVisible
                    ? 'Masquer le code'
                    : `Afficher le code (${LOCK_CODE_REVEAL_SECONDS}s)`
                }
                className="h-[48px] w-[48px] shrink-0 rounded bg-surface hover:bg-surface-high border border-[#353535] hover:border-primary/50 text-foreground/75 hover:text-white transition-colors cursor-pointer disabled:opacity-50 inline-flex items-center justify-center"
              >
                {isLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : isVisible ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
            {errorMsg && (
              <p className="text-[10px] font-mono text-amber-300">{errorMsg}</p>
            )}
          </div>
        ) : (
          <div className="space-y-2">
            <p className="text-xs font-mono text-foreground/60 leading-relaxed">
              Le code d&apos;accès au portail et aux stands est réservé aux membres en ordre de
              cotisation.
            </p>
            <button
              onClick={onOpenPayment}
              className="w-full py-2 rounded bg-primary/20 hover:bg-primary/30 border border-primary/40 text-primary font-anybody font-bold text-xs uppercase tracking-wider transition-all cursor-pointer sport-skew flex items-center justify-center gap-1.5"
            >
              <span className="transform skew-x-8">Régler ma cotisation</span>
            </button>
          </div>
        )}
      </div>

      <div className="text-[10px] font-mono text-foreground/40 border-t border-[#353535]/40 pt-2 flex items-center gap-1">
        {isPaid ? (
          <>
            <AlertTriangle className="w-3 h-3 text-warning shrink-0" />
            <span>Reverrouiller le cadenas après départ</span>
          </>
        ) : (
          <span>Cotisation annuelle requise</span>
        )}
      </div>
    </div>
  );
}
