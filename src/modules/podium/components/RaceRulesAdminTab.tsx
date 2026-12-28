'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { getEventTitleParams } from '@/modules/events/title-params-actions';
import type { EventTitleParamRow } from '@/modules/events/schemas/event-params.schema';
import EventTypeRulesEditor from '@/modules/events/components/EventTypeRulesEditor';
import {
  getRaceRulesAuditLog,
  RaceRulesAuditEntry,
  saveRaceRulesWithAudit,
} from '../actions/rules-audit-actions';
import RaceRulesAuditHistory from './RaceRulesAuditHistory';

export default function RaceRulesAdminTab() {
  const [titles, setTitles] = useState<EventTitleParamRow[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [auditEntries, setAuditEntries] = useState<RaceRulesAuditEntry[]>([]);
  const [auditActive, setAuditActive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingAudit, setLoadingAudit] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadTitles = useCallback(async () => {
    setLoading(true);
    const res = await getEventTitleParams();
    setTitles(res.data || []);
    if (res.data.length > 0) {
      setSelectedId((prev) => prev || res.data[0].id);
    }
    setLoading(false);
  }, []);

  const loadAudit = useCallback(async (id: string) => {
    if (!id) return;
    setLoadingAudit(true);
    const res = await getRaceRulesAuditLog(id);
    setAuditEntries(res.data || []);
    setAuditActive(Boolean(res.auditActive));
    setLoadingAudit(false);
  }, []);

  useEffect(() => {
    loadTitles();
  }, [loadTitles]);

  useEffect(() => {
    loadAudit(selectedId);
  }, [selectedId, loadAudit]);

  const activeRow = titles.find((t) => t.id === selectedId) || null;

  const handleSave = async (row: EventTitleParamRow, reason: string) => {
    setSaving(true);
    setFeedback(null);
    const res = await saveRaceRulesWithAudit({
      event_title_id: row.id,
      registration_mode: row.registration_mode,
      championship_rounds: row.championship_rounds,
      drop_rounds_enabled: row.drop_rounds_enabled,
      drop_rounds_count: row.drop_rounds_count,
      points_scale: row.points_scale,
      rules_markdown: row.rules_markdown,
      reason,
    });
    setSaving(false);
    if (!res.success) {
      setFeedback({ type: 'err', text: res.error || 'Erreur sauvegarde.' });
      return;
    }
    setFeedback({ type: 'ok', text: 'Règlement et grille de points enregistrés dans l’historique.' });
    loadTitles();
    loadAudit(row.id);
  };

  if (loading) {
    return (
      <div className="p-6 rounded-xl bg-surface border border-[#353535] text-xs text-foreground/60 flex items-center gap-2">
        <Loader2 className="w-4 h-4 animate-spin text-primary" />
        <span>Chargement des types de courses...</span>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="p-4 rounded-xl bg-surface border border-[#353535] space-y-4">
        <label className="space-y-1 block max-w-md text-xs">
          <span className="text-[10px] font-mono uppercase text-foreground/60 block">
            Type de course
          </span>
          <select
            value={selectedId}
            onChange={(e) => {
              setSelectedId(e.target.value);
              setFeedback(null);
            }}
            className="w-full bg-background border border-[#353535] rounded px-3 py-2 text-white"
          >
            {titles.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>

        {feedback && (
          <div
            className={`p-3 rounded-lg border text-xs ${
              feedback.type === 'ok'
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                : 'border-red-500/40 bg-red-500/10 text-red-200'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {!auditActive && activeRow && (
          <div className="p-3 rounded-lg border border-primary/30 bg-primary/10 text-xs text-foreground/85">
            Préparation de la saison : le motif obligatoire et l&apos;historique s&apos;activeront dès la publication de la 1re course.
          </div>
        )}

        {activeRow && (
          <EventTypeRulesEditor
            row={activeRow}
            saving={saving}
            auditActive={auditActive}
            onChange={(next) =>
              setTitles((prev) => prev.map((t) => (t.id === next.id ? next : t)))
            }
            onSave={handleSave}
          />
        )}
      </div>

      {activeRow && auditActive && (
        <RaceRulesAuditHistory entries={auditEntries} loading={loadingAudit} />
      )}
    </div>
  );
}
