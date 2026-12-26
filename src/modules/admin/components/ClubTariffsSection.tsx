'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { Plus, Save, Power, Tag, AlertCircle, CheckCircle2 } from 'lucide-react';
import {
  ClubTariffCategory,
  ClubTariffItem,
  getClubTariffs,
  upsertClubTariff,
  toggleClubTariffActive,
} from '@/modules/payments/club-tariffs-actions';

interface Props {
  canEdit: boolean;
}

const CATEGORIES: Array<{ value: ClubTariffCategory; label: string }> = [
  { value: 'COURSE', label: 'Course' },
  { value: 'OPTION', label: 'Option' },
  { value: 'DIVERS', label: 'Divers' },
];

export default function ClubTariffsSection({ canEdit }: Props) {
  const [items, setItems] = useState<ClubTariffItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState<ClubTariffCategory>('COURSE');
  const [label, setLabel] = useState('');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('0');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; type: 'ok' | 'err' } | null>(null);

  const loadTariffs = useCallback(async () => {
    setLoading(true);
    const res = await getClubTariffs();
    if (res.error) setFeedback({ text: res.error, type: 'err' });
    else setItems(res.data);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadTariffs();
  }, [loadTariffs]);

  const resetForm = () => {
    setEditingId(null);
    setCategory('COURSE');
    setLabel('');
    setDescription('');
    setAmount('0');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    setSaving(true);
    const res = await upsertClubTariff({
      id: editingId || undefined,
      category,
      label,
      description: description || null,
      amount: Number(amount),
      is_active: true,
      display_order: 0,
    });
    setSaving(false);
    if (!res.success) {
      setFeedback({ text: res.error || 'Erreur enregistrement.', type: 'err' });
      return;
    }
    setFeedback({ text: editingId ? 'Tarif mis à jour.' : 'Tarif ajouté.', type: 'ok' });
    resetForm();
    loadTariffs();
    setTimeout(() => setFeedback(null), 3500);
  };

  const handleToggle = async (item: ClubTariffItem) => {
    if (!canEdit) return;
    const res = await toggleClubTariffActive(item.id, !item.is_active);
    if (!res.success) setFeedback({ text: res.error || 'Erreur statut.', type: 'err' });
    else loadTariffs();
  };

  return (
    <div className="p-5 rounded-xl bg-surface border border-[#353535] space-y-4 font-mono text-xs">
      <div className="flex items-center gap-2 border-b border-[#353535] pb-3">
        <Tag className="w-4 h-4 text-primary" />
        <div>
          <h3 className="font-anybody font-bold text-sm uppercase text-white tracking-wider">
            Autres tarifs du club (Courses, Options, Divers)
          </h3>
          <p className="text-[11px] text-foreground/50">
            Les cotisations annuelles restent gérées exclusivement dans la grille ci-dessus (sbc_membership_pricing).
          </p>
        </div>
      </div>

      {feedback && (
        <div className={`p-2.5 rounded-lg border flex items-center gap-2 ${feedback.type === 'ok' ? 'bg-primary/10 border-primary/30 text-primary' : 'bg-secondary/15 border-secondary/40 text-secondary'}`}>
          {feedback.type === 'ok' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
          <span>{feedback.text}</span>
        </div>
      )}

      {canEdit && (
        <form onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 bg-background border border-[#353535] p-3 rounded-xl">
          <select value={category} onChange={(e) => setCategory(e.target.value as ClubTariffCategory)} className="sm:col-span-2 bg-surface border border-[#353535] rounded px-2 py-1.5 text-white">
            {CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
          <input spellCheck={true} lang="fr" type="text" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Libellé (ex: Engagement course)" required className="sm:col-span-4 bg-surface border border-[#353535] rounded px-2.5 py-1.5 text-white" />
          <input type="number" step="0.01" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} required className="sm:col-span-2 bg-surface border border-[#353535] rounded px-2.5 py-1.5 text-white font-bold" />
          <input spellCheck={true} lang="fr" type="text" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Description (optionnel)" className="sm:col-span-2 bg-surface border border-[#353535] rounded px-2.5 py-1.5 text-foreground/80" />
          <div className="sm:col-span-2 flex gap-1.5">
            <button type="submit" disabled={saving} className="flex-1 px-2.5 py-1.5 rounded bg-primary text-black font-bold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50">
              {editingId ? <Save className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
              <span>{editingId ? 'MAJ' : 'Ajouter'}</span>
            </button>
            {editingId && (
              <button type="button" onClick={resetForm} className="px-2 py-1.5 rounded border border-[#353535] text-foreground/60 hover:text-white cursor-pointer">X</button>
            )}
          </div>
        </form>
      )}

      {loading ? (
        <p className="text-foreground/40 py-4 text-center">Chargement des tarifs...</p>
      ) : items.length === 0 ? (
        <p className="text-foreground/40 py-4 text-center">Aucun tarif additionnel enregistré.</p>
      ) : (
        <div className="divide-y divide-[#353535]/50 border border-[#353535] rounded-xl overflow-hidden">
          {items.map((t) => (
            <div key={t.id} className={`p-3 flex flex-wrap items-center justify-between gap-2 ${t.is_active ? 'bg-background/40' : 'bg-surface-dim opacity-60'}`}>
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-primary/15 text-primary border border-primary/30">{t.category}</span>
                  <span className="font-sans font-bold text-white text-xs">{t.label}</span>
                  {!t.is_active && <span className="text-[9px] uppercase text-secondary font-bold">Inactif</span>}
                </div>
                {t.description && <p className="text-[10px] text-foreground/50">{t.description}</p>}
              </div>
              <div className="flex items-center gap-2">
                <span className="font-anybody font-black text-sm text-primary">{Number(t.amount).toFixed(2)} €</span>
                {canEdit && (
                  <>
                    <button type="button" onClick={() => { setEditingId(t.id); setCategory(t.category); setLabel(t.label); setDescription(t.description || ''); setAmount(String(t.amount)); }} className="px-2 py-1 rounded border border-[#353535] text-foreground/70 hover:text-white cursor-pointer">Modifier</button>
                    <button type="button" onClick={() => handleToggle(t)} className="p-1.5 rounded border border-[#353535] text-foreground/60 hover:text-primary cursor-pointer" title={t.is_active ? 'Désactiver' : 'Réactiver'}>
                      <Power className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
