'use client';

import React from 'react';
import { useAuth } from '@/hooks/useAuth';
import { useSimulation } from '@/modules/admin/contexts/SimulationContext';
import BarSelfServiceView from '@/modules/buvette/components/BarSelfServiceView';

export default function BuvetteSelfServicePage() {
  const { profile } = useAuth();
  const { simulatedProfile } = useSimulation();
  const effectiveProfile = simulatedProfile || profile;

  return (
    <BarSelfServiceView
      member={effectiveProfile}
      isSimulated={Boolean(simulatedProfile)}
    />
  );
}
