'use client';

import React from 'react';
import { Eye, EyeOff, Loader2, LockOpen } from 'lucide-react';
import { useSimulation } from '../contexts/SimulationContext';
import { getProfileAccess } from '@/modules/members/utils/profile-access';
import {
  LOCK_CODE_REVEAL_SECONDS,
  useLockCodeReveal,
} from '@/modules/members/hooks/useLockCodeReveal';
import { MemberProfile } from '@/types/models';

interface LockCodeWidgetProps {
  realUserProfile: MemberProfile | null;
}

export default function LockCodeWidget({ realUserProfile }: LockCodeWidgetProps) {
  const { simulatedProfile } = useSimulation();
  const { revealedCode, isVisible, isLoading, errorMsg, secondsLeft, toggleReveal } =
    useLockCodeReveal();

  // Le profil actif de validation est le profil simulé s'il existe, sinon le profil réel
  const activeProfile = simulatedProfile || realUserProfile;

  // Aligné strictement sur get_club_lock_code() : admin, referent ou member payé
  const isAuthorized = getProfileAccess(activeProfile).canSeeLockCode;

  if (!isAuthorized) {
    return null;
  }

  return (
    <div className="flex flex-col items-end gap-1 ml-auto">
      <div className="bg-success/15 border border-success/30 px-3 py-2.5 rounded font-mono text-xs text-success flex items-center justify-end gap-2 max-w-sm sport-skew shadow-[2px_2px_0px_#000]">
        <span className="transform skew-x-8 flex items-center gap-2 font-bold">
          <LockOpen className="w-4 h-4 text-primary shrink-0" />
          <span>Code cadenas piste :</span>
          <strong className="text-white text-sm tracking-widest min-w-[4.5ch] text-center">
            {isVisible && revealedCode ? revealedCode : '••••'}
          </strong>
          {isVisible && secondsLeft > 0 && (
            <span className="text-[10px] font-mono text-success/80 tabular-nums">
              ({secondsLeft}s)
            </span>
          )}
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
            className="p-1 rounded bg-black/25 hover:bg-black/45 border border-success/30 text-white/85 hover:text-white transition-colors cursor-pointer disabled:opacity-50"
          >
            {isLoading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : isVisible ? (
              <EyeOff className="w-3.5 h-3.5" />
            ) : (
              <Eye className="w-3.5 h-3.5" />
            )}
          </button>
        </span>
      </div>

      {errorMsg && (
        <span className="text-[10px] font-mono text-amber-300">{errorMsg}</span>
      )}
    </div>
  );
}
