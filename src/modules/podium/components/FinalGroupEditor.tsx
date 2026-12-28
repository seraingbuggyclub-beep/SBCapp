'use client';

import React from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import type { RaceFinalGroupInput, ResultEntryType } from '../schemas/podium.schema';
import type { ResultsMemberOption } from '../actions/results-admin-actions';
import { computeDayOverallResults } from '../utils/standings';

interface FinalGroupEditorProps {
  groups: RaceFinalGroupInput[];
  members: ResultsMemberOption[];
  entryType: ResultEntryType;
  pointsScale: number[];
  onChange: (next: RaceFinalGroupInput[]) => void;
}

const DEFAULT_LABELS = ['A', 'B', 'C', 'D', 'E', 'F'];

export default function FinalGroupEditor({
  groups,
  members,
  entryType,
  pointsScale,
  onChange,
}: FinalGroupEditorProps) {
  const computedPreview = computeDayOverallResults(groups, pointsScale);

  const addGroup = () => {
    const nextOrder = groups.length + 1;
    const label = DEFAULT_LABELS[groups.length] || `F${nextOrder}`;
    onChange([...groups, { label, group_order: nextOrder, entries: [] }]);
  };

  const removeGroup = (idx: number) => {
    const next = groups
      .filter((_, i) => i !== idx)
      .map((g, i) => ({ ...g, group_order: i + 1 }));
    onChange(next);
  };

  const moveGroup = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= groups.length) return;
    const next = [...groups];
    [next[idx], next[target]] = [next[target], next[idx]];
    onChange(next.map((g, i) => ({ ...g, group_order: i + 1 })));
  };

  const addEntry = (gIdx: number) => {
    const next = [...groups];
    const g = next[gIdx];
    next[gIdx] = {
      ...g,
      entries: [
        ...g.entries,
        {
          position_in_group: g.entries.length + 1,
          entry_type: entryType,
          member_id: null,
          team_id: null,
          display_name: '',
          best_lap: null,
          source_note: null,
        },
      ],
    };
    onChange(next);
  };

  const updateEntry = (
    gIdx: number,
    eIdx: number,
    patch: Partial<RaceFinalGroupInput['entries'][number]>
  ) => {
    const next = [...groups];
    next[gIdx] = {
      ...next[gIdx],
      entries: next[gIdx].entries.map((e, i) => (i === eIdx ? { ...e, ...patch } : e)),
    };
    onChange(next);
  };

  const removeEntry = (gIdx: number, eIdx: number) => {
    const next = [...groups];
    next[gIdx] = {
      ...next[gIdx],
      entries: next[gIdx].entries
        .filter((_, i) => i !== eIdx)
        .map((e, i) => ({ ...e, position_in_group: i + 1 })),
    };
    onChange(next);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-anybody font-bold text-sm uppercase text-white">
          Finales et ordre d&apos;arrivée ({groups.length})
        </h3>
        <button
          type="button"
          onClick={addGroup}
          className="min-h-[38px] px-3 py-1.5 rounded bg-surface border border-[#353535] hover:border-primary text-xs text-white inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5 text-primary" />
          <span>Ajouter une finale</span>
        </button>
      </div>

      <div className="space-y-4">
        {groups.map((group, gIdx) => (
          <div key={`grp-${gIdx}`} className="p-4 rounded-xl bg-surface border border-[#353535] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-mono uppercase text-foreground/60">Finale</span>
                <input
                  value={group.label}
                  onChange={(e) => {
                    const next = [...groups];
                    next[gIdx] = { ...group, label: e.target.value };
                    onChange(next);
                  }}
                  className="w-20 bg-background border border-[#353535] rounded px-2 py-1 text-sm font-bold text-white"
                />
                <span className="text-[10px] font-mono text-foreground/50">
                  ({group.entries.length} {entryType === 'equipe' ? 'équipe(s)' : 'pilote(s)'})
                </span>
              </div>
              <div className="flex items-center gap-1">
                <button type="button" disabled={gIdx === 0} onClick={() => moveGroup(gIdx, -1)} className="p-1.5 rounded bg-background border border-[#353535] text-foreground/70 hover:text-white disabled:opacity-30 cursor-pointer" title="Monter">
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button type="button" disabled={gIdx === groups.length - 1} onClick={() => moveGroup(gIdx, 1)} className="p-1.5 rounded bg-background border border-[#353535] text-foreground/70 hover:text-white disabled:opacity-30 cursor-pointer" title="Descendre">
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button type="button" disabled={groups.length <= 1} onClick={() => removeGroup(gIdx)} className="p-1.5 rounded bg-secondary/15 text-secondary disabled:opacity-30 cursor-pointer" title="Supprimer la finale">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="space-y-2">
              {group.entries.map((entry, eIdx) => (
                <div key={`e-${gIdx}-${eIdx}`} className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center bg-background p-2 rounded border border-[#2d2d2d]">
                  <span className="md:col-span-1 text-xs font-mono font-bold text-primary">
                    {eIdx + 1}e
                  </span>
                  <input
                    value={entry.display_name}
                    onChange={(e) => updateEntry(gIdx, eIdx, { display_name: e.target.value })}
                    placeholder={entryType === 'equipe' ? "Nom de l'équipe" : 'Nom Prénom (membre ou externe)'}
                    className="md:col-span-4 bg-surface border border-[#353535] rounded px-2.5 py-1.5 text-xs text-white"
                  />
                  {entryType === 'solo' ? (
                    <select
                      value={entry.member_id || ''}
                      onChange={(e) => {
                        const mid = e.target.value || null;
                        const m = members.find((item) => item.id === mid);
                        updateEntry(gIdx, eIdx, {
                          member_id: mid,
                          display_name: entry.display_name.trim() || m?.full_name || '',
                        });
                      }}
                      className="md:col-span-3 bg-surface border border-[#353535] rounded px-2 py-1.5 text-xs text-foreground/80"
                    >
                      <option value="">Pilote externe (non rattaché)</option>
                      {members.map((m) => (
                        <option key={m.id} value={m.id}>{m.full_name}</option>
                      ))}
                    </select>
                  ) : (
                    <span className="md:col-span-3 text-[10px] font-mono text-foreground/50">
                      Résultat équipe
                    </span>
                  )}
                  <input
                    value={entry.best_lap || ''}
                    onChange={(e) => updateEntry(gIdx, eIdx, { best_lap: e.target.value || null })}
                    placeholder="ex. 14.582"
                    title="Meilleur tour (optionnel)"
                    className="md:col-span-3 bg-surface border border-[#353535] rounded px-2 py-1.5 text-xs font-mono text-white"
                  />
                  <div className="md:col-span-1 flex justify-end">
                    <button type="button" onClick={() => removeEntry(gIdx, eIdx)} className="p-1.5 rounded bg-secondary/15 text-secondary cursor-pointer" title="Retirer">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => addEntry(gIdx)}
              className="text-xs font-mono text-primary hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Ajouter un participant en finale {group.label}</span>
            </button>
          </div>
        ))}
      </div>

      {computedPreview.length > 0 && (
        <div className="p-4 rounded-xl bg-surface border border-[#353535] space-y-2">
          <h4 className="font-anybody font-bold text-xs uppercase text-white">
            Aperçu du classement général du jour ({computedPreview.length})
          </h4>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left font-mono">
              <thead className="text-foreground/60 border-b border-[#353535]">
                <tr>
                  <th className="py-1.5 pr-3">Gén.</th>
                  <th className="py-1.5 pr-3">Finale</th>
                  <th className="py-1.5 pr-3">Participant</th>
                  <th className="py-1.5 text-right">Points</th>
                </tr>
              </thead>
              <tbody>
                {computedPreview.map((row) => (
                  <tr key={`${row.group_order}-${row.position_in_group}`} className="border-b border-[#252525]">
                    <td className="py-1.5 pr-3 font-bold text-primary">{row.overall_position}e</td>
                    <td className="py-1.5 pr-3 text-foreground/75">{row.group_label} ({row.position_in_group}e)</td>
                    <td className="py-1.5 pr-3 text-white">{row.display_name || '(sans nom)'}</td>
                    <td className="py-1.5 text-right text-emerald-300">{row.points_awarded}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
