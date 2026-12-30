'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { ClipboardCheck, AlertTriangle, CheckCircle2, RefreshCw } from 'lucide-react';
import { getBarCatalogue } from '../actions/catalogue-actions';
import { getStockAudits, submitStockAudit, StockAuditSummary } from '../actions/stock-audit-actions';
import type { BarItem } from '@/types/models';

export default function BarDriftAuditView() {
  const [items, setItems] = useState<BarItem[]>([]);
  const [counts, setCounts] = useState<Record<string, string>>({});
  const [audits, setAudits] = useState<StockAuditSummary[]>([]);
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; type: 'ok' | 'err' } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    const [catRes, audRes] = await Promise.all([getBarCatalogue(), getStockAudits()]);
    const flat = (catRes.data || []).flatMap((c) => c.items || []);
    setItems(flat);
    const initial: Record<string, string> = {};
    flat.forEach((i) => {
      initial[i.id] = String(i.stock_quantity);
    });
    setCounts(initial);
    setAudits(audRes.audits || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    const lines = items.map((i) => ({
      itemId: i.id,
      countedQty: Math.max(0, Math.floor(Number(counts[i.id] ?? i.stock_quantity))),
    }));
    const res = await submitStockAudit({ notes: notes.trim() || undefined, lines });
    setSaving(false);
    if (!res.success) {
      setFeedback({ text: res.error || 'Erreur enregistrement audit.', type: 'err' });
      return;
    }
    setNotes('');
    setFeedback({
      text: `Audit enregistré (${res.driftItemsCount || 0} article(s) avec dérive).`,
      type: 'ok',
    });
    loadData();
  };

  return (
    <div className="space-y-5 font-mono text-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-anybody font-black text-base uppercase text-white flex items-center gap-2">
            <ClipboardCheck className="w-4 h-4 text-primary" />
            <span>Audit Stock Central &amp; Dérive Boissons</span>
          </h3>
          <p className="text-foreground/50 text-[11px]">
            Dérive = comptage réel − stock théorique (négatif = boissons manquantes non payées).
          </p>
        </div>
        <button
          type="button"
          onClick={loadData}
          disabled={loading}
          className="px-3 py-1.5 rounded-lg bg-surface border border-[#353535] text-foreground/80 flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Actualiser</span>
        </button>
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-xl border flex items-center gap-2 ${
            feedback.type === 'ok'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-secondary/15 border-secondary/40 text-secondary'
          }`}
        >
          {feedback.type === 'ok' ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
          <span>{feedback.text}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="bg-surface rounded-xl border border-[#353535] overflow-hidden">
        {/* Vue Cartes Empilées (Mobile) */}
        <div className="md:hidden divide-y divide-[#353535]/60">
          {items.map((item) => {
            const counted = Number(counts[item.id] ?? item.stock_quantity);
            const drift = counted - item.stock_quantity;
            return (
              <div key={item.id} className="p-3.5 space-y-2.5 min-w-0">
                <div className="flex items-center justify-between gap-2 min-w-0">
                  <span className="text-white font-sans font-bold text-sm break-words min-w-0">
                    {item.name}
                  </span>
                  <span
                    className={`shrink-0 px-2 py-0.5 rounded border text-xs font-bold ${
                      drift < 0
                        ? 'bg-secondary/15 border-secondary/35 text-secondary'
                        : drift > 0
                        ? 'bg-blue-500/15 border-blue-500/35 text-blue-400'
                        : 'bg-emerald-500/15 border-emerald-500/35 text-emerald-400'
                    }`}
                  >
                    {drift > 0 ? `+${drift}` : drift}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3 text-[11px]">
                  <span className="text-foreground/65">
                    Théorique : <strong className="text-white">{item.stock_quantity}</strong>
                  </span>
                  <label className="flex items-center gap-2 text-foreground/65 shrink-0">
                    <span>Réel</span>
                    <input
                      type="number"
                      min={0}
                      value={counts[item.id] ?? ''}
                      onChange={(e) => setCounts({ ...counts, [item.id]: e.target.value })}
                      className="w-24 min-h-[40px] bg-background border border-[#353535] rounded px-2.5 py-1.5 text-right text-white font-bold focus:outline-none focus:border-primary"
                    />
                  </label>
                </div>
              </div>
            );
          })}
        </div>

        {/* Tableau Desktop */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#353535] bg-surface-dim text-[10px] uppercase text-foreground/50">
                <th className="px-4 py-2.5">Article</th>
                <th className="px-4 py-2.5 text-right">Théorique</th>
                <th className="px-4 py-2.5 text-right">Comptage réel</th>
                <th className="px-4 py-2.5 text-right">Dérive</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#353535]/50">
              {items.map((item) => {
                const counted = Number(counts[item.id] ?? item.stock_quantity);
                const drift = counted - item.stock_quantity;
                return (
                  <tr key={item.id}>
                    <td className="px-4 py-2 text-white font-bold">{item.name}</td>
                    <td className="px-4 py-2 text-right text-foreground/70">{item.stock_quantity}</td>
                    <td className="px-4 py-2 text-right">
                      <input
                        type="number"
                        min={0}
                        value={counts[item.id] ?? ''}
                        onChange={(e) => setCounts({ ...counts, [item.id]: e.target.value })}
                        className="w-20 bg-background border border-[#353535] rounded px-2 py-1 text-right text-white"
                      />
                    </td>
                    <td
                      className={`px-4 py-2 text-right font-bold ${
                        drift < 0 ? 'text-secondary' : drift > 0 ? 'text-blue-400' : 'text-emerald-400'
                      }`}
                    >
                      {drift > 0 ? `+${drift}` : drift}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="p-3.5 border-t border-[#353535] flex flex-wrap items-center justify-between gap-3">
          <input
            type="text"
            placeholder="Remarques audit (ex: frigo cave + buvette)..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full sm:flex-1 min-w-0 bg-background border border-[#353535] rounded-lg px-3 py-2 text-white"
          />
          <button
            type="submit"
            disabled={saving || items.length === 0}
            className="premium-btn px-4 py-2 text-xs cursor-pointer disabled:opacity-50"
          >
            {saving ? 'Validation...' : "Valider l'audit & dérives"}
          </button>
        </div>
      </form>

      {/* Historique des audits */}
      <div className="space-y-2">
        <h4 className="text-[11px] uppercase font-bold text-foreground/60">Derniers audits</h4>
        {audits.length === 0 ? (
          <div className="p-4 rounded-xl bg-surface border border-[#353535] text-foreground/40 text-center">
            Aucun audit physique enregistré.
          </div>
        ) : (
          audits.map((a) => (
            <div key={a.id} className="p-3.5 rounded-xl bg-surface border border-[#353535] flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-white font-bold">
                  {new Date(a.counted_at).toLocaleString('fr-BE')} — {a.register_name}
                </div>
                <div className="text-foreground/50 text-[11px]">
                  Par {a.counted_by_name || 'Admin'} {a.notes ? `| ${a.notes}` : ''}
                </div>
              </div>
              <div className="text-right">
                <span className={`font-bold ${a.total_drift_cost < 0 ? 'text-secondary' : 'text-emerald-400'}`}>
                  Achat : {a.total_drift_cost >= 0 ? '+' : ''}{a.total_drift_cost.toFixed(2)} €
                </span>
                <span className="block text-[10px] text-foreground/50">
                  Valeur vente : {a.total_drift_selling >= 0 ? '+' : ''}{a.total_drift_selling.toFixed(2)} €
                </span>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
