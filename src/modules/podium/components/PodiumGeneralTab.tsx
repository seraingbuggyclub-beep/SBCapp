'use client';

import React, { useMemo } from 'react';
import type { PublicEventTypeInfo, PublicRaceSession } from '../actions/podium-public-actions';
import { computeSeasonStandings, SeasonRaceInput } from '../utils/standings';

interface PodiumGeneralTabProps {
  sessions: PublicRaceSession[];
  eventTypes: PublicEventTypeInfo[];
  seasons: number[];
  selectedTypeId: string;
  selectedSeason: number;
  selectedCategory: string;
  onTypeChange: (id: string) => void;
  onSeasonChange: (year: number) => void;
  onCategoryChange: (cat: string) => void;
}

export default function PodiumGeneralTab({
  sessions,
  eventTypes,
  seasons,
  selectedTypeId,
  selectedSeason,
  selectedCategory,
  onTypeChange,
  onSeasonChange,
  onCategoryChange,
}: PodiumGeneralTabProps) {
  const availableCategories = useMemo(() => {
    const cats = sessions
      .filter((s) => s.season_year === selectedSeason && s.event_title_id === selectedTypeId)
      .map((s) => s.category_name);
    return Array.from(new Set(cats)).sort((a, b) => a.localeCompare(b, 'fr'));
  }, [sessions, selectedSeason, selectedTypeId]);

  const activeCategory = availableCategories.includes(selectedCategory)
    ? selectedCategory
    : availableCategories[0] || '';

  const activeType = eventTypes.find((t) => t.id === selectedTypeId) || null;

  const matchingRaces = useMemo(() => {
    return sessions
      .filter(
        (s) =>
          s.season_year === selectedSeason &&
          s.event_title_id === selectedTypeId &&
          s.category_name === activeCategory
      )
      .sort((a, b) => a.event_date.localeCompare(b.event_date));
  }, [sessions, selectedSeason, selectedTypeId, activeCategory]);

  const standings = useMemo(() => {
    const inputs: SeasonRaceInput[] = matchingRaces.map((m) => ({
      session_id: m.id,
      event_id: m.event_id,
      event_date: m.event_date,
      season_year: m.season_year,
      entries: m.entries,
    }));
    return computeSeasonStandings(inputs, {
      seasonYear: selectedSeason,
      dropRoundsEnabled: Boolean(activeType?.drop_rounds_enabled),
      dropRoundsCount: Number(activeType?.drop_rounds_count || 0),
    });
  }, [matchingRaces, selectedSeason, activeType]);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <label className="space-y-1">
          <span className="text-[10px] font-mono uppercase text-foreground/60 block">
            Type de course
          </span>
          <select
            value={selectedTypeId}
            onChange={(e) => onTypeChange(e.target.value)}
            className="w-full bg-surface border border-[#353535] rounded-lg px-3 py-2 text-white"
          >
            {eventTypes.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1">
          <span className="text-[10px] font-mono uppercase text-foreground/60 block">
            Saison
          </span>
          <select
            value={selectedSeason}
            onChange={(e) => onSeasonChange(Number(e.target.value))}
            className="w-full bg-surface border border-[#353535] rounded-lg px-3 py-2 text-white font-mono"
          >
            {seasons.map((yr) => (
              <option key={yr} value={yr}>
                {yr}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1">
          <span className="text-[10px] font-mono uppercase text-foreground/60 block">
            Catégorie
          </span>
          <select
            value={activeCategory}
            onChange={(e) => onCategoryChange(e.target.value)}
            className="w-full bg-surface border border-[#353535] rounded-lg px-3 py-2 text-white"
          >
            {availableCategories.length === 0 ? (
              <option value="">Aucune catégorie</option>
            ) : (
              availableCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))
            )}
          </select>
        </label>
      </div>

      {activeType?.drop_rounds_enabled && activeType.drop_rounds_count > 0 && (
        <p className="text-[11px] font-mono text-foreground/65">
          Manche(s) flottante(s) active(s) : {activeType.drop_rounds_count} moins bonne(s) manche(s) ou absence(s) retirée(s) du total (indiquées barrées).
        </p>
      )}

      {standings.length === 0 ? (
        <div className="p-8 rounded-xl bg-surface border border-[#353535] text-center text-xs text-foreground/60">
          Aucun classement général publié pour cette sélection.
        </div>
      ) : (
        <div className="rounded-xl bg-surface border border-[#353535] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left font-mono">
              <thead className="bg-background/60 text-foreground/60 border-b border-[#353535]">
                <tr>
                  <th className="py-2.5 px-3">Rang</th>
                  <th className="py-2.5 px-3">Participant</th>
                  {matchingRaces.map((r, idx) => (
                    <th key={r.id} className="py-2.5 px-2 text-center" title={r.event_title}>
                      M{idx + 1}
                    </th>
                  ))}
                  <th className="py-2.5 px-2 text-center" title="Victoires">
                    Vict.
                  </th>
                  <th className="py-2.5 px-2 text-center" title="Place à la dernière manche">
                    Dern.
                  </th>
                  <th className="py-2.5 px-3 text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {standings.map((row) => (
                  <tr key={row.participant_key} className="border-b border-[#252525] last:border-0">
                    <td className="py-2.5 px-3 font-bold text-primary">{row.rank}e</td>
                    <td className="py-2.5 px-3 text-white font-sans font-medium">{row.display_name}</td>
                    {row.round_points.map((rp) => (
                      <td
                        key={rp.event_id}
                        className={`py-2.5 px-2 text-center ${
                          rp.dropped ? 'line-through text-foreground/35' : 'text-foreground/85'
                        }`}
                      >
                        {rp.points}
                      </td>
                    ))}
                    <td className="py-2.5 px-2 text-center text-foreground/70">{row.wins}</td>
                    <td className="py-2.5 px-2 text-center text-foreground/70">
                      {row.last_round_position ? `${row.last_round_position}e` : '-'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-bold text-emerald-300">
                      {row.total_points}
                    </td>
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
