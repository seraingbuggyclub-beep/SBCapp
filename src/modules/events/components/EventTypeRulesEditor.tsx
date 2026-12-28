'use client';

import React, { useEffect, useState } from 'react';
import { FileText, RotateCcw, Save } from 'lucide-react';
import type { EventTitleParamRow, RegistrationMode } from '../schemas/event-params.schema';
import {
  buildDefaultRaceRules,
  DEFAULT_POINTS_SCALE,
} from '@/modules/podium/utils/default-rules';

interface EventTypeRulesEditorProps {
  row: EventTitleParamRow;
  onChange: (next: EventTitleParamRow) => void;
  onSave: (row: EventTitleParamRow, reason: string) => void | Promise<void>;
  saving?: boolean;
  auditActive?: boolean;
}

function formatScale(scale: number[]): string {
  return (scale.length > 0 ? scale : DEFAULT_POINTS_SCALE).join(', ');
}

function parseScaleInput(raw: string): number[] {
  return raw
    .split(/[,;\s]+/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => Number(part))
    .filter((n) => Number.isFinite(n) && n >= 0);
}

export default function EventTypeRulesEditor({
  row,
  onChange,
  onSave,
  saving = false,
  auditActive = true,
}: EventTypeRulesEditorProps) {
  const [scaleText, setScaleText] = useState<string>(formatScale(row.points_scale));
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string | null>(null);

  useEffect(() => {
    setScaleText(formatScale(row.points_scale));
    setReason('');
    setReasonError(null);
  }, [row.id, row.points_scale]);

  const handleScaleChange = (value: string) => {
    setScaleText(value);
    onChange({ ...row, points_scale: parseScaleInput(value) });
  };

  const handlePrefillRules = () => {
    onChange({
      ...row,
      rules_markdown: buildDefaultRaceRules(row.registration_mode),
    });
  };

  const handleSubmit = async () => {
    const cleanReason = reason.trim();
    if (auditActive && cleanReason.length < 3) {
      setReasonError('Le motif de la modification est obligatoire (min. 3 caractères).');
      return;
    }
    setReasonError(null);
    await onSave(row, cleanReason);
    setReason('');
  };

  return (
    <div className="pt-3 border-t border-[#2d2d2d] space-y-3 text-xs">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        <label className="space-y-1">
          <span className="text-[10px] font-mono uppercase text-foreground/60 block">
            Mode d&apos;inscription
          </span>
          <select
            value={row.registration_mode}
            onChange={(e) =>
              onChange({
                ...row,
                registration_mode: e.target.value as RegistrationMode,
              })
            }
            className="w-full bg-surface border border-[#353535] rounded px-2 py-1.5 text-white"
          >
            <option value="solo">Solo (pilote individuel)</option>
            <option value="equipe">Équipe (Endurance)</option>
          </select>
        </label>

        <label className="space-y-1">
          <span className="text-[10px] font-mono uppercase text-foreground/60 block">
            Manches prévues
          </span>
          <input
            type="number"
            min={1}
            max={50}
            value={row.championship_rounds ?? ''}
            onChange={(e) =>
              onChange({
                ...row,
                championship_rounds: e.target.value ? Number(e.target.value) : null,
              })
            }
            placeholder="Ex: 6"
            className="w-full bg-surface border border-[#353535] rounded px-2 py-1.5 text-white font-mono"
          />
        </label>

        <div className="space-y-1 flex flex-col justify-end">
          <label className="flex items-center gap-2 text-foreground/85 cursor-pointer py-1.5">
            <input
              type="checkbox"
              checked={row.drop_rounds_enabled}
              onChange={(e) =>
                onChange({
                  ...row,
                  drop_rounds_enabled: e.target.checked,
                  drop_rounds_count: e.target.checked
                    ? Math.max(1, row.drop_rounds_count)
                    : 0,
                })
              }
              className="accent-primary w-4 h-4"
            />
            <span>Manche(s) flottante(s)</span>
          </label>
        </div>

        <label className="space-y-1">
          <span className={`text-[10px] font-mono uppercase block ${row.drop_rounds_enabled ? 'text-foreground/60' : 'text-foreground/35'}`}>
            Nombre à retirer
          </span>
          <input
            type="number"
            min={0}
            max={20}
            disabled={!row.drop_rounds_enabled}
            value={row.drop_rounds_enabled ? row.drop_rounds_count : 0}
            onChange={(e) =>
              onChange({
                ...row,
                drop_rounds_count: Math.max(0, Number(e.target.value || 0)),
              })
            }
            className="w-full bg-surface border border-[#353535] rounded px-2 py-1.5 text-white font-mono disabled:opacity-40 disabled:cursor-not-allowed disabled:bg-surface/40"
          />
        </label>
      </div>

      <div className="space-y-2">
        <label className="space-y-1 block">
          <span className="text-[10px] font-mono uppercase text-foreground/60 block">
            Grille de points par position
          </span>
          <input
            type="text"
            value={scaleText}
            onChange={(e) => handleScaleChange(e.target.value)}
            placeholder="25, 18, 15, 12, 10, 8, 6, 4, 2, 1"
            className="w-full bg-surface border border-[#353535] rounded px-2.5 py-1.5 text-white font-mono"
          />
        </label>
        <p className="text-[11px] text-foreground/60">
          Le 1er nombre correspond aux points du 1er, le 2e aux points du 2e, et ainsi de suite. Au-delà du dernier nombre, les pilotes marquent 0 point.
        </p>
        <div className="flex flex-wrap gap-1.5">
          {row.points_scale.map((pts, idx) => (
            <span
              key={`pt-${idx}`}
              className="px-2 py-0.5 rounded bg-background border border-[#353535] text-[10px] font-mono text-foreground/85"
            >
              {idx === 0 ? '1er' : `${idx + 1}e`} : <strong className="text-primary">{pts}</strong> pt{pts > 1 ? 's' : ''}
            </span>
          ))}
          <span className="px-2 py-0.5 rounded bg-background border border-[#2d2d2d] text-[10px] font-mono text-foreground/50">
            {row.points_scale.length + 1}e+ : 0 pt
          </span>
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[10px] font-mono uppercase text-foreground/60 inline-flex items-center gap-1.5">
            <FileText className="w-3.5 h-3.5 text-primary" />
            Règlement écrit (texte / Markdown, sans HTML)
          </span>
          <button
            type="button"
            onClick={handlePrefillRules}
            className="text-[11px] font-mono text-primary hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Pré-remplir le règlement de base</span>
          </button>
        </div>
        <textarea
          rows={7}
          value={row.rules_markdown}
          onChange={(e) => onChange({ ...row, rules_markdown: e.target.value })}
          placeholder="Saisissez le règlement sportif de ce type de course..."
          className="w-full bg-surface border border-[#353535] rounded px-3 py-2 text-xs text-white font-mono leading-relaxed"
        />
      </div>

      {auditActive && (
        <label className="space-y-1 block">
          <span className="text-[10px] font-mono uppercase text-foreground/60 block">
            Motif de la modification *
          </span>
          <input
            type="text"
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              if (reasonError) setReasonError(null);
            }}
            placeholder="Ex: Ajustement de la grille de points saison 2026"
            className="w-full bg-surface border border-[#353535] rounded px-2.5 py-2 text-xs text-white"
          />
          {reasonError && <p className="text-[11px] text-red-300">{reasonError}</p>}
        </label>
      )}

      <div className="flex justify-end">
        <button
          type="button"
          onClick={handleSubmit}
          disabled={saving}
          className="min-h-[40px] px-4 py-1.5 rounded bg-emerald-500/20 border border-emerald-500/40 text-emerald-200 hover:bg-emerald-500/30 text-xs font-bold uppercase inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
        >
          <Save className="w-3.5 h-3.5" />
          <span>{saving ? 'Enregistrement...' : 'Enregistrer règles et grille de points'}</span>
        </button>
      </div>
    </div>
  );
}
