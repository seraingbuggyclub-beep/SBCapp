'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Eye,
  Loader2,
  RotateCcw,
  Save,
  ShieldCheck,
} from 'lucide-react';
import {
  getReferentEngagementConfig,
  resetAllReferentsEngagement,
  updateReferentEngagementConfig,
} from '@/modules/members/actions/referent-engagement-actions';
import {
  DEFAULT_REFERENT_ENGAGEMENT_CONFIG,
  ReferentEngagementConfig,
} from '@/modules/members/schemas/referent-engagement.schema';
import ReferentEngagementContent from '@/modules/members/components/ReferentEngagementContent';
import type { MemberAssignedKey } from '@/types/models';

const SAMPLE_PREVIEW_KEYS: MemberAssignedKey[] = [
  {
    id: 'preview-key-1',
    member_id: 'preview',
    item_name: 'Clé cadenas portail',
    item_code: null,
    given_at: new Date().toISOString().split('T')[0],
    returned_at: null,
    given_by: null,
    notes: 'Exemple de matériel affiché automatiquement',
    created_at: new Date().toISOString(),
  },
];

const SECTION_FIELDS = [
  { num: 1, titleKey: 'section_1_title', bodyKey: 'section_1_body', label: 'Section 1' },
  { num: 2, titleKey: 'section_2_title', bodyKey: 'section_2_body', label: 'Section 2' },
  { num: 3, titleKey: 'section_3_title', bodyKey: 'section_3_body', label: 'Section 3' },
  { num: 4, titleKey: 'section_4_title', bodyKey: 'section_4_body', label: 'Section 4' },
  { num: 5, titleKey: 'section_5_title', bodyKey: 'section_5_body', label: 'Section 5' },
] as const;

const INPUT_CLS =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-primary focus:outline-none';

export default function AdminReferentEngagementEditor() {
  const [form, setForm] = useState<ReferentEngagementConfig>(
    DEFAULT_REFERENT_ENGAGEMENT_CONFIG
  );
  const [isFallback, setIsFallback] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  const loadConfig = useCallback(async () => {
    setLoading(true);
    const res = await getReferentEngagementConfig();
    setForm(res.data);
    setIsFallback(res.isFallback);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadConfig();
  }, [loadConfig]);

  const setField = (key: keyof ReferentEngagementConfig, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    const res = await updateReferentEngagementConfig(form);
    setSaving(false);
    if (!res.success || !res.data) {
      setFeedback({ type: 'err', text: res.error || 'Erreur lors de la sauvegarde.' });
      return;
    }
    setForm(res.data);
    setIsFallback(false);
    setFeedback({
      type: 'ok',
      text: 'Texte enregistré. Aucune revalidation n’a été forcée automatiquement.',
    });
  };

  const handleResetAll = async () => {
    setResetting(true);
    setFeedback(null);
    const res = await resetAllReferentsEngagement(form.version);
    setResetting(false);
    setConfirmResetOpen(false);
    if (!res.success) {
      setFeedback({ type: 'err', text: res.error || 'Erreur lors de la réinitialisation.' });
      return;
    }
    setFeedback({
      type: 'ok',
      text: `${res.count ?? 0} référent(s) devront revalider l'engagement lors de leur prochaine connexion sur /dashboard.`,
    });
  };

  if (loading) {
    return (
      <div className="p-6 rounded-xl border border-slate-200 bg-white text-sm text-slate-600 flex items-center gap-2">
        <Loader2 className="w-4 h-4 animate-spin" />
        <span>Chargement de l&apos;engagement référent...</span>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {isFallback && (
        <div className="p-3 rounded-lg border border-amber-300 bg-amber-50 text-amber-900 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>
            Texte par défaut 2026-V1 affiché (table <code>referent_engagement_config</code> non initialisée ou vide).
          </span>
        </div>
      )}

      {feedback && (
        <div
          className={`p-3 rounded-lg border text-xs font-medium ${
            feedback.type === 'ok'
              ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
              : 'border-red-300 bg-red-50 text-red-800'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
        <form
          onSubmit={handleSave}
          className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="sm:col-span-2 space-y-1 text-xs font-semibold text-slate-700">
              <span>Titre</span>
              <input
                type="text"
                required
                value={form.title}
                onChange={(e) => setField('title', e.target.value)}
                className={INPUT_CLS}
              />
            </label>
            <label className="space-y-1 text-xs font-semibold text-slate-700">
              <span>Version</span>
              <input
                type="text"
                required
                value={form.version}
                onChange={(e) => setField('version', e.target.value)}
                className={INPUT_CLS}
              />
            </label>
          </div>

          <label className="block space-y-1 text-xs font-semibold text-slate-700">
            <span>Introduction ({'{prenom}'} et {'{nom}'} remplacés automatiquement)</span>
            <textarea
              rows={2}
              required
              value={form.intro}
              onChange={(e) => setField('intro', e.target.value)}
              className={INPUT_CLS}
            />
          </label>

          {SECTION_FIELDS.map(({ num, titleKey, bodyKey, label }) => (
            <div key={num} className="space-y-2 p-3 rounded-lg border border-slate-200 bg-slate-50/70">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                {label}
              </div>
              <input
                type="text"
                required
                value={form[titleKey]}
                onChange={(e) => setField(titleKey, e.target.value)}
                className={INPUT_CLS}
              />
              <textarea
                rows={2}
                required
                value={form[bodyKey]}
                onChange={(e) => setField(bodyKey, e.target.value)}
                className={INPUT_CLS}
              />
              {num === 2 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  <input
                    type="text"
                    required
                    value={form.keys_block_title}
                    onChange={(e) => setField('keys_block_title', e.target.value)}
                    placeholder="Titre bloc matériel"
                    className={INPUT_CLS}
                  />
                  <input
                    type="text"
                    required
                    value={form.keys_empty_label}
                    onChange={(e) => setField('keys_empty_label', e.target.value)}
                    placeholder="Message si aucun matériel"
                    className={INPUT_CLS}
                  />
                </div>
              )}
            </div>
          ))}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="sm:col-span-2 space-y-1 text-xs font-semibold text-slate-700">
              <span>Libellé case à cocher</span>
              <input
                type="text"
                required
                value={form.checkbox_label}
                onChange={(e) => setField('checkbox_label', e.target.value)}
                className={INPUT_CLS}
              />
            </label>
            <label className="space-y-1 text-xs font-semibold text-slate-700">
              <span>Texte du bouton</span>
              <input
                type="text"
                required
                value={form.submit_label}
                onChange={(e) => setField('submit_label', e.target.value)}
                className={INPUT_CLS}
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200">
            <button
              type="submit"
              disabled={saving}
              className="min-h-[42px] px-4 py-2 rounded-lg bg-primary text-black hover:bg-primary/90 text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Enregistrement...' : 'Enregistrer'}</span>
            </button>

            <button
              type="button"
              onClick={() => setConfirmResetOpen((v) => !v)}
              disabled={resetting}
              className="min-h-[42px] px-4 py-2 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Demander à tous les référents de revalider</span>
            </button>
          </div>

          {confirmResetOpen && (
            <div className="p-3 rounded-lg border border-amber-300 bg-amber-50 space-y-2 text-xs text-amber-950">
              <p className="font-semibold">
                Confirmer la réinitialisation pour tous les référents ayant déjà validé ?
              </p>
              <p className="text-[11px]">
                Ils verront la modale bloquante sur <code>/dashboard</code> à leur prochaine connexion.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleResetAll}
                  disabled={resetting}
                  className="px-3 py-1.5 rounded bg-amber-600 hover:bg-amber-700 text-white font-bold cursor-pointer disabled:opacity-60"
                >
                  {resetting ? 'Réinitialisation...' : 'Oui, demander la revalidation'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmResetOpen(false)}
                  className="px-3 py-1.5 rounded border border-slate-300 bg-white text-slate-700 cursor-pointer"
                >
                  Annuler
                </button>
              </div>
            </div>
          )}
        </form>

        <div className="rounded-xl border border-[#353535] bg-[#0f0f0f] text-white p-5 space-y-4">
          <div className="flex items-center gap-2 text-primary text-xs font-bold uppercase tracking-wider border-b border-[#353535] pb-3">
            <Eye className="w-4 h-4" />
            <span>Aperçu direct (vue référent)</span>
          </div>
          <div className="flex items-center gap-2 text-primary">
            <ShieldCheck className="w-5 h-5 shrink-0" />
            <div>
              <div className="font-anybody font-black text-lg uppercase text-white">
                {form.title}
              </div>
              <div className="text-[10px] font-mono uppercase tracking-wider">
                Seraing Buggy Club ASBL • Version {form.version}
              </div>
            </div>
          </div>
          <ReferentEngagementContent
            member={{ first_name: 'Prénom', last_name: 'Nom' }}
            activeKeys={SAMPLE_PREVIEW_KEYS}
            config={form}
          />
        </div>
      </div>
    </div>
  );
}
