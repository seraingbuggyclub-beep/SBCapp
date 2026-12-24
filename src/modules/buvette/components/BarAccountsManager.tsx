'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { MemberBalanceItem } from '@/types/models';
import { getMembersBalancesList, topUpMemberWallet } from '../actions';
import { computeNetBarBalance, formatNetBarBalance } from '../utils/balance';
import BarAccountsSplitLists, { MemberNetBalanceEntry } from './BarAccountsSplitLists';
import ModalPortal from '@/components/ui/ModalPortal';
import { Coins, RefreshCw, Search, X } from 'lucide-react';

export default function BarAccountsManager() {
  const [members, setMembers] = useState<MemberBalanceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [msg, setMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const [selected, setSelected] = useState<MemberNetBalanceEntry | null>(null);
  const [actionAmount, setActionAmount] = useState<string>('20');
  const [actionMethod, setActionMethod] = useState<string>('Virement');
  const [actionLoading, setActionLoading] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    const res = await getMembersBalancesList();
    setMembers(res.data || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const { debts, credits, totalDebts, totalCredits } = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    const debtRows: MemberNetBalanceEntry[] = [];
    const creditRows: MemberNetBalanceEntry[] = [];
    let debtsSum = 0;
    let creditsSum = 0;

    for (const member of members) {
      const match =
        q === '' ||
        `${member.first_name} ${member.last_name}`.toLowerCase().includes(q) ||
        member.email.toLowerCase().includes(q) ||
        Boolean(member.phone && member.phone.includes(q));
      if (!match) continue;

      const netBalance = computeNetBarBalance(member.wallet_balance, member.tab_balance);
      if (netBalance < 0) {
        debtRows.push({ member, netBalance });
        debtsSum += Math.abs(netBalance);
      } else if (netBalance > 0) {
        creditRows.push({ member, netBalance });
        creditsSum += netBalance;
      }
    }

    debtRows.sort((a, b) => Math.abs(b.netBalance) - Math.abs(a.netBalance));
    creditRows.sort((a, b) => b.netBalance - a.netBalance);

    return {
      debts: debtRows,
      credits: creditRows,
      totalDebts: Number(debtsSum.toFixed(2)),
      totalCredits: Number(creditsSum.toFixed(2)),
    };
  }, [members, searchQuery]);

  const openModal = (member: MemberBalanceItem, netBalance: number) => {
    setSelected({ member, netBalance });
    setActionAmount(netBalance < 0 ? Math.abs(netBalance).toFixed(2) : '20');
  };

  const handleExecuteCredit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;

    const amountNum = Number(actionAmount);
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      setMsg({ text: 'Le montant doit être strictement supérieur à 0 €.', type: 'error' });
      return;
    }

    setActionLoading(true);
    setMsg(null);
    const res = await topUpMemberWallet(selected.member.id, amountNum, actionMethod);
    setActionLoading(false);

    if (res.success) {
      const newBal =
        res.newBalance !== undefined ? res.newBalance : selected.netBalance + amountNum;
      setMsg({
        text: `Compte de ${selected.member.first_name} ${selected.member.last_name} mis à jour (${actionMethod}). Nouveau solde : ${formatNetBarBalance(newBal)}`,
        type: 'success',
      });
      setSelected(null);
      loadData();
    } else {
      setMsg({ text: res.error || "Erreur lors de l'opération", type: 'error' });
    }
  };

  const netGlobal = Number((totalCredits - totalDebts).toFixed(2));

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Barre recherche + balance nette */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-surface p-3.5 rounded-xl border border-[#353535]">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-foreground/40 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filtrer par nom, prénom ou email..."
            className="w-full bg-background border border-[#353535] rounded-lg pl-9 pr-3 py-1.5 text-xs text-white placeholder-foreground/40 focus:outline-none focus:border-primary font-mono"
          />
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 text-xs font-mono">
            <Coins className="w-4 h-4 text-primary" />
            <span className="text-foreground/60">Solde net global :</span>
            <strong className={netGlobal < 0 ? 'text-amber-300' : netGlobal > 0 ? 'text-emerald-400' : 'text-white'}>
              {formatNetBarBalance(netGlobal)}
            </strong>
          </div>
          <button
            type="button"
            onClick={loadData}
            className="p-1.5 rounded-lg bg-surface-high hover:bg-surface-dim border border-[#353535] text-foreground/60 hover:text-white transition-colors cursor-pointer"
            title="Rafraîchir"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {msg && (
        <div
          className={`p-3 rounded-xl border text-xs font-mono flex items-center justify-between ${
            msg.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-amber-500/15 border-amber-500/30 text-amber-200'
          }`}
        >
          <span>{msg.text}</span>
          <button type="button" onClick={() => setMsg(null)} className="text-foreground/50 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Deux listes séparées triées par montant décroissant (comptes à 0.00 € exclus) */}
      <BarAccountsSplitLists
        debts={debts}
        credits={credits}
        totalDebts={totalDebts}
        totalCredits={totalCredits}
        loading={loading}
        onSelectMember={openModal}
      />

      {/* Modal crédit / règlement */}
      {selected && (
        <ModalPortal onClose={() => setSelected(null)} overlayClassName="bg-black/85 backdrop-blur-md">
          <form
            onSubmit={handleExecuteCredit}
            className="relative w-full max-w-sm bg-[#121212] border border-[#353535] rounded-2xl p-5 space-y-4 font-mono text-xs"
          >
            <div className="flex items-center justify-between border-b border-[#353535] pb-3">
              <h3 className="font-anybody font-bold text-sm uppercase text-white sport-skew">
                {selected.netBalance < 0 ? 'Régler / Créditer le compte' : 'Créditer le compte pilote'}
              </h3>
              <button type="button" onClick={() => setSelected(null)} className="text-foreground/40 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-surface border border-[#353535] space-y-1">
              <strong className="text-white text-sm font-sans block">
                {selected.member.first_name} {selected.member.last_name}
              </strong>
              <div className="text-[11px] text-foreground/70">
                Solde actuel :{' '}
                <strong className={selected.netBalance < 0 ? 'text-amber-300' : 'text-emerald-400'}>
                  {formatNetBarBalance(selected.netBalance)}
                </strong>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-foreground/70 block font-bold">Montant reçu (€) :</label>
              <input
                type="number"
                step="0.50"
                min="0.50"
                value={actionAmount}
                onChange={(e) => setActionAmount(e.target.value)}
                className="w-full bg-surface border border-[#353535] rounded-xl px-3 py-2 text-lg font-bold text-primary focus:outline-none focus:border-primary"
                required
                autoFocus
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-foreground/70 block font-bold">Moyen de règlement :</label>
              <select
                value={actionMethod}
                onChange={(e) => setActionMethod(e.target.value)}
                className="w-full bg-surface border border-[#353535] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-primary cursor-pointer font-sans"
              >
                <option value="Virement">Virement bancaire (SEPA)</option>
                <option value="Espèces">Espèces (Cash Buvette)</option>
                <option value="Payconiq">Payconiq QR Direct</option>
              </select>
            </div>

            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="px-4 py-2 rounded-xl bg-surface border border-[#353535] text-foreground/70 hover:text-white"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={actionLoading}
                className="px-5 py-2 rounded-xl bg-primary text-black font-anybody font-black uppercase text-xs hover:bg-secondary hover:text-white transition-colors cursor-pointer disabled:opacity-50 sport-skew"
              >
                <span className="transform skew-x-8">
                  {actionLoading ? 'Enregistrement...' : 'Confirmer'}
                </span>
              </button>
            </div>
          </form>
        </ModalPortal>
      )}
    </div>
  );
}
