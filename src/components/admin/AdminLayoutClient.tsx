'use client';

import React from 'react';
import { useSimulation } from '@/modules/admin/contexts/SimulationContext';
import AdminNav from '@/components/admin/AdminNav';
import { ShieldAlert } from 'lucide-react';

export default function AdminLayoutClient({ children }: { children: React.ReactNode }) {
  const { simulatedProfile, isSimulationActive } = useSimulation();

  const isSimulatedNonAdmin = Boolean(
    isSimulationActive &&
      simulatedProfile &&
      simulatedProfile.role !== 'admin' &&
      simulatedProfile.role !== 'referent'
  );

  return (
    <div className="w-full">
      {isSimulatedNonAdmin && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 mb-4 mt-2">
          <div className="p-3.5 rounded-lg border-2 border-secondary bg-secondary/15 text-white font-mono text-xs flex items-center justify-between gap-3 shadow-[0_0_20px_rgba(255,50,0,0.2)] animate-pulse">
            <div className="flex items-center gap-2.5">
              <ShieldAlert className="w-5 h-5 text-secondary shrink-0" />
              <div>
                <strong className="text-secondary font-bold font-sans uppercase block text-sm">
                  Page inaccessible hors simulation pour ce rôle ({simulatedProfile?.role})
                </strong>
                <span className="text-foreground/90 text-xs">
                  Vous visualisez cette interface car votre compte réel est Administrateur. Un utilisateur avec ce rôle est normalement redirigé vers l&apos;espace pilote.
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Navigation Admin centralisée sur toutes les routes /admin/* */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-4">
        <AdminNav />
      </div>

      {children}
    </div>
  );
}
