'use client';

import React from 'react';
import { ShieldAlert, ShieldCheck, AlertTriangle, Clock, Search } from 'lucide-react';
import { FbaVerificationStatus } from '@/types/models';
import { FbaSyncRunSummary } from '@/modules/members/fba/fba-schemas';

export interface FbaAlertPilotItem {
  id: string;
  fullName: string;
  reason: string;
  severity: 'missing' | 'warning';
}

interface TreasuryFbaPendingBannerProps {
  count: number;
  missingCount?: number;
  mismatchCount?: number;
  alertPilots?: FbaAlertPilotItem[];
  onSelectPilot?: (pilotName: string) => void;
  lastSyncRun?: FbaSyncRunSummary | null;
}

export function TreasuryFbaPendingBanner({
  count,
  missingCount = 0,
  mismatchCount = 0,
  alertPilots = [],
  onSelectPilot,
  lastSyncRun = null,
}: TreasuryFbaPendingBannerProps) {
  const totalAlerts = Math.max(alertPilots.length, count, missingCount + mismatchCount);

  return (
    <div className="space-y-2">
      {totalAlerts > 0 && (
        <div className="p-3.5 rounded-xl bg-yellow-500/15 border border-yellow-500/40 text-yellow-300 font-mono text-xs space-y-2.5">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-yellow-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <strong className="uppercase text-yellow-400 block">
                Contrôle FBA requis ({totalAlerts} dossier{totalAlerts > 1 ? 's' : ''})
              </strong>
              <span className="block text-[11px] text-foreground/85">
                {[
                  missingCount > 0 ? (
                    <strong key="missing" className="text-secondary">
                      {missingCount} numéro{missingCount > 1 ? 's' : ''} disparu{missingCount > 1 ? 's' : ''} du registre
                    </strong>
                  ) : null,
                  mismatchCount > 0 ? (
                    <span key="mismatch">
                      {mismatchCount} écart{mismatchCount > 1 ? 's' : ''} / introuvable{mismatchCount > 1 ? 's' : ''}
                    </span>
                  ) : null,
                  count > 0 ? (
                    <span key="pending">
                      {count} paiement{count > 1 ? 's' : ''} saison active en attente de contrôle
                    </span>
                  ) : null,
                ]
                  .filter(Boolean)
                  .map((part, idx) => (
                    <React.Fragment key={idx}>
                      {idx > 0 && ' • '}
                      {part}
                    </React.Fragment>
                  ))}
                . Les licences valides d&apos;autres clubs sont acceptées et leur club réel s&apos;affiche sous chaque matricule. Toute interdiction de piste reste une décision manuelle du comité.
              </span>
            </div>
          </div>

          {alertPilots.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pl-8">
              {alertPilots.map((pilot) => {
                const isMissing = pilot.severity === 'missing';
                const chipClass = isMissing
                  ? 'bg-secondary/20 border-secondary/50 text-white hover:bg-secondary/35'
                  : 'bg-background/60 border-yellow-500/40 text-foreground/90 hover:bg-yellow-500/20';

                if (onSelectPilot) {
                  return (
                    <button
                      key={pilot.id}
                      type="button"
                      onClick={() => onSelectPilot(pilot.fullName)}
                      className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md border text-[10px] font-mono transition-colors cursor-pointer ${chipClass}`}
                      title={`Filtrer sur ${pilot.fullName}`}
                    >
                      <Search className="w-2.5 h-2.5 shrink-0 opacity-70" />
                      <span className="font-bold">{pilot.fullName}</span>
                      <span className={isMissing ? 'text-secondary' : 'text-yellow-300'}>
                        {pilot.reason}
                      </span>
                    </button>
                  );
                }

                return (
                  <span
                    key={pilot.id}
                    className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md border text-[10px] font-mono ${chipClass}`}
                  >
                    <span className="font-bold">{pilot.fullName}</span>
                    <span className={isMissing ? 'text-secondary' : 'text-yellow-300'}>
                      {pilot.reason}
                    </span>
                  </span>
                );
              })}
            </div>
          )}
        </div>
      )}

      {lastSyncRun && (
        <div className="px-3 py-2 rounded-lg bg-surface-dim border border-[#353535] text-[10px] font-mono text-foreground/60 flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="inline-flex items-center gap-1">
            <Clock className="w-3 h-3 text-primary" />
            Dernier scan ({lastSyncRun.trigger_type === 'cron' ? 'auto mensuel' : 'manuel'}) :{' '}
            <strong className="text-foreground/85">
              {new Date(lastSyncRun.finished_at || lastSyncRun.started_at).toLocaleString('fr-BE')}
            </strong>
          </span>
          {lastSyncRun.status === 'success' ? (
            <span>
              {lastSyncRun.registry_total} licences / {lastSyncRun.clubs_count} clubs •{' '}
              <span className="text-green-400">{lastSyncRun.verified_count} OK</span> •{' '}
              <span className="text-yellow-300">{lastSyncRun.mismatch_count} écart(s)</span> •{' '}
              <span className="text-secondary">{lastSyncRun.missing_count} disparue(s)</span>
            </span>
          ) : (
            <span className="text-secondary">
              Échec : {lastSyncRun.error_message || 'registre indisponible'}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

export function TreasuryFbaStatusBadge({
  status,
  supplementAmount,
}: {
  status?: FbaVerificationStatus;
  supplementAmount?: number;
}) {
  if (!status || status === 'not_applicable') return null;

  if (status === 'verified') {
    return (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-green-500/15 text-green-400 border border-green-500/30">
        <ShieldCheck className="w-2.5 h-2.5" />
        FBA Vérifiée
      </span>
    );
  }

  if (status === 'unverified_pending_review') {
    return (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-yellow-500/20 text-yellow-300 border border-yellow-500/40 animate-pulse">
        <AlertTriangle className="w-2.5 h-2.5" />
        FBA à vérifier
      </span>
    );
  }

  if (status === 'rejected_supplement_due') {
    return (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-secondary/20 text-secondary border border-secondary/40">
        <ShieldAlert className="w-2.5 h-2.5" />
        Complément FBA dû (+{Number(supplementAmount || 10).toFixed(0)}€)
      </span>
    );
  }

  return null;
}
