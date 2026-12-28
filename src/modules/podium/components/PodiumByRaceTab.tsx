'use client';

import React, { useState } from 'react';
import { Award, Medal, Timer, Trophy } from 'lucide-react';
import type { PublicRaceSession } from '../actions/podium-public-actions';

interface PodiumByRaceTabProps {
  sessions: PublicRaceSession[];
}

function parseLapToSeconds(raw: string | null): number | null {
  if (!raw) return null;
  const cleaned = raw.trim().replace(',', '.');
  if (/^\d+:\d+(\.\d+)?$/.test(cleaned)) {
    const [m, s] = cleaned.split(':').map(Number);
    return Number.isFinite(m) && Number.isFinite(s) ? m * 60 + s : null;
  }
  const val = Number(cleaned);
  return Number.isFinite(val) && val > 0 ? val : null;
}

export default function PodiumByRaceTab({ sessions }: PodiumByRaceTabProps) {
  const [selectedId, setSelectedId] = useState<string>(sessions[0]?.id || '');

  if (sessions.length === 0) {
    return (
      <div className="p-8 rounded-xl bg-surface border border-[#353535] text-center text-xs text-foreground/60">
        Aucun résultat publié pour le moment. Revenez après la prochaine course.
      </div>
    );
  }

  const current = sessions.find((s) => s.id === selectedId) || sessions[0];
  const top3 = current.entries.slice(0, 3);
  const hasAnyBestLap = current.entries.some((e) => Boolean(e.best_lap?.trim()));
  const fastestLapSeconds = hasAnyBestLap
    ? Math.min(
        ...current.entries
          .map((e) => parseLapToSeconds(e.best_lap))
          .filter((v): v is number => v !== null)
      )
    : Infinity;

  const groupsMap = new Map<string, { order: number; label: string; rows: typeof current.entries }>();
  for (const entry of current.entries) {
    const key = `${entry.group_order}:${entry.group_label}`;
    if (!groupsMap.has(key)) {
      groupsMap.set(key, { order: entry.group_order, label: entry.group_label, rows: [] });
    }
    groupsMap.get(key)!.rows.push(entry);
  }
  const groups = Array.from(groupsMap.values()).sort((a, b) => a.order - b.order);

  const podiumColors = [
    'border-amber-400/60 bg-amber-400/10 text-amber-300',
    'border-slate-300/50 bg-slate-300/10 text-slate-200',
    'border-orange-500/50 bg-orange-500/10 text-orange-300',
  ];
  const PodiumIcons = [Trophy, Medal, Award];

  return (
    <div className="space-y-6">
      <div className="max-w-md">
        <label className="text-[10px] font-mono uppercase text-foreground/60 block mb-1">
          Choisir une course et catégorie
        </label>
        <select
          value={current.id}
          onChange={(e) => setSelectedId(e.target.value)}
          className="w-full bg-surface border border-[#353535] rounded-lg px-3 py-2 text-sm text-white"
        >
          {sessions.map((s) => (
            <option key={s.id} value={s.id}>
              {s.event_date} - {s.event_title} ({s.category_name})
            </option>
          ))}
        </select>
      </div>

      {top3.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {top3.map((row, idx) => {
            const Icon = PodiumIcons[idx] || Award;
            return (
              <div
                key={row.participant_key + idx}
                className={`p-4 rounded-xl border ${podiumColors[idx] || 'border-[#353535] bg-surface'} space-y-1.5`}
              >
                <div className="flex items-center justify-between text-xs font-mono uppercase font-bold">
                  <span className="inline-flex items-center gap-1.5">
                    <Icon className="w-4 h-4" />
                    {row.overall_position}e place
                  </span>
                  <span>{row.points_awarded} pts</span>
                </div>
                <p className="font-anybody font-black text-base text-white truncate">
                  {row.display_name}
                </p>
                <p className="text-[10px] font-mono text-foreground/60">
                  Finale {row.group_label} ({row.position_in_group}e)
                </p>
              </div>
            );
          })}
        </div>
      )}

      <div className="space-y-4">
        {groups.map((grp) => (
          <div key={grp.label} className="rounded-xl bg-surface border border-[#353535] overflow-hidden">
            <div className="px-4 py-2.5 bg-background/60 border-b border-[#353535] text-xs font-bold uppercase text-white">
              Finale {grp.label}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left font-mono">
                <thead className="text-foreground/60 border-b border-[#2c2c2c]">
                  <tr>
                    <th className="py-2 px-4">Pos. Finale</th>
                    <th className="py-2 px-4">Général</th>
                    <th className="py-2 px-4">Participant</th>
                    {hasAnyBestLap && <th className="py-2 px-4 text-right">Meilleur tour</th>}
                    <th className="py-2 px-4 text-right">Points</th>
                  </tr>
                </thead>
                <tbody>
                  {grp.rows.map((row) => {
                    const sec = parseLapToSeconds(row.best_lap);
                    const isFastest =
                      hasAnyBestLap && sec !== null && Math.abs(sec - fastestLapSeconds) < 0.0001;
                    return (
                      <tr key={`${grp.label}-${row.overall_position}`} className="border-b border-[#252525] last:border-0">
                        <td className="py-2 px-4 text-foreground/80">{row.position_in_group}e</td>
                        <td className="py-2 px-4 font-bold text-primary">{row.overall_position}e</td>
                        <td className="py-2 px-4 text-white font-sans">{row.display_name}</td>
                        {hasAnyBestLap && (
                          <td className={`py-2 px-4 text-right ${isFastest ? 'text-primary font-bold' : 'text-foreground/75'}`}>
                            {row.best_lap ? (
                              <span className="inline-flex items-center gap-1 justify-end">
                                {isFastest && <Timer className="w-3.5 h-3.5" />}
                                <span>{row.best_lap}</span>
                              </span>
                            ) : (
                              '-'
                            )}
                          </td>
                        )}
                        <td className="py-2 px-4 text-right text-emerald-300">{row.points_awarded}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
