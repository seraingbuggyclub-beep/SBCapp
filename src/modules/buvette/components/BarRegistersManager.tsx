'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Coins,
  Pencil,
  Check,
  X,
  ArrowDownLeft,
  ArrowUpRight,
  SlidersHorizontal,
  Users,
  User,
  RefreshCw,
} from 'lucide-react';
import {
  getBarRegisters,
  updateBarRegisterName,
  recordRegisterCashMovement,
  getRegisterCashMovements,
  getWitnessCandidates,
} from '../actions/register-actions';
import type {
  BarRegisterCashMovementItem,
  BarRegisterItem,
} from '../schemas/register.schema';

export default function BarRegistersManager() {
  const [registers, setRegisters] = useState<BarRegisterItem[]>([]);
  const [movements, setMovements] = useState<BarRegisterCashMovementItem[]>([]);
  const [witnesses, setWitnesses] = useState<{ id: string; label: string; role: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ text: string; type: 'ok' | 'err' } | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');

  const [mvtRegId, setMvtRegId] = useState<string>('');
  const [mvtType, setMvtType] = useState<'FLOAT_IN' | 'SKIM_OUT' | 'ADJUSTMENT'>('SKIM_OUT');
  const [mvtAmount, setMvtAmount] = useState('');
  const [countedWithRef, setCountedWithRef] = useState(false);
  const [witnessId, setWitnessId] = useState('');
  const [mvtNote, setMvtNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    const [regRes, mvtRes, witRes] = await Promise.all([
      getBarRegisters(),
      getRegisterCashMovements(),
      getWitnessCandidates(),
    ]);
    const list = regRes.registers || [];
    setRegisters(list);
    setMovements(mvtRes.movements || []);
    setWitnesses(witRes.members || []);
    if (!mvtRegId && list.length > 0) setMvtRegId(list[0].id);
    setLoading(false);
  }, [mvtRegId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const totalCash = registers.reduce((sum, r) => sum + r.current_float, 0);

  const handleRename = async (id: string) => {
    const res = await updateBarRegisterName(id, editingName);
    if (!res.success) {
      setFeedback({ text: res.error || 'Erreur renommage.', type: 'err' });
      return;
    }
    setEditingId(null);
    setFeedback({ text: 'Nom de caisse mis à jour.', type: 'ok' });
    loadAll();
  };

  const handleMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(mvtAmount.replace(',', '.'));
    if (!mvtRegId || !Number.isFinite(numeric) || numeric <= 0) {
      setFeedback({ text: 'Caisse ou montant invalide.', type: 'err' });
      return;
    }
    if (countedWithRef && !witnessId) {
      setFeedback({ text: 'Sélectionnez le référent témoin pour un comptage à deux.', type: 'err' });
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    const res = await recordRegisterCashMovement({
      registerId: mvtRegId,
      type: mvtType,
      amount: numeric,
      countedWithReferent: countedWithRef,
      witnessMemberId: countedWithRef ? witnessId : null,
      note: mvtNote.trim() || undefined,
      createAccounting: mvtType === 'SKIM_OUT',
    });
    setSubmitting(false);

    if (!res.success) {
      setFeedback({ text: res.error || 'Erreur opération.', type: 'err' });
      return;
    }
    setMvtAmount('');
    setMvtNote('');
    setCountedWithRef(false);
    setWitnessId('');
    setFeedback({ text: 'Mouvement enregistré avec traçabilité.', type: 'ok' });
    loadAll();
  };

  return (
    <div className="space-y-5 font-mono text-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-anybody font-black text-lg uppercase text-white">
            Gestion des 5 Caisses Espèces
          </h2>
          <p className="text-foreground/50">
            Total cumulé : <strong className="text-primary">{totalCash.toFixed(2)} €</strong>
          </p>
        </div>
        <button
          type="button"
          onClick={loadAll}
          disabled={loading}
          className="px-3 py-2 rounded-lg bg-surface border border-[#353535] hover:border-primary text-foreground/80 flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Actualiser</span>
        </button>
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-xl border ${
            feedback.type === 'ok'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-secondary/15 border-secondary/40 text-secondary'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Cartes des 5 caisses */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {registers.map((reg) => (
          <div
            key={reg.id}
            className={`p-3.5 rounded-xl bg-surface border space-y-2 shadow-[3px_3px_0px_#000] ${
              reg.is_admin_register ? 'border-primary/40' : 'border-[#353535]'
            }`}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-[10px] uppercase font-bold text-foreground/50">
                {reg.code}
              </span>
              {editingId === reg.id ? (
                <div className="flex items-center gap-1">
                  <button type="button" onClick={() => handleRename(reg.id)} className="text-emerald-400 cursor-pointer">
                    <Check className="w-3.5 h-3.5" />
                  </button>
                  <button type="button" onClick={() => setEditingId(null)} className="text-foreground/50 cursor-pointer">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(reg.id);
                    setEditingName(reg.name);
                  }}
                  className="text-foreground/40 hover:text-primary cursor-pointer"
                  title="Renommer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {editingId === reg.id ? (
              <input
                type="text"
                value={editingName}
                onChange={(e) => setEditingName(e.target.value)}
                className="w-full bg-background border border-primary/50 rounded px-2 py-1 text-white text-xs"
              />
            ) : (
              <div className="font-anybody font-bold text-sm text-white truncate">{reg.name}</div>
            )}

            <div className="flex items-center gap-1.5 text-primary font-anybody font-black text-xl">
              <Coins className="w-4 h-4 shrink-0" />
              <span>{reg.current_float.toFixed(2)} €</span>
            </div>
          </div>
        ))}
      </div>

      {/* Formulaire Fond de caisse / Ponction banque / Ajustement */}
      <form
        onSubmit={handleMovement}
        className="p-4 rounded-xl bg-surface border border-[#353535] space-y-3"
      >
        <h3 className="font-anybody font-bold text-sm uppercase text-white flex items-center gap-2">
          <SlidersHorizontal className="w-4 h-4 text-primary" />
          <span>Enregistrer un Fond de Caisse ou une Ponction Banque</span>
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <select
            value={mvtRegId}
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
            {submitting ? 'Enregistrement...' : 'Valider le mouvement'}
          </button>
        </div>
      </form>

      {/* Historique traçable */}
      <div className="bg-surface rounded-xl border border-[#353535] overflow-hidden">
        <div className="px-4 py-2.5 border-b border-[#353535] text-[11px] uppercase font-bold text-foreground/60">
          Historique récent des mouvements &amp; comptages
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <tbody className="divide-y divide-[#353535]/50">
              {movements.length === 0 ? (
                <tr><td className="px-4 py-6 text-center text-foreground/40">Aucun mouvement enregistré.</td></tr>
              ) : (
                movements.map((m) => (
                  <tr key={m.id} className="hover:bg-surface-high/30">
                    <td className="px-3 py-2 text-foreground/60 whitespace-nowrap">
                      {new Date(m.created_at).toLocaleString('fr-BE')}
                    </td>
                    <td className="px-3 py-2 text-white font-bold">{m.register_name}</td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      {m.type === 'SKIM_OUT' ? (
                        <span className="inline-flex items-center gap-1 text-secondary">
                          <ArrowUpRight className="w-3.5 h-3.5" />-{m.amount.toFixed(2)} €
                        </span>
                      ) : m.type === 'FLOAT_IN' ? (
                        <span className="inline-flex items-center gap-1 text-emerald-400">
                          <ArrowDownLeft className="w-3.5 h-3.5" />+{m.amount.toFixed(2)} €
                        </span>
                      ) : (
                        <span className="text-primary">{m.amount.toFixed(2)} € (ajust.)</span>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      {m.counted_with_referent ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/30 text-emerald-300">
                          <Users className="w-3 h-3" />
                          Compté à 2 avec {m.witness_name || 'Référent'}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/10 border border-amber-500/30 text-amber-300">
                          <User className="w-3 h-3" />
                          Compté par admin seul
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-foreground/50">{m.note || '-'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
