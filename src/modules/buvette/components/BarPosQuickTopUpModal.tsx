'use client';

import React, { useState } from 'react';
import { Banknote, QrCode, Wallet, X } from 'lucide-react';
import { MemberBalanceItem } from '@/types/models';
import { topUpMemberWallet } from '../actions';
import { computeNetBarBalance, formatNetBarBalance } from '../utils/balance';
import ModalPortal from '@/components/ui/ModalPortal';

interface BarPosQuickTopUpModalProps {
  member: MemberBalanceItem;
  sessionOpen: boolean;
  onClose: () => void;
  onSuccess: (message: string) => void | Promise<void>;
}

export default function BarPosQuickTopUpModal({
  member,
  sessionOpen,
  onClose,
  onSuccess,
}: BarPosQuickTopUpModalProps) {
  const netBalance = computeNetBarBalance(member.wallet_balance, member.tab_balance);
  const [amount, setAmount] = useState<string>(
    netBalance < 0 ? Math.abs(netBalance).toFixed(2) : '20'
  );
  const [method, setMethod] = useState<'ESPECES' | 'PAYCONIQ'>('ESPECES');
  const [note, setNote] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;

    const amountNum = Number(amount);
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      setErrorMsg('Le montant doit être strictement supérieur à 0 €.');
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    const res = await topUpMemberWallet(
      member.id,
      amountNum,
      method === 'ESPECES' ? 'Espèces' : 'Payconiq',
      note
    );
    setLoading(false);

    if (!res.success) {
      setErrorMsg(res.error || "Erreur lors de l'opération.");
      return;
    }

    const updatedNet =
      res.newBalance !== undefined ? res.newBalance : netBalance + amountNum;
    const label = method === 'ESPECES' ? 'Espèces' : 'Payconiq';
    await onSuccess(
      `Recharge de ${amountNum.toFixed(2)} € (${label}) enregistrée pour ${member.first_name} ${member.last_name}. Nouveau solde : ${formatNetBarBalance(updatedNet)}`
    );
    onClose();
  };

  return (
    <ModalPortal onClose={onClose} overlayClassName="bg-black/85 backdrop-blur-md">
      <form
        onSubmit={handleSubmit}
        className="relative w-full max-w-sm bg-[#121212] border border-[#353535] rounded-2xl p-5 space-y-4 font-mono text-xs shadow-[0_0_50px_rgba(0,0,0,0.9)]"
      >
        <div className="flex items-center justify-between border-b border-[#353535] pb-3">
          <div className="flex items-center gap-2 text-primary">
            <Wallet className="w-4 h-4" />
            <h3 className="font-anybody font-bold text-sm uppercase text-white sport-skew">
              Recharger / Régler ardoise
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-foreground/40 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 rounded-xl bg-surface border border-[#353535] space-y-1">
          <strong className="text-white text-sm font-sans block">
            {member.first_name} {member.last_name}
          </strong>
          <div className="text-[11px] text-foreground/70">
            Solde actuel :{' '}
            <strong className={netBalance < 0 ? 'text-amber-300' : netBalance > 0 ? 'text-emerald-400' : 'text-white'}>
              {formatNetBarBalance(netBalance)}
            </strong>
          </div>
        </div>

        {errorMsg && (
          <div className="p-2.5 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-200 text-[11px]">
            {errorMsg}
          </div>
        )}

        <div className="space-y-1.5">
          <label className="text-foreground/70 block font-bold">Montant reçu (€) :</label>
          <input
            type="number"
            step="0.50"
            min="0.50"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="w-full bg-surface border border-[#353535] rounded-xl px-3 py-2 text-lg font-bold text-primary focus:outline-none focus:border-primary"
            required
            autoFocus
          />
          <div className="grid grid-cols-4 gap-1.5 pt-1">
            {[10, 20, 30, 50].map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setAmount(v.toString())}
                className="py-1 rounded bg-surface hover:bg-surface-high border border-[#353535] text-white font-bold cursor-pointer"
              >
                {v} €
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-foreground/70 block font-bold">Mode de paiement :</label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setMethod('ESPECES')}
              className={`p-2.5 rounded-xl border flex items-center justify-center gap-1.5 font-bold cursor-pointer transition-colors ${
                method === 'ESPECES'
                  ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                  : 'bg-surface border-[#353535] text-foreground/60 hover:text-white'
              }`}
            >
              <Banknote className="w-4 h-4" />
              <span>Espèces</span>
            </button>
            <button
              type="button"
              onClick={() => setMethod('PAYCONIQ')}
              className={`p-2.5 rounded-xl border flex items-center justify-center gap-1.5 font-bold cursor-pointer transition-colors ${
                method === 'PAYCONIQ'
                  ? 'bg-pink-500/20 border-pink-500/50 text-pink-300'
                  : 'bg-surface border-[#353535] text-foreground/60 hover:text-white'
              }`}
            >
              <QrCode className="w-4 h-4" />
              <span>Payconiq</span>
            </button>
          </div>
          {method === 'ESPECES' && (
            <p className="text-[10px] text-foreground/50">
              {sessionOpen
                ? 'Rattaché à la session ouverte et inclus dans le montant espèces attendu (Z).'
                : 'Aucune session de caisse ouverte : le mouvement sera enregistré hors session.'}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label className="text-foreground/70 block font-bold">Note (optionnel) :</label>
          <input spellCheck={true} lang="fr"
            type="text"
            maxLength={300}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Ex: Cash buvette ou acompte ardoise"
            className="w-full bg-surface border border-[#353535] rounded-xl px-3 py-2 text-xs text-white placeholder-foreground/35 focus:outline-none focus:border-primary"
          />
        </div>

        <div className="pt-2 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-surface border border-[#353535] text-foreground/70 hover:text-white cursor-pointer"
          >
            Annuler
          </button>
          <button
            type="submit"
            disabled={loading}
            className="px-5 py-2 rounded-xl bg-primary text-black font-anybody font-black uppercase text-xs hover:bg-secondary hover:text-white transition-colors cursor-pointer disabled:opacity-50 sport-skew"
          >
            <span className="transform skew-x-8">
              {loading ? 'Enregistrement...' : 'Valider'}
            </span>
          </button>
        </div>
      </form>
    </ModalPortal>
  );
}
