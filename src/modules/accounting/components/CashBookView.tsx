'use client';

import React, { useEffect, useMemo, useState, useCallback } from 'react';
import {
  Coins,
  BookOpen,
  ArrowDownRight,
  ArrowUpRight,
  Save,
  ExternalLink,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { AccountingTransaction } from '@/types/models';
import { getAccountingLedger, getCashBookOpening, upsertCashBookOpening } from '../actions';
import { getAccountingCategoryLabel } from '../categories';
import { formatDateBE } from '@/lib/utils/formatters';

interface CashBookViewProps {
  selectedYear: number;
  onYearChange: (year: number) => void;
  refreshKey?: number;
}

export default function CashBookView({
  selectedYear,
  onYearChange,
  refreshKey = 0,
}: CashBookViewProps) {
  const currentYear = new Date().getFullYear();
  const [rows, setRows] = useState<AccountingTransaction[]>([]);
  const [openingBalance, setOpeningBalance] = useState<number>(0);
  const [openingInput, setOpeningInput] = useState<string>('0.00');
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ text: string; type: 'ok' | 'err' } | null>(null);

  const loadCashBook = useCallback(async () => {
    setLoading(true);
    const [ledgerRes, openingRes] = await Promise.all([
      getAccountingLedger({ year: selectedYear, paymentMethod: 'ESPECES' }),
      getCashBookOpening(selectedYear),
    ]);
    setRows(ledgerRes.data || []);
    setOpeningBalance(openingRes.openingBalance);
    setOpeningInput(openingRes.openingBalance.toFixed(2));
    if (openingRes.error) {
      setFeedback({ text: openingRes.error, type: 'err' });
    }
    setLoading(false);
  }, [selectedYear]);

  useEffect(() => {
    loadCashBook();
  }, [loadCashBook, refreshKey]);

  const handleSaveOpening = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericVal = Number(openingInput.replace(',', '.'));
    if (Number.isNaN(numericVal)) {
      setFeedback({ text: 'Montant invalide.', type: 'err' });
      return;
    }
    setSaving(true);
    setFeedback(null);
    const res = await upsertCashBookOpening(selectedYear, numericVal);
    setSaving(false);
    if (!res.success) {
      setFeedback({ text: res.error || 'Erreur enregistrement.', type: 'err' });
      return;
    }
    setOpeningBalance(numericVal);
    setOpeningInput(numericVal.toFixed(2));
    setFeedback({ text: `Solde d'ouverture ${selectedYear} enregistré.`, type: 'ok' });
    setTimeout(() => setFeedback(null), 3500);
  };

  // Tri chronologique ascendant pour calculer le solde cumulé exact
  const computed = useMemo(() => {
    const sorted = [...rows].sort((a, b) => {
      const cmp = a.date.localeCompare(b.date);
      return cmp !== 0 ? cmp : a.created_at.localeCompare(b.created_at);
    });

    let running = openingBalance;
    let totalIn = 0;
    let totalOut = 0;

    const entries = sorted.map((t) => {
      if (t.type === 'RECETTE') {
        totalIn += t.amount;
        running += t.amount;
      } else {
        totalOut += t.amount;
        running -= t.amount;
      }
      return { ...t, runningBalance: running };
    });

    return { entries, totalIn, totalOut, closingBalance: running };
  }, [rows, openingBalance]);

  return (
    <div className="space-y-4 font-mono text-xs">
      {/* Encart permanent fiscalité belge */}
      <div className="p-3.5 rounded-xl bg-surface-dim border border-primary/25 flex items-start gap-2.5 text-foreground/80">
        <BookOpen className="w-4 h-4 text-primary shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong className="text-white">
            Aide-mémoire pour remplir le livre de caisse physique (obligatoire en fiscalité belge).
          </strong>{' '}
          Reportez chaque entrée/sortie en espèces chronologiquement avec sa date réelle, sa pièce justificative et vérifiez le solde compté en fin de journée.
        </p>
      </div>

      {/* KPIs synthèse */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-xl bg-surface border border-[#353535] shadow-[3px_3px_0px_#000]">
          <span className="text-[10px] text-foreground/50 uppercase block">Solde d&apos;ouverture ({selectedYear})</span>
          <span className="font-anybody font-black text-xl text-white">{openingBalance.toFixed(2)} €</span>
        </div>
        <div className="p-3.5 rounded-xl bg-surface border border-green-500/30 shadow-[3px_3px_0px_#000]">
          <span className="text-[10px] text-green-400 uppercase block">Total entrées espèces</span>
          <span className="font-anybody font-black text-xl text-green-400">+{computed.totalIn.toFixed(2)} €</span>
        </div>
        <div className="p-3.5 rounded-xl bg-surface border border-secondary/30 shadow-[3px_3px_0px_#000]">
          <span className="text-[10px] text-secondary uppercase block">Total sorties espèces</span>
          <span className="font-anybody font-black text-xl text-secondary">-{computed.totalOut.toFixed(2)} €</span>
        </div>
        <div className="p-3.5 rounded-xl bg-surface border border-primary/40 shadow-[3px_3px_0px_#000]">
          <span className="text-[10px] text-primary uppercase block">Solde final théorique</span>
          <span className="font-anybody font-black text-xl text-primary flex items-center gap-1.5">
            <Coins className="w-4 h-4" />
            {computed.closingBalance.toFixed(2)} €
          </span>
        </div>
      </div>

      {/* Barre exercice + solde d'ouverture éditable */}
      <div className="p-4 rounded-xl bg-surface border border-[#353535] flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="text-foreground/60">Exercice :</span>
          <select
            value={selectedYear}
            onChange={(e) => onYearChange(Number(e.target.value))}
            className="bg-background border border-[#353535] rounded-lg px-2.5 py-1.5 text-white focus:outline-none focus:border-primary cursor-pointer"
          >
            <option value={currentYear}>Exercice {currentYear}</option>
            <option value={currentYear - 1}>Exercice {currentYear - 1}</option>
            <option value={currentYear + 1}>Exercice {currentYear + 1}</option>
          </select>
        </div>

        <form onSubmit={handleSaveOpening} className="flex flex-wrap items-center gap-2">
          <label className="text-foreground/60">Solde d&apos;ouverture (€) :</label>
          <input
            type="number"
            step="0.01"
            value={openingInput}
            onChange={(e) => setOpeningInput(e.target.value)}
            className="w-28 bg-background border border-[#353535] rounded-lg px-2.5 py-1.5 text-white font-bold focus:outline-none focus:border-primary"
          />
          <button
            type="submit"
            disabled={saving}
            className="px-3 py-1.5 rounded-lg bg-primary text-black font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? '...' : 'Enregistrer'}</span>
          </button>
        </form>
      </div>

      {feedback && (
        <div className={`p-2.5 rounded-lg border flex items-center gap-2 ${feedback.type === 'ok' ? 'bg-primary/10 border-primary/30 text-primary' : 'bg-secondary/15 border-secondary/40 text-secondary'}`}>
          {feedback.type === 'ok' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Tableau chronologique espèces */}
      <div className="bg-surface rounded-xl border border-[#353535] overflow-hidden shadow-[4px_4px_0px_#000]">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#353535] bg-surface-dim text-[10px] font-anybody font-bold text-foreground/50 uppercase tracking-wider">
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Catégorie</th>
                <th className="px-4 py-3">Libellé</th>
                <th className="px-4 py-3 text-right">Entrée (+)</th>
                <th className="px-4 py-3 text-right">Sortie (-)</th>
                <th className="px-4 py-3 text-right">Solde cumulé</th>
                <th className="px-4 py-3 text-center">Pièce</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#353535]/50">
              {loading ? (
                <tr><td colSpan={7} className="text-center py-8 text-foreground/40">Chargement du livre de caisse...</td></tr>
              ) : computed.entries.length === 0 ? (
                <tr><td colSpan={7} className="text-center py-8 text-foreground/40">Aucun mouvement espèces enregistré pour {selectedYear}.</td></tr>
              ) : (
                computed.entries.map((t) => {
                  const isIn = t.type === 'RECETTE';
                  return (
                    <tr key={t.id} className="hover:bg-surface-high/30 transition-colors">
                      <td className="px-4 py-2.5 text-foreground/80 whitespace-nowrap">{formatDateBE(t.date)}</td>
                      <td className="px-4 py-2.5 text-foreground/70 whitespace-nowrap">{getAccountingCategoryLabel(t.category)}</td>
                      <td className="px-4 py-2.5 font-sans font-bold text-white">{t.description}</td>
                      <td className="px-4 py-2.5 text-right text-green-400 font-bold whitespace-nowrap">
                        {isIn ? <span className="inline-flex items-center gap-1"><ArrowDownRight className="w-3 h-3" />+{t.amount.toFixed(2)} €</span> : '-'}
                      </td>
                      <td className="px-4 py-2.5 text-right text-secondary font-bold whitespace-nowrap">
                        {!isIn ? <span className="inline-flex items-center gap-1"><ArrowUpRight className="w-3 h-3" />-{t.amount.toFixed(2)} €</span> : '-'}
                      </td>
                      <td className="px-4 py-2.5 text-right font-bold text-white whitespace-nowrap">{t.runningBalance.toFixed(2)} €</td>
                      <td className="px-4 py-2.5 text-center">
                        {t.receipt_url ? (
                          <a href={t.receipt_url} target="_blank" rel="noopener noreferrer" className="inline-flex p-1 rounded hover:bg-surface-high text-primary"><ExternalLink className="w-3.5 h-3.5" /></a>
                        ) : <span className="text-foreground/30">-</span>}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
