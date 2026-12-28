'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Type, Plus, Save, Trash2, ArrowUp, ArrowDown, SlidersHorizontal } from 'lucide-react';
import {
  getEventTitleParams,
  upsertEventTitleParam,
  deleteEventTitleParam,
} from '../title-params-actions';
import { reorderEventParamRows } from '../reorder-params-action';
import type { EventTitleParamRow } from '../schemas/event-params.schema';
import EventTypeRulesEditor from './EventTypeRulesEditor';

interface EventTitlesParamsSectionProps {
  onNotify: (text: string, type: 'ok' | 'err') => void;
  refreshTrigger?: number;
}

export default function EventTitlesParamsSection({
  onNotify,
  refreshTrigger = 0,
}: EventTitlesParamsSectionProps) {
  const [titles, setTitles] = useState<EventTitleParamRow[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState<string>('');
  const [newHasRound, setNewHasRound] = useState(false);

  const loadTitles = useCallback(async () => {
    const res = await getEventTitleParams();
    setTitles(res.data || []);
  }, []);

  useEffect(() => {
    loadTitles();
  }, [loadTitles, refreshTrigger]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await upsertEventTitleParam({
      name: newName,
      event_type: (newType || null) as EventTitleParamRow['event_type'],
      has_round: newHasRound,
      display_order: titles.length + 1,
    });
    if (!res.success) return onNotify(res.error || 'Erreur ajout modèle.', 'err');
    setNewName('');
    setNewType('');
    setNewHasRound(false);
    onNotify('Modèle de titre ajouté.', 'ok');
    loadTitles();
  };

  const handleSave = async (row: EventTitleParamRow) => {
    const res = await upsertEventTitleParam(row);
    if (!res.success) return onNotify(res.error || 'Erreur sauvegarde.', 'err');
    onNotify('Modèle de titre mis à jour.', 'ok');
    loadTitles();
  };

  const handleDelete = async (id: string) => {
    const res = await deleteEventTitleParam(id);
    if (!res.success) return onNotify(res.error || 'Erreur suppression.', 'err');
    onNotify('Modèle de titre supprimé.', 'ok');
    loadTitles();
  };

  const handleMove = async (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= titles.length) return;
    const next = [...titles];
    [next[idx], next[target]] = [next[target], next[idx]];
    setTitles(next);
    const res = await reorderEventParamRows('sbc_event_titles', next.map((t) => t.id));
    if (!res.success) {
      onNotify(res.error || 'Erreur réorganisation.', 'err');
      loadTitles();
    }
  };

  return (
    <div className="p-4 rounded-xl bg-surface border border-[#353535] space-y-3">
      <h3 className="font-anybody font-bold text-sm uppercase text-white flex items-center gap-2">
        <Type className="w-4 h-4 text-primary" />
        <span>Modèles de titres d&apos;événements ({titles.length})</span>
      </h3>

      <div className="space-y-2">
        {titles.map((row, idx) => (
          <div key={row.id} className="bg-background p-2 rounded border border-[#353535]">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
              <input
                className="md:col-span-4 bg-surface border border-[#353535] rounded px-2 py-1 text-white"
                value={row.name}
                onChange={(e) => setTitles((prev) => prev.map((t, i) => (i === idx ? { ...t, name: e.target.value } : t)))}
              />
              <select
                className="md:col-span-3 bg-surface border border-[#353535] rounded px-2 py-1 text-foreground/80"
                value={row.event_type || ''}
                onChange={(e) =>
                  setTitles((prev) =>
                    prev.map((t, i) =>
                      i === idx ? { ...t, event_type: (e.target.value || null) as EventTitleParamRow['event_type'] } : t
                    )
                  )
                }
              >
                <option value="">Tous les types</option>
                <option value="sbc_race">Course Club SBC</option>
                <option value="belgian_championship">Champ. de Belgique / Ext.</option>
                <option value="holiday">Événement Club</option>
                <option value="club_meeting">Réunion / Activité</option>
              </select>
              <label className="md:col-span-2 flex items-center gap-1.5 text-[10px] text-foreground/80 cursor-pointer">
                <input
                  type="checkbox"
                  checked={row.has_round}
                  onChange={(e) => setTitles((prev) => prev.map((t, i) => (i === idx ? { ...t, has_round: e.target.checked } : t)))}
                  className="accent-primary"
                />
                <span>Manche</span>
              </label>
              <div className="md:col-span-3 flex justify-end gap-1">
                <button
                  type="button"
                  onClick={() => setExpandedId(expandedId === row.id ? null : row.id)}
                  className={`px-2 py-1 rounded border text-[10px] font-mono inline-flex items-center gap-1 cursor-pointer ${
                    expandedId === row.id
                      ? 'bg-primary/20 border-primary text-primary'
                      : 'bg-surface border-[#353535] text-foreground/75 hover:text-white'
                  }`}
                  title="Règles, barème et règlement"
                >
                  <SlidersHorizontal className="w-3 h-3" />
                  <span>Règles</span>
                </button>
                <button type="button" disabled={idx === 0} onClick={() => handleMove(idx, -1)} className="p-1 rounded bg-surface border border-[#353535] text-foreground/70 hover:text-white disabled:opacity-25 cursor-pointer" title="Monter">
                  <ArrowUp className="w-3 h-3" />
                </button>
                <button type="button" disabled={idx === titles.length - 1} onClick={() => handleMove(idx, 1)} className="p-1 rounded bg-surface border border-[#353535] text-foreground/70 hover:text-white disabled:opacity-25 cursor-pointer" title="Descendre">
                  <ArrowDown className="w-3 h-3" />
                </button>
                <button type="button" onClick={() => handleSave(row)} className="p-1.5 rounded bg-emerald-500/15 text-emerald-300 cursor-pointer" title="Enregistrer">
                  <Save className="w-3.5 h-3.5" />
                </button>
                <button type="button" onClick={() => handleDelete(row.id)} className="p-1.5 rounded bg-secondary/15 text-secondary cursor-pointer" title="Supprimer">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            {expandedId === row.id && (
              <EventTypeRulesEditor
                row={row}
                onChange={(next) => setTitles((prev) => prev.map((t, i) => (i === idx ? next : t)))}
                onSave={handleSave}
              />
            )}
          </div>
        ))}
      </div>

      <form onSubmit={handleAdd} className="grid grid-cols-1 md:grid-cols-12 gap-2 pt-2 border-t border-[#353535] items-center">
        <input
          className="md:col-span-5 bg-background border border-[#353535] rounded px-2.5 py-1.5 text-white"
          placeholder="Nom (ex: Amicale 1/10)"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
        />
        <select
          className="md:col-span-3 bg-background border border-[#353535] rounded px-2 py-1.5 text-white"
          value={newType}
          onChange={(e) => setNewType(e.target.value)}
        >
          <option value="">Tous les types</option>
          <option value="sbc_race">Course Club SBC</option>
          <option value="belgian_championship">Champ. de Belgique / Ext.</option>
          <option value="holiday">Événement Club</option>
          <option value="club_meeting">Réunion / Activité</option>
        </select>
        <label className="md:col-span-2 flex items-center gap-1.5 text-[10px] text-foreground/80 cursor-pointer">
          <input type="checkbox" checked={newHasRound} onChange={(e) => setNewHasRound(e.target.checked)} className="accent-primary" />
          <span>Manche</span>
        </label>
        <button type="submit" className="md:col-span-2 premium-btn px-3 py-1.5 flex items-center justify-center gap-1 cursor-pointer">
          <Plus className="w-3.5 h-3.5" /> Ajouter
        </button>
      </form>
    </div>
  );
}
