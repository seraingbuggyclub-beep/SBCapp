'use client';

import React, { useEffect, useState } from 'react';
import { Building2, Save, CheckCircle2, AlertCircle } from 'lucide-react';
import { upsertBankOpeningBalance } from '../opening-actions';

interface BankOpeningBalanceBarProps {
  selectedYear: number;
  bankOpeningBalance: number;
  bankName: string;
  onSaved: () => void;
}

export default function BankOpeningBalanceBar({
  selectedYear,
  bankOpeningBalance,
  bankName,
  onSaved,
}: BankOpeningBalanceBarProps) {
  const [input, setInput] = useState(bankOpeningBalance.toFixed(2));
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setInput(bankOpeningBalance.toFixed(2));
  }, [bankOpeningBalance, selectedYear]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericVal = Number(input.replace(',', '.'));
    if (Number.isNaN(numericVal)) {
      setFeedback({ type: 'err', text: 'Montant invalide.' });
      return;
    }

    setSaving(true);
    setFeedback(null);
    const res = await upsertBankOpeningBalance(selectedYear, numericVal);
    setSaving(false);

    if (!res.success) {
      setFeedback({ type: 'err', text: res.error || 'Erreur enregistrement.' });
      return;
    }

    setFeedback({ type: 'ok', text: `Report bancaire ${selectedYear} mis a jour.` });
    onSaved();
    setTimeout(() => setFeedback(null), 3500);
  };

  return (
    <div className="p-3.5 rounded-xl bg-surface border border-blue-500/25 flex flex-col md:flex-row md:items-center justify-between gap-3 font-mono text-xs">
      <div className="flex items-center gap-2 text-foreground/75">
        <Building2 className="w-4 h-4 text-blue-400 shrink-0" />
        <span>
          Report à nouveau bancaire ({selectedYear})
          {bankName ? <strong className="text-white"> | {bankName}</strong> : null}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {feedback && (
          <span
            className={`inline-flex items-center gap-1 text-[11px] ${
              feedback.type === 'ok' ? 'text-primary' : 'text-secondary'
            }`}
          >
            {feedback.type === 'ok' ? (
              <CheckCircle2 className="w-3.5 h-3.5" />
            ) : (
              <AlertCircle className="w-3.5 h-3.5" />
            )}
            {feedback.text}
          </span>
        )}

        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <input
            type="number"
            step="0.01"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            aria-label={`Report bancaire ${selectedYear}`}
            className="w-28 bg-background border border-[#353535] rounded-lg px-2.5 py-1.5 text-white font-bold focus:outline-none focus:border-blue-400"
          />
          <span className="text-foreground/50">€</span>
          <button
            type="submit"
            disabled={saving}
            className="px-3 py-1.5 rounded-lg bg-blue-500/20 hover:bg-blue-500/30 border border-blue-500/40 text-blue-300 font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? '...' : 'Enregistrer'}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
