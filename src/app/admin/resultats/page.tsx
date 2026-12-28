'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { FileText, Trophy } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { usePermissions } from '@/modules/admin/hooks/usePermissions';
import ResultsAdminBoard from '@/modules/podium/components/ResultsAdminBoard';
import RaceRulesAdminTab from '@/modules/podium/components/RaceRulesAdminTab';

function AdminResultatsInner() {
  const searchParams = useSearchParams();
  const { user, profile, loading } = useAuth();
  const permissions = usePermissions(user, profile);

  const canResults =
    permissions.isAdmin || Boolean(permissions.referentPermissions?.can_manage_race_results);
  const canRules =
    permissions.isAdmin || Boolean(permissions.referentPermissions?.can_edit_race_rules);

  const requestedTab = searchParams.get('tab');
  const [tab, setTab] = useState<'results' | 'rules'>('results');

  useEffect(() => {
    if (requestedTab === 'regles' && canRules) {
      setTab('rules');
    } else if (!canResults && canRules) {
      setTab('rules');
    } else if (canResults) {
      setTab('results');
    }
  }, [requestedTab, canResults, canRules]);

  if (loading) {
    return (
      <div className="py-12 text-center text-xs font-mono text-foreground/50">
        Vérification des droits...
      </div>
    );
  }

  if (!canResults && !canRules) {
    return (
      <div className="max-w-lg mx-auto py-12 px-4 text-center space-y-2">
        <h1 className="font-anybody font-black text-xl uppercase text-white">Accès refusé</h1>
        <p className="text-xs text-foreground/65">
          Cette page est réservée aux administrateurs et référents autorisés.
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-6 space-y-6">
      <header className="space-y-1 border-b border-[#2c2c2c] pb-4">
        <h1 className="font-anybody font-black text-2xl sm:text-3xl uppercase text-white sport-skew flex items-center gap-2.5">
          <Trophy className="w-6 h-6 text-primary" />
          <span>Résultats &amp; Règlements</span>
        </h1>
        <p className="text-xs text-foreground/65">
          Saisissez les finales par course et gérez les règlements et grilles de points avec historique des modifications.
        </p>
      </header>

      <div className="flex flex-wrap gap-2">
        {canResults && (
          <button
            type="button"
            onClick={() => setTab('results')}
            className={`min-h-[42px] px-4 py-2 rounded-lg border text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer transition-colors ${
              tab === 'results'
                ? 'bg-primary text-black border-primary'
                : 'bg-surface text-foreground/80 border-[#353535] hover:border-primary'
            }`}
          >
            <Trophy className="w-4 h-4" />
            <span>Saisie des résultats</span>
          </button>
        )}

        {canRules && (
          <button
            type="button"
            onClick={() => setTab('rules')}
            className={`min-h-[42px] px-4 py-2 rounded-lg border text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer transition-colors ${
              tab === 'rules'
                ? 'bg-primary text-black border-primary'
                : 'bg-surface text-foreground/80 border-[#353535] hover:border-primary'
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>Règlements &amp; Grille de points</span>
          </button>
        )}
      </div>

      {tab === 'results' && canResults ? <ResultsAdminBoard /> : <RaceRulesAdminTab />}
    </div>
  );
}

export default function AdminResultatsPage() {
  return (
    <Suspense
      fallback={
        <div className="py-12 text-center text-xs font-mono text-foreground/50">
          Chargement...
        </div>
      }
    >
      <AdminResultatsInner />
    </Suspense>
  );
}
