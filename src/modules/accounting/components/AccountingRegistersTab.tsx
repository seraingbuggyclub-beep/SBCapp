'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Coins,
  Users,
  User,
  ArrowDownLeft,
  ArrowUpRight,
  Lock,
  RefreshCw,
} from 'lucide-react';
import {
  getBarRegisters,
  getRegisterCashMovements,
} from '@/modules/buvette/actions/register-actions';
import { getBarSessionHistory } from '@/modules/buvette/actions/session-actions';
import { getStockAudits, StockAuditSummary } from '@/modules/buvette/actions/stock-audit-actions';
import type {
  BarRegisterCashMovementItem,
  BarRegisterItem,
} from '@/modules/buvette/schemas/register.schema';
import type { BarSession } from '@/types/models';

export default function AccountingRegistersTab() {
  const [registers, setRegisters] = useState<BarRegisterItem[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [movements, setMovements] = useState<BarRegisterCashMovementItem[]>([]);
  const [sessions, setSessions] = useState<BarSession[]>([]);
  const [audits, setAudits] = useState<StockAuditSummary[]>([]);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    const regRes = await getBarRegisters();
    const list = regRes.registers || [];
    setRegisters(list);
    setIsAdmin(regRes.isAdmin);

    const filterRegId = regRes.isAdmin ? null : regRes.assignedRegisterId;
    const [mvtRes, sessRes, audRes] = await Promise.all([
      getRegisterCashMovements(filterRegId),
      getBarSessionHistory(filterRegId),
      getStockAudits(filterRegId),
    ]);
    setMovements(mvtRes.movements || []);
    setSessions(sessRes.sessions || []);
    setAudits(audRes.audits || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const totalCash = registers.reduce((sum, r) => sum + r.current_float, 0);

  return (
    <div className="space-y-5 font-mono text-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-surface-dim border border-[#353535]">
        <div className="flex items-center gap-2">
          <Lock className="w-4 h-4 text-primary" />
          <span className="text-foreground/80">
            {isAdmin
              ? `Vue consolidée Administrateur (${registers.length} caisses) — Solde total : ${totalCash.toFixed(2)} €`
              : 'Vue Référent cloisonnée : lecture seule de votre caisse assignée.'}
          </span>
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

      {registers.length === 0 ? (
        <div className="p-6 rounded-xl bg-surface border border-[#353535] text-center text-foreground/50">
          Aucune caisse ne vous est actuellement assignée. Contactez un administrateur.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {registers.map((r) => (
            <div
              key={r.id}
              className="p-3.5 rounded-xl bg-surface border border-[#353535] space-y-1 shadow-[3px_3px_0px_#000]"
            >
              <span className="text-[10px] text-foreground/50 uppercase">{r.code}</span>
              <div className="font-anybody font-bold text-sm text-white truncate">{r.name}</div>
              <div className="font-anybody font-black text-xl text-primary flex items-center gap-1.5">
                <Coins className="w-4 h-4 shrink-0" />
                {r.current_float.toFixed(2)} €
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Mouvements espèces / ponctions */}
      <div className="bg-surface rounded-xl border border-[#353535] overflow-hidden">
        <div className="px-4 py-2.5 border-b border-[#353535] text-[11px] uppercase font-bold text-foreground/60">
          Fonds de caisse &amp; Ponctions banque
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <tbody className="divide-y divide-[#353535]/50">
              {movements.length === 0 ? (
                <tr><td className="px-4 py-5 text-center text-foreground/40">Aucun mouvement.</td></tr>
              ) : (
                movements.map((m) => (
                  <tr key={m.id}>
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
                        <span className="text-primary">{m.amount.toFixed(2)} €</span>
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
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Clôtures Z */}
      <div className="bg-surface rounded-xl border border-[#353535] overflow-hidden">
        <div className="px-4 py-2.5 border-b border-[#353535] text-[11px] uppercase font-bold text-foreground/60">
          Clôtures Z &amp; écarts espèces
        </div>
        <div className="divide-y divide-[#353535]/50">
          {sessions.length === 0 ? (
            <div className="px-4 py-5 text-center text-foreground/40">Aucune session enregistrée.</div>
          ) : (
            sessions.slice(0, 10).map((s) => (
              <div key={s.id} className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-white font-bold">
                    {new Date(s.opened_at).toLocaleDateString('fr-BE')} — {s.status === 'OPEN' ? 'Ouverte' : 'Clôturée'}
                  </span>
                  <span className="block text-[10px] text-foreground/50">
                    Fond initial : {Number(s.opening_cash || 0).toFixed(2)} €
                  </span>
                </div>
                {s.cash_difference !== null && s.cash_difference !== undefined && (
                  <span className={`font-bold ${Number(s.cash_difference) < 0 ? 'text-secondary' : 'text-emerald-400'}`}>
                    Écart : {Number(s.cash_difference) >= 0 ? '+' : ''}{Number(s.cash_difference).toFixed(2)} €
                  </span>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      {/* Dérives boissons */}
      <div className="bg-surface rounded-xl border border-[#353535] overflow-hidden">
        <div className="px-4 py-2.5 border-b border-[#353535] text-[11px] uppercase font-bold text-foreground/60">
          Derniers écarts / dérives boissons
        </div>
        <div className="divide-y divide-[#353535]/50">
          {audits.length === 0 ? (
            <div className="px-4 py-5 text-center text-foreground/40">Aucun audit rattaché.</div>
          ) : (
            audits.slice(0, 5).map((a) => (
              <div key={a.id} className="px-4 py-2.5 flex items-center justify-between">
                <span className="text-white">{new Date(a.counted_at).toLocaleDateString('fr-BE')}</span>
                <span className={`font-bold ${a.total_drift_cost < 0 ? 'text-secondary' : 'text-emerald-400'}`}>
                  {a.total_drift_cost >= 0 ? '+' : ''}{a.total_drift_cost.toFixed(2)} € (achat)
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
