'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { MemberBalanceItem } from '@/types/models';
import { getMembersBalancesList, topUpMemberWallet } from '../actions';
import { computeNetBarBalance, formatNetBarBalance } from '../utils/balance';
import BarAccountsSplitLists, { MemberNetBalanceEntry } from './BarAccountsSplitLists';
import ModalPortal from '@/components/ui/ModalPortal';
import { Coins, PlusCircle, RefreshCw, Search, X } from 'lucide-react';

export default function BarAccountsManager() {
  const [members, setMembers] = useState<MemberBalanceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [msg, setMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const [selected, setSelected] = useState<MemberNetBalanceEntry | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerQuery, setPickerQuery] = useState('');
  const [actionAmount, setActionAmount] = useState<string>('20');
  const [actionMethod, setActionMethod] = useState<string>('Virement');
  const [actionNote, setActionNote] = useState<string>('');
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

  // Liste complète (incluant les comptes à 0.00 €) pour le crédit manuel
  const pickerMembers = useMemo(() => {
    const q = pickerQuery.toLowerCase().trim();
    return members
      .filter(
        (m) =>
          q === '' ||
          `${m.first_name} ${m.last_name}`.toLowerCase().includes(q) ||
          m.email.toLowerCase().includes(q)
      )
      .slice(0, 20);
  }, [members, pickerQuery]);

  const openModal = (member: MemberBalanceItem, netBalance: number) => {
    setPickerOpen(false);
    setPickerQuery('');
    setSelected({ member, netBalance });
    setActionAmount(netBalance < 0 ? Math.abs(netBalance).toFixed(2) : '20');
    setActionNote('');
  };

  const handleExecuteCredit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || actionLoading) return;

    const amountNum = Number(actionAmount);
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      setMsg({ text: 'Le montant doit être strictement supérieur à 0 €.', type: 'error' });
      return;
    }

    setActionLoading(true);
    setMsg(null);
    const res = await topUpMemberWallet(selected.member.id, amountNum, actionMethod, actionNote);
    setActionLoading(false);

    if (res.success) {
      const newBal =
        res.newBalance !== undefined ? res.newBalance : selected.netBalance + amountNum;
      setMsg({
        text: `Compte de ${selected.member.first_name} ${selected.member.last_name} mis à jour (${actionMethod}). Nouveau solde : ${formatNetBarBalance(newBal)}`,
        type: 'success',
      });
      setSelected(null);
      setActionNote('');
      loadData();
    } else {
      setMsg({ text: res.error || "Erreur lors de l'opération", type: 'error' });
    }
  };

  const netGlobal = Number((totalCredits - totalDebts).toFixed(2));
  const isAdjustmentMethod = actionMethod === 'Reprise de solde' || actionMethod === 'Ajustement';

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Barre recherche + crédit manuel + balance nette */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-surface p-3.5 rounded-xl border border-[#353535]">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-foreground/40 absolute left-3 top-1/2 -translate-y-1/2" />
          <input spellCheck={false}
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filtrer par nom, prénom ou email..."
            className="w-full bg-background border border-[#353535] rounded-lg pl-9 pr-3 py-1.5 text-xs text-white placeholder-foreground/40 focus:outline-none focus:border-primary font-mono"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            className="px-3 py-1.5 rounded-lg bg-primary text-black font-anybody font-black uppercase text-[11px] hover:bg-secondary hover:text-white transition-colors inline-flex items-center gap-1.5 cursor-pointer sport-skew"
          >
            <PlusCircle className="w-3.5 h-3.5" />
            <span className="transform skew-x-8">Créditer un membre</span>
          </button>

          <div className="flex items-center gap-2 text-xs font-mono">
            <Coins className="w-4 h-4 text-primary" />
            <span className="text-foreground/60">Solde net :</span>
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
          <button type="button" onClick={() => setMsg(null)} className="text-foreground/50 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <BarAccountsSplitLists
        debts={debts}
        credits={credits}
        totalDebts={totalDebts}
        totalCredits={totalCredits}
        loading={loading}
        onSelectMember={openModal}
      />

      {/* Modale sélection libre (inclut les comptes à 0.00 €) */}
      {pickerOpen && (
        <ModalPortal onClose={() => setPickerOpen(false)} overlayClassName="bg-black/85 backdrop-blur-md">
          <div className="relative w-full max-w-md bg-[#121212] border border-[#353535] rounded-2xl p-5 space-y-4 font-mono text-xs">
            <div className="flex items-center justify-between border-b border-[#353535] pb-3">
              <h3 className="font-anybody font-bold text-sm uppercase text-white sport-skew">
                Choisir un membre (tous soldes)
              </h3>
              <button type="button" onClick={() => setPickerOpen(false)} className="text-foreground/40 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="relative">
              <Search className="w-4 h-4 text-foreground/40 absolute left-3 top-1/2 -translate-y-1/2" />
              <input spellCheck={false}
                type="text"
                value={pickerQuery}
                onChange={(e) => setPickerQuery(e.target.value)}
                placeholder="Rechercher un pilote (inclut 0.00 €)..."
                className="w-full bg-surface border border-[#353535] rounded-xl pl-9 pr-3 py-2 text-xs text-white focus:outline-none focus:border-primary"
                autoFocus
              />
            </div>
            <div className="max-h-72 overflow-y-auto divide-y divide-[#292929] border border-[#353535] rounded-xl">
              {pickerMembers.length === 0 ? (
                <p className="p-4 text-center text-foreground/40">Aucun membre trouvé.</p>
              ) : (
                pickerMembers.map((m) => {
                  const net = computeNetBarBalance(m.wallet_balance, m.tab_balance);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => openModal(m, net)}
                      className="w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-surface cursor-pointer"
                    >
                      <div className="min-w-0">
                        <strong className="text-white font-sans block truncate">{m.first_name} {m.last_name}</strong>
                        <span className="text-[10px] text-foreground/45 block truncate">{m.email}</span>
                      </div>
                      <span className={net < 0 ? 'text-amber-300 font-bold' : net > 0 ? 'text-emerald-400 font-bold' : 'text-foreground/50'}>
                        {formatNetBarBalance(net)}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Modale crédit / règlement / reprise de solde */}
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
              <button type="button" onClick={() => setSelected(null)} className="text-foreground/40 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 rounded-xl bg-surface border border-[#353535] space-y-1">
              <strong className="text-white text-sm font-sans block">{selected.member.first_name} {selected.member.last_name}</strong>
              <div className="text-[11px] text-foreground/70">
                Solde actuel : <strong className={selected.netBalance < 0 ? 'text-amber-300' : selected.netBalance > 0 ? 'text-emerald-400' : 'text-white'}>{formatNetBarBalance(selected.netBalance)}</strong>
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="text-foreground/70 block font-bold">Montant (€) :</label>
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
              <label className="text-foreground/70 block font-bold">Origine du mouvement :</label>
              <select
                value={actionMethod}
                onChange={(e) => setActionMethod(e.target.value)}
                className="w-full bg-surface border border-[#353535] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-primary cursor-pointer font-sans"
              >
                <option value="Virement">Virement bancaire (SEPA)</option>
                <option value="Espèces">Espèces (Cash Buvette / impacte clôture fin de journée)</option>
                <option value="Payconiq">Payconiq QR Direct</option>
                <option value="Reprise de solde">Reprise de solde (hors clôture fin de journée)</option>
                <option value="Ajustement">Ajustement manuel (hors clôture fin de journée)</option>
              </select>
              {isAdjustmentMethod && (
                <p className="text-[10px] text-amber-300/90">
                  Journalisé sans impact sur le montant espèces attendu à la clôture fin de journée ni sur la comptabilité.
                </p>
              )}
            </div>
            <div className="space-y-1.5">
              <label className="text-foreground/70 block font-bold">Note / motif (optionnel) :</label>
              <input spellCheck={true} lang="fr"
                type="text"
                maxLength={300}
                value={actionNote}
                onChange={(e) => setActionNote(e.target.value)}
                placeholder="Ex: Reprise solde 2026 ou Cash buvette"
                className="w-full bg-surface border border-[#353535] rounded-xl px-3 py-2 text-xs text-white placeholder-foreground/35 focus:outline-none focus:border-primary"
              />
            </div>
            <div className="pt-2 flex justify-end gap-2">
              <button type="button" onClick={() => setSelected(null)} className="px-4 py-2 rounded-xl bg-surface border border-[#353535] text-foreground/70 hover:text-white cursor-pointer">
                Annuler
              </button>
              <button
                type="submit"
                disabled={actionLoading}
                className="px-5 py-2 rounded-xl bg-primary text-black font-anybody font-black uppercase text-xs hover:bg-secondary hover:text-white transition-colors cursor-pointer disabled:opacity-50 sport-skew"
              >
                <span className="transform skew-x-8">{actionLoading ? 'Enregistrement...' : 'Confirmer'}</span>
              </button>
            </div>
          </form>
        </ModalPortal>
      )}
    </div>
  );
}
