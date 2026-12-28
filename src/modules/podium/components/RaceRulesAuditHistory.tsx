'use client';

import React from 'react';
import { History } from 'lucide-react';
import type { RaceRulesAuditEntry } from '../actions/rules-audit-actions';

interface RaceRulesAuditHistoryProps {
  entries: RaceRulesAuditEntry[];
  loading: boolean;
}

const FIELD_LABELS: Record<string, string> = {
  registration_mode: "Mode d'inscription",
  championship_rounds: 'Manches prévues',
  drop_rounds_enabled: 'Manche(s) flottante(s)',
  drop_rounds_count: 'Nombre à retirer',
  points_scale: 'Grille de points',
  rules_markdown: 'Règlement écrit',
};

function formatAuditValue(field: string, value: unknown): string {
  if (value === null || value === undefined || value === '') return 'vide';
  if (typeof value === 'boolean') return value ? 'Oui' : 'Non';
  if (Array.isArray(value)) return value.join(', ');
  if (field === 'rules_markdown') {
    const text = String(value);
    return text.length > 90 ? `${text.slice(0, 90)}... (${text.length} car.)` : text;
  }
  return String(value);
}

export default function RaceRulesAuditHistory({
  entries,
  loading,
}: RaceRulesAuditHistoryProps) {
  if (loading) {
    return (
      <div className="p-4 rounded-xl bg-surface border border-[#353535] text-xs text-foreground/60">
        Chargement de l&apos;historique...
      </div>
    );
  }

  return (
    <div className="p-4 rounded-xl bg-surface border border-[#353535] space-y-3">
      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-white">
        <History className="w-4 h-4 text-primary" />
        <span>Historique interne des modifications ({entries.length})</span>
      </div>

      {entries.length === 0 ? (
        <p className="text-xs text-foreground/55">
          Aucune modification enregistrée pour ce type de course.
        </p>
      ) : (
        <div className="space-y-2.5">
          {entries.map((entry) => {
            const dateStr = new Date(entry.created_at).toLocaleString('fr-BE', {
              day: '2-digit',
              month: '2-digit',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            });
            const changedFields = Object.entries(entry.changes || {});

            return (
              <div
                key={entry.id}
                className="p-3 rounded-lg bg-background border border-[#2d2d2d] space-y-2 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-white">{entry.changed_by_name}</span>
                  <span className="font-mono text-[10px] text-foreground/55">{dateStr}</span>
                </div>
                <p className="text-foreground/85">
                  <strong className="text-primary">Motif :</strong> {entry.reason}
                </p>
                {changedFields.length > 0 && (
                  <ul className="space-y-1 pt-1 border-t border-[#252525] text-[11px] font-mono">
                    {changedFields.map(([field, diff]) => (
                      <li key={field} className="text-foreground/70 break-words">
                        <span className="text-white">{FIELD_LABELS[field] || field} :</span>{' '}
                        <span className="line-through text-foreground/45">
                          {formatAuditValue(field, diff.before)}
                        </span>{' '}
                        {'->'}{' '}
                        <span className="text-emerald-300">
                          {formatAuditValue(field, diff.after)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
