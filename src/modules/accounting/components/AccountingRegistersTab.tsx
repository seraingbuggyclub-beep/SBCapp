'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Users,
  User,
  ArrowDownLeft,
  ArrowUpRight,
  Lock,
  RefreshCw,
} from 'lucide-react';
import {
  getBarRegisters,
  updateBarRegisterName,
  recordRegisterCashMovement,
  getRegisterCashMovements,
  getWitnessCandidates,
} from '@/modules/buvette/actions/register-actions';
import {
  getRegisterPaymentBreakdowns,
  getPendingZClosures,
  validateRegisterCashMovement,
  validateBarSessionZ,
  PendingZClosureItem,
  RegisterPaymentBreakdown,
} from '@/modules/buvette/actions/register-validation-actions';
import { getBarSessionHistory } from '@/modules/buvette/actions/session-actions';
import { getStockAudits, StockAuditSummary } from '@/modules/buvette/actions/stock-audit-actions';
import type {
  BarRegisterCashMovementItem,
  BarRegisterItem,
} from '@/modules/buvette/schemas/register.schema';
import type { BarSession } from '@/types/models';
import RegisterCardsGrid from './registers/RegisterCardsGrid';
import RegisterMovementForm from './registers/RegisterMovementForm';
import RegisterValidationQueue from './registers/RegisterValidationQueue';

export default function AccountingRegistersTab({ onChanged }: { onChanged?: () => void }) {
  const [registers, setRegisters] = useState<BarRegisterItem[]>([]);
  const [breakdowns, setBreakdowns] = useState<Record<string, RegisterPaymentBreakdown>>({});
  const [isAdmin, setIsAdmin] = useState(false);
  const [movements, setMovements] = useState<BarRegisterCashMovementItem[]>([]);
  const [pendingSessions, setPendingSessions] = useState<PendingZClosureItem[]>([]);
  const [witnesses, setWitnesses] = useState<{ id: string; label: string; role: string }[]>([]);
  const [sessions, setSessions] = useState<BarSession[]>([]);
  const [audits, setAudits] = useState<StockAuditSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ text: string; type: 'ok' | 'err' } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    const regRes = await getBarRegisters();
    const list = regRes.registers || [];
    setRegisters(list);
    setIsAdmin(regRes.isAdmin);

    const filterRegId = regRes.isAdmin ? null : regRes.assignedRegisterId;
    const [mvtRes, sessRes, audRes, brkRes, witRes, pendZRes] = await Promise.all([
      getRegisterCashMovements(filterRegId),
      getBarSessionHistory(filterRegId),
      getStockAudits(filterRegId),
      getRegisterPaymentBreakdowns(filterRegId),
      regRes.isAdmin ? getWitnessCandidates() : Promise.resolve({ members: [], error: null }),
      regRes.isAdmin ? getPendingZClosures() : Promise.resolve({ sessions: [], error: null }),
    ]);

    setMovements(mvtRes.movements || []);
    setSessions(sessRes.sessions || []);
    setAudits(audRes.audits || []);
    setBreakdowns(brkRes.breakdowns || {});
    setWitnesses(witRes.members || []);
    setPendingSessions(pendZRes.sessions || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const totalCash = registers.reduce((sum, r) => sum + r.current_float, 0);
  const pendingMovements = movements.filter((m) => m.validation_status === 'PENDING');

  const handleRename = async (registerId: string, name: string) => {
    const res = await updateBarRegisterName(registerId, name);
    setFeedback({ text: res.success ? 'Nom de caisse mis à jour.' : res.error || 'Erreur.', type: res.success ? 'ok' : 'err' });
    if (res.success) {
      await loadData();
      onChanged?.();
    }
  };

  const handleCreateMovement = async (payload: {
    registerId: string;
    type: 'FLOAT_IN' | 'SKIM_OUT' | 'ADJUSTMENT';
    amount: number;
    countedWithReferent: boolean;
    witnessMemberId: string | null;
    note?: string;
  }) => {
    const res = await recordRegisterCashMovement({ ...payload, createAccounting: false });
    setFeedback({
      text: res.success
        ? 'Mouvement soumis en attente de validation admin.'
        : res.error || 'Erreur opération.',
      type: res.success ? 'ok' : 'err',
    });
    if (res.success) await loadData();
    return res.success;
  };

  const handleValidateMovement = async (id: string, action: 'APPROVE' | 'REJECT') => {
    const res = await validateRegisterCashMovement(id, action);
    setFeedback({
      text: res.success
        ? action === 'APPROVE' ? 'Mouvement validé et comptabilisé.' : 'Mouvement refusé.'
        : res.error || 'Erreur validation.',
      type: res.success ? 'ok' : 'err',
    });
    if (res.success) {
      await loadData();
      onChanged?.();
    }
  };

  const handleValidateSession = async (id: string, action: 'APPROVE' | 'REJECT') => {
    const res = await validateBarSessionZ(id, action);
    setFeedback({
      text: res.success
        ? action === 'APPROVE' ? 'Clôture Z validée et comptabilisée.' : 'Clôture Z refusée.'
        : res.error || 'Erreur validation.',
      type: res.success ? 'ok' : 'err',
    });
    if (res.success) {
      await loadData();
      onChanged?.();
    }
  };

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

      {feedback && (
        <div className={`p-3 rounded-xl border ${feedback.type === 'ok' ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300' : 'bg-secondary/15 border-secondary/40 text-secondary'}`}>
          {feedback.text}
        </div>
      )}

      {isAdmin && (
        <RegisterValidationQueue
          pendingMovements={pendingMovements}
          pendingSessions={pendingSessions}
          onValidateMovement={handleValidateMovement}
          onValidateSession={handleValidateSession}
        />
      )}

      <RegisterCardsGrid
        registers={registers}
        breakdowns={breakdowns}
        isAdmin={isAdmin}
        onRename={handleRename}
      />

      {isAdmin && registers.length > 0 && (
        <RegisterMovementForm
          registers={registers}
          witnesses={witnesses}
          onSubmit={handleCreateMovement}
        />
      )}

      {/* Historique mouvements */}
      <div className="bg-surface rounded-xl border border-[#353535] overflow-hidden">
        <div className="px-4 py-2.5 border-b border-[#353535] text-[11px] uppercase font-bold text-foreground/60">
          Historique des mouvements &amp; comptages
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <tbody className="divide-y divide-[#353535]/50">
              {movements.length === 0 ? (
                <tr><td className="px-4 py-5 text-center text-foreground/40">Aucun mouvement.</td></tr>
              ) : (
                movements.map((m) => (
                  <tr key={m.id} className="hover:bg-surface-high/30">
                    <td className="px-3 py-2 text-foreground/60 whitespace-nowrap">{new Date(m.created_at).toLocaleString('fr-BE')}</td>
                    <td className="px-3 py-2 text-white font-bold">{m.register_name}</td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      {m.type === 'SKIM_OUT' ? (
                        <span className="inline-flex items-center gap-1 text-secondary"><ArrowUpRight className="w-3.5 h-3.5" />-{m.amount.toFixed(2)} €</span>
                      ) : m.type === 'FLOAT_IN' ? (
                        <span className="inline-flex items-center gap-1 text-emerald-400"><ArrowDownLeft className="w-3.5 h-3.5" />+{m.amount.toFixed(2)} €</span>
                      ) : (
                        <span className="text-primary">{m.amount.toFixed(2)} €</span>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      {m.counted_with_referent ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/30 text-emerald-300">
                          <Users className="w-3 h-3" /> Compté à 2 avec {m.witness_name || 'Référent'}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/10 border border-amber-500/30 text-amber-300">
                          <User className="w-3 h-3" /> Compté par admin seul
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-[10px]">
                      <span className={`px-2 py-0.5 rounded border font-bold ${
                        m.validation_status === 'APPROVED'
                          ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                          : m.validation_status === 'REJECTED'
                          ? 'bg-secondary/15 border-secondary/35 text-secondary'
                          : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                      }`}>
                        {m.validation_status === 'APPROVED' ? 'Validé' : m.validation_status === 'REJECTED' ? 'Refusé' : 'En attente'}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Clôtures Z & Dérives */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-surface rounded-xl border border-[#353535] overflow-hidden">
          <div className="px-4 py-2.5 border-b border-[#353535] text-[11px] uppercase font-bold text-foreground/60">
            Clôtures Z &amp; écarts espèces
          </div>
          <div className="divide-y divide-[#353535]/50">
            {sessions.length === 0 ? (
              <div className="px-4 py-5 text-center text-foreground/40">Aucune session.</div>
            ) : (
              sessions.slice(0, 8).map((s) => (
                <div key={s.id} className="px-4 py-2 flex items-center justify-between gap-2">
                  <span className="text-white">{new Date(s.opened_at).toLocaleDateString('fr-BE')} — {s.status === 'OPEN' ? 'Ouverte' : 'Clôturée'}</span>
                  {s.cash_difference !== null && s.cash_difference !== undefined && (
                    <span className={`font-bold ${Number(s.cash_difference) < 0 ? 'text-secondary' : 'text-emerald-400'}`}>
                      {Number(s.cash_difference) >= 0 ? '+' : ''}{Number(s.cash_difference).toFixed(2)} €
                    </span>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        <div className="bg-surface rounded-xl border border-[#353535] overflow-hidden">
          <div className="px-4 py-2.5 border-b border-[#353535] text-[11px] uppercase font-bold text-foreground/60">
            Derniers écarts / dérives boissons
          </div>
          <div className="divide-y divide-[#353535]/50">
            {audits.length === 0 ? (
              <div className="px-4 py-5 text-center text-foreground/40">Aucun audit rattaché.</div>
            ) : (
              audits.slice(0, 5).map((a) => (
                <div key={a.id} className="px-4 py-2 flex items-center justify-between">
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
    </div>
  );
}
