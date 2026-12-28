'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Loader2, Save, Send, Trophy } from 'lucide-react';
import {
  getResultsAdminContext,
  getResultSessionForEvent,
  saveRaceResultSession,
  ResultsEventOption,
  ResultsMemberOption,
  ResultsTitleOption,
} from '../actions/results-admin-actions';
import type { RaceFinalGroupInput, ResultStatus } from '../schemas/podium.schema';
import { DEFAULT_POINTS_SCALE } from '../utils/default-rules';
import FinalGroupEditor from './FinalGroupEditor';
import ResultsImportPlaceholder from './ResultsImportPlaceholder';

export default function ResultsAdminBoard() {
  const [events, setEvents] = useState<ResultsEventOption[]>([]);
  const [titles, setTitles] = useState<ResultsTitleOption[]>([]);
  const [members, setMembers] = useState<ResultsMemberOption[]>([]);
  const [eventId, setEventId] = useState('');
  const [categoryName, setCategoryName] = useState('');
  const [titleId, setTitleId] = useState('');
  const [sessionId, setSessionId] = useState<string | undefined>(undefined);
  const [status, setStatus] = useState<ResultStatus>('brouillon');
  const [groups, setGroups] = useState<RaceFinalGroupInput[]>([
    { label: 'A', group_order: 1, entries: [] },
  ]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    getResultsAdminContext()
      .then((res) => {
        if (!active) return;
        if (res.error) {
          setFeedback({ type: 'err', text: res.error });
        } else {
          setEvents(res.events);
          setTitles(res.titles);
          setMembers(res.members);
          if (res.events.length > 0) {
            setEventId(res.events[0].id);
            setCategoryName(res.events[0].categories[0] || 'Général');
          }
          if (res.titles.length > 0) {
            setTitleId(res.titles[0].id);
          }
        }
      })
      .catch((err: unknown) => {
        if (!active) return;
        setFeedback({
          type: 'err',
          text: err instanceof Error ? err.message : 'Erreur réseau lors du chargement des courses.',
        });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const loadSession = useCallback(async (evId: string, cat: string) => {
    if (!evId || !cat) return;
    try {
      const res = await getResultSessionForEvent(evId, cat);
      if (res.error) {
        setFeedback({ type: 'err', text: res.error });
        return;
      }
      if (res.session) {
        setSessionId(res.session.id);
        if (res.session.event_title_id) setTitleId(res.session.event_title_id);
        setStatus(res.session.status);
        setGroups(
          res.session.groups.length > 0
            ? res.session.groups
            : [{ label: 'A', group_order: 1, entries: [] }]
        );
      } else {
        setSessionId(undefined);
        setStatus('brouillon');
        setGroups([{ label: 'A', group_order: 1, entries: [] }]);
      }
    } catch (err: unknown) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erreur lors du chargement de la session.',
      });
    }
  }, []);

  useEffect(() => {
    loadSession(eventId, categoryName);
  }, [eventId, categoryName, loadSession]);

  const currentEvent = events.find((e) => e.id === eventId) || null;
  const currentTitle = titles.find((t) => t.id === titleId) || null;
  const pointsScale = currentTitle?.points_scale ?? DEFAULT_POINTS_SCALE;
  const entryType = currentTitle?.registration_mode ?? 'solo';

  const handleSave = async (nextStatus: ResultStatus) => {
    if (!currentEvent || !categoryName) return;
    setSaving(true);
    setFeedback(null);
    const res = await saveRaceResultSession({
      session_id: sessionId,
      event_id: currentEvent.id,
      event_title_id: titleId || null,
      season_year: currentEvent.season_year,
      category_name: categoryName,
      status: nextStatus,
      groups,
    });
    setSaving(false);
    if (!res.success) {
      setFeedback({ type: 'err', text: res.error || 'Erreur lors de la sauvegarde.' });
      return;
    }
    setSessionId(res.sessionId);
    setStatus(nextStatus);
    setFeedback({
      type: 'ok',
      text:
        nextStatus === 'publie'
          ? 'Résultats publiés et visibles sur Podium.'
          : 'Brouillon enregistré (non visible publiquement).',
    });
  };

  if (loading) {
    return (
      <div className="p-6 rounded-xl bg-surface border border-[#353535] text-xs text-foreground/60 flex items-center gap-2">
        <Loader2 className="w-4 h-4 animate-spin text-primary" />
        <span>Chargement des courses et paramètres...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="p-4 rounded-xl bg-surface border border-[#353535] grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
        <label className="space-y-1">
          <span className="text-[10px] font-mono uppercase text-foreground/60 block">Course publiée</span>
          <select
            value={eventId}
            onChange={(e) => {
              const ev = events.find((item) => item.id === e.target.value);
              setEventId(e.target.value);
              setCategoryName(ev?.categories[0] || 'Général');
            }}
            className="w-full bg-background border border-[#353535] rounded px-2.5 py-2 text-white"
          >
            {events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.event_date} - {ev.title}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1">
          <span className="text-[10px] font-mono uppercase text-foreground/60 block">Catégorie</span>
          <select
            value={categoryName}
            onChange={(e) => setCategoryName(e.target.value)}
            className="w-full bg-background border border-[#353535] rounded px-2.5 py-2 text-white"
          >
            {(currentEvent?.categories || ['Général']).map((cat) => (
              <option key={cat} value={cat}>{cat}</option>
            ))}
          </select>
        </label>

        <label className="space-y-1">
          <span className="text-[10px] font-mono uppercase text-foreground/60 block">Type de championnat / barème</span>
          <select
            value={titleId}
            onChange={(e) => setTitleId(e.target.value)}
            className="w-full bg-background border border-[#353535] rounded px-2.5 py-2 text-white"
          >
            {titles.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} ({t.registration_mode})
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="inline-flex items-center gap-2">
          <Trophy className="w-4 h-4 text-primary" />
          <span className="text-foreground/75">
            Statut actuel :{' '}
            <strong className={status === 'publie' ? 'text-emerald-300' : 'text-amber-300'}>
              {status === 'publie' ? 'Publié' : 'Brouillon'}
            </strong>
          </span>
          {currentEvent && (
            <span className="text-foreground/50 font-mono">Saison {currentEvent.season_year}</span>
          )}
        </div>
      </div>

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

      <FinalGroupEditor
        groups={groups}
        members={members}
        entryType={entryType}
        pointsScale={pointsScale}
        onChange={setGroups}
      />

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => handleSave('brouillon')}
          disabled={saving}
          className="min-h-[44px] px-4 py-2 rounded-lg border border-[#353535] bg-surface hover:bg-surface-high text-white text-xs font-bold uppercase inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          <span>Enregistrer brouillon</span>
        </button>

        <button
          type="button"
          onClick={() => handleSave('publie')}
          disabled={saving}
          className="min-h-[44px] px-4 py-2 rounded-lg bg-primary text-black hover:bg-primary/90 text-xs font-bold uppercase inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          <span>Publier les résultats</span>
        </button>
      </div>

      <ResultsImportPlaceholder />
    </div>
  );
}
