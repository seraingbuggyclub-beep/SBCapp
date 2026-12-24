'use client';

import React from 'react';
import { LockOpen } from 'lucide-react';
import { useSimulation } from '../contexts/SimulationContext';
import { getProfileAccess } from '@/modules/members/utils/profile-access';
import { MemberProfile } from '@/types/models';

interface LockCodeWidgetProps {
  initialLockCode: string | null;
  realUserProfile: MemberProfile | null;
}

export default function LockCodeWidget({ initialLockCode, realUserProfile }: LockCodeWidgetProps) {
  const { simulatedProfile } = useSimulation();

  // Le profil actif de validation est le profil simulé s'il existe, sinon le profil réel
  const activeProfile = simulatedProfile || realUserProfile;

  // Aligné strictement sur get_club_lock_code() : admin, referent ou member payé
  const isAuthorized = getProfileAccess(activeProfile).canSeeLockCode;

  if (!isAuthorized) {
    return null;
  }

  const codeToShow = initialLockCode?.trim() || null;

  return (
    <div className="bg-success/15 border border-success/30 p-3 rounded font-mono text-xs text-success flex items-center justify-end gap-2 max-w-sm ml-auto sport-skew shadow-[2px_2px_0px_#000]">
      <span className="transform skew-x-8 flex items-center gap-1.5 font-bold">
        <LockOpen className="w-4 h-4 text-primary animate-bounce" />
        Code cadenas piste :{' '}
        <strong className="text-white text-sm tracking-widest">
          {codeToShow || 'Non configuré'}
        </strong>
      </span>
    </div>
  );
}
