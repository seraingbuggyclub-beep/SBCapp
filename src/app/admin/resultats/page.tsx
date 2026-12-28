'use client';

import React from 'react';
import { Trophy } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { usePermissions } from '@/modules/admin/hooks/usePermissions';
import ResultsAdminBoard from '@/modules/podium/components/ResultsAdminBoard';

export default function AdminResultatsPage() {
  const { user, profile, loading } = useAuth();
  const permissions = usePermissions(user, profile);

  if (loading) {
    return (
      <div className="py-12 text-center text-xs font-mono text-foreground/50">
        Vérification des droits...
      </div>
    );
  }

  const allowed =
    permissions.isAdmin || Boolean(permissions.referentPermissions?.can_manage_race_results);

  if (!allowed) {
    return (
      <div className="max-w-lg mx-auto py-12 px-4 text-center space-y-2">
        <h1 className="font-anybody font-black text-xl uppercase text-white">Accès refusé</h1>
        <p className="text-xs text-foreground/65">
          La saisie des résultats est réservée aux administrateurs et référents autorisés.
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-6 space-y-6">
      <header className="space-y-1 border-b border-[#2c2c2c] pb-4">
        <h1 className="font-anybody font-black text-2xl sm:text-3xl uppercase text-white sport-skew flex items-center gap-2.5">
          <Trophy className="w-6 h-6 text-primary" />
          <span>Gestion des Résultats</span>
        </h1>
        <p className="text-xs text-foreground/65">
          Saisissez les finales (A, B, C...) par course et catégorie. Le classement général et les points sont calculés automatiquement.
        </p>
      </header>

      <ResultsAdminBoard />
    </div>
  );
}
