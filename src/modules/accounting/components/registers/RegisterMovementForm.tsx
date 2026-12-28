'use client';

import React, { useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import type { BarRegisterItem } from '@/modules/buvette/schemas/register.schema';

interface RegisterMovementFormProps {
  registers: BarRegisterItem[];
  witnesses: { id: string; label: string; role: string }[];
  onSubmit: (payload: {
    registerId: string;
    type: 'FLOAT_IN' | 'SKIM_OUT' | 'ADJUSTMENT';
    amount: number;
    countedWithReferent: boolean;
    witnessMemberId: string | null;
    note?: string;
  }) => Promise<boolean>;
}

export default function RegisterMovementForm({
  registers,
  witnesses,
  onSubmit,
}: RegisterMovementFormProps) {
  const [mvtRegId, setMvtRegId] = useState<string>(registers[0]?.id || '');
  const [mvtType, setMvtType] = useState<'FLOAT_IN' | 'SKIM_OUT' | 'ADJUSTMENT'>('SKIM_OUT');
  const [mvtAmount, setMvtAmount] = useState('');
  const [countedWithRef, setCountedWithRef] = useState(false);
  const [witnessId, setWitnessId] = useState('');
  const [mvtNote, setMvtNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const selectedRegId = mvtRegId || registers[0]?.id || '';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    const numeric = Number(mvtAmount.replace(',', '.'));
    if (!selectedRegId || !Number.isFinite(numeric) || numeric <= 0) {
      setLocalError('Sélectionnez une caisse et un montant strictement positif.');
      return;
    }
    if (countedWithRef && !witnessId) {
      setLocalError('Sélectionnez le référent témoin pour un comptage à deux.');
      return;
    }

    setSubmitting(true);
    const ok = await onSubmit({
      registerId: selectedRegId,
      type: mvtType,
      amount: numeric,
      countedWithReferent: countedWithRef,
      witnessMemberId: countedWithRef ? witnessId : null,
      note: mvtNote.trim() || undefined,
    });
    setSubmitting(false);

    if (ok) {
      setMvtAmount('');
      setMvtNote('');
      setCountedWithRef(false);
      setWitnessId('');
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="p-4 rounded-xl bg-surface border border-[#353535] space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-anybody font-bold text-sm uppercase text-white flex items-center gap-2">
          <SlidersHorizontal className="w-4 h-4 text-primary" />
          <span>Enregistrer un Fond de Caisse ou une Ponction Banque</span>
        </h3>
        <span className="text-[10px] text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded px-2 py-0.5">
          Créé en attente de validation admin
        </span>
      </div>

      {localError && (
        <div className="p-2 rounded-lg bg-secondary/15 border border-secondary/40 text-secondary text-[11px]">
          {localError}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        <select
          value={selectedRegId}
          onChange={(e) => setMvtRegId(e.target.value)}
          className="bg-background border border-[#353535] rounded-lg px-2.5 py-2 text-white"
        >
          {registers.map((r) => (
            <option key={r.id} value={r.id}>{r.name}</option>
          ))}
        </select>

        <select
          value={mvtType}
          onChange={(e) => setMvtType(e.target.value as 'FLOAT_IN' | 'SKIM_OUT' | 'ADJUSTMENT')}
          className="bg-background border border-[#353535] rounded-lg px-2.5 py-2 text-white"
        >
          <option value="SKIM_OUT">Ponction banque (sortie)</option>
          <option value="FLOAT_IN">Fond de caisse (entrée)</option>
          <option value="ADJUSTMENT">Ajustement solde</option>
        </select>

        <input
          type="number"
          step="0.01"
          placeholder="Montant (€)"
          value={mvtAmount}
          onChange={(e) => setMvtAmount(e.target.value)}
          className="bg-background border border-[#353535] rounded-lg px-2.5 py-2 text-white"
        />

        <input
          type="text"
          placeholder="Note / référence..."
          value={mvtNote}
          onChange={(e) => setMvtNote(e.target.value)}
          className="bg-background border border-[#353535] rounded-lg px-2.5 py-2 text-white"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 cursor-pointer text-foreground/90">
            <input
              type="checkbox"
              checked={countedWithRef}
              onChange={(e) => setCountedWithRef(e.target.checked)}
              className="rounded border-[#444] text-primary"
            />
            <span>Compté à 2 avec un référent témoin</span>
          </label>

          {countedWithRef && (
            <select
              value={witnessId}
              onChange={(e) => setWitnessId(e.target.value)}
              className="bg-background border border-primary/40 rounded-lg px-2.5 py-1.5 text-white text-xs"
            >
              <option value="">-- Sélectionner témoin --</option>
              {witnesses.map((w) => (
                <option key={w.id} value={w.id}>{w.label}</option>
              ))}
            </select>
          )}
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="premium-btn px-4 py-2 text-xs cursor-pointer disabled:opacity-50"
        >
          {submitting ? 'Enregistrement...' : 'Soumettre pour validation'}
        </button>
      </div>
    </form>
  );
}
