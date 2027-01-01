'use client';

import React, { useState } from 'react';
import { Banknote, CheckCircle2, ExternalLink, XCircle } from 'lucide-react';
import type { BarRegisterItem } from '@/modules/buvette/schemas/register.schema';
import { formatDateBE } from '@/lib/utils/formatters';
import { getAccountingCategoryLabel } from '../../categories';
import {
  PURCHASE_MODE_LABELS,
  PURCHASE_STATUS_LABELS,
  PurchaseItem,
} from '../../purchase-schema';
import { approvePurchase, reimbursePurchase, rejectPurchase } from '../../purchase-actions';

interface PurchasesListProps {
  items: PurchaseItem[];
  isAdmin: boolean;
  registers: BarRegisterItem[];
  onChanged: () => void;
  onNotice: (type: 'ok' | 'err', text: string) => void;
}

export default function PurchasesList({
  items,
  isAdmin,
  registers,
  onChanged,
  onNotice,
}: PurchasesListProps) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [reimburseTarget, setReimburseTarget] = useState<PurchaseItem | null>(null);
  const [reimbMethod, setReimbMethod] = useState<'BANQUE' | 'ESPECES'>('BANQUE');
  const [reimbRegisterId, setReimbRegisterId] = useState('');
  const [reimbDate, setReimbDate] = useState(new Date().toISOString().split('T')[0]);

  const submitterName = (p: PurchaseItem) =>
    `${p.submitter?.first_name || ''} ${p.submitter?.last_name || ''}`.trim() ||
    p.submitter?.email ||
    'Membre';

  const statusBadge = (p: PurchaseItem) => {
    const label =
      p.status === 'TO_REIMBURSE'
        ? `À rembourser à ${submitterName(p)}`
        : PURCHASE_STATUS_LABELS[p.status];

    const cls =
      p.status === 'APPROVED' || p.status === 'REIMBURSED'
        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
        : p.status === 'TO_REIMBURSE'
        ? 'bg-amber-500/15 text-amber-300 border-amber-500/35'
        : p.status === 'REJECTED'
        ? 'bg-secondary/15 text-secondary border-secondary/35'
        : 'bg-yellow-500/15 text-yellow-300 border-yellow-500/35';

    return (
      <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${cls}`}>
        {label}
      </span>
    );
  };

  const handleApprove = async (id: string) => {
    setBusyId(id);
    const res = await approvePurchase(id);
    setBusyId(null);
    if (!res.success) return onNotice('err', res.error || 'Erreur validation.');
    onNotice('ok', 'Achat validé.');
    onChanged();
  };

  const handleReject = async (id: string) => {
    const reason = window.prompt('Motif du refus (optionnel) :');
    if (reason === null) return;
    setBusyId(id);
    const res = await rejectPurchase(id, reason);
    setBusyId(null);
    if (!res.success) return onNotice('err', res.error || 'Erreur refus.');
    onNotice('ok', 'Demande refusée.');
    onChanged();
  };

  const handleConfirmReimburse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reimburseTarget) return;
    setBusyId(reimburseTarget.id);
    const res = await reimbursePurchase({
      purchaseId: reimburseTarget.id,
      method: reimbMethod,
      registerId: reimbMethod === 'ESPECES' ? reimbRegisterId || null : null,
      date: reimbDate,
    });
    setBusyId(null);
    if (!res.success) return onNotice('err', res.error || 'Erreur remboursement.');
    setReimburseTarget(null);
    onNotice('ok', 'Remboursement enregistré au Grand Livre.');
    onChanged();
  };

  return (
    <div className="space-y-4 font-mono text-xs">
      {reimburseTarget && (
        <form
          onSubmit={handleConfirmReimburse}
          className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/40 space-y-3"
        >
          <div className="font-bold text-amber-200 uppercase text-[11px]">
            Rembourser {reimburseTarget.amount.toFixed(2)} € à {submitterName(reimburseTarget)} ({reimburseTarget.label})
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <select
              value={reimbMethod}
              onChange={(e) => setReimbMethod(e.target.value as 'BANQUE' | 'ESPECES')}
              className="bg-background border border-[#353535] rounded-lg px-2.5 py-2 text-white"
            >
              <option value="BANQUE">Virement bancaire</option>
              <option value="ESPECES">Espèces (depuis caisse)</option>
            </select>
            {reimbMethod === 'ESPECES' && (
              <select
                value={reimbRegisterId}
                onChange={(e) => setReimbRegisterId(e.target.value)}
                required
                className="bg-background border border-[#353535] rounded-lg px-2.5 py-2 text-white"
              >
                <option value="">Choisir caisse...</option>
                {registers.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} ({r.current_float.toFixed(2)} €)
                  </option>
                ))}
              </select>
            )}
            <input
              type="date"
              value={reimbDate}
              onChange={(e) => setReimbDate(e.target.value)}
              required
              className="bg-background border border-[#353535] rounded-lg px-2.5 py-2 text-white"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setReimburseTarget(null)}
              className="px-3 py-1.5 rounded-lg bg-surface border border-[#353535] text-foreground/70 cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={busyId === reimburseTarget.id}
              className="px-3 py-1.5 rounded-lg bg-amber-400 text-black font-bold cursor-pointer disabled:opacity-50"
            >
              Confirmer remboursement
            </button>
          </div>
        </form>
      )}

      <div className="bg-surface rounded-xl border border-[#353535] overflow-hidden shadow-[4px_4px_0px_#000]">
        <div className="px-4 py-3 border-b border-[#353535] bg-surface-dim text-[11px] font-bold uppercase text-foreground/60">
          {isAdmin ? `Demandes & achats (${items.length})` : `Mes demandes d'achat (${items.length})`}
        </div>

        {items.length === 0 ? (
          <div className="p-6 text-center text-foreground/45">Aucun achat enregistré.</div>
        ) : (
          <div className="divide-y divide-[#353535]/60">
            {items.map((p) => (
              <div key={p.id} className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-sans font-bold text-white text-sm">{p.label}</span>
                    {statusBadge(p)}
                  </div>
                  <div className="text-[11px] text-foreground/55 flex flex-wrap items-center gap-2">
                    <span>{formatDateBE(p.purchase_date)}</span>
                    <span>•</span>
                    <span>{getAccountingCategoryLabel(p.category as never)}</span>
                    <span>•</span>
                    <span>{PURCHASE_MODE_LABELS[p.payment_mode]}</span>
                    {p.register?.name && <span>({p.register.name})</span>}
                    {isAdmin && (
                      <>
                        <span>•</span>
                        <span>Par {submitterName(p)}</span>
                      </>
                    )}
                  </div>
                  {p.rejection_reason && (
                    <div className="text-[11px] text-secondary">Motif refus : {p.rejection_reason}</div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <span className="font-anybody font-black text-lg text-white mr-1">
                    {p.amount.toFixed(2)} €
                  </span>

                  <a
                    href={`/api/accounting/receipts/${p.receipt_storage_key}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-background border border-[#353535] text-primary hover:border-primary text-[10px] font-bold uppercase"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>Pièce</span>
                  </a>

                  {isAdmin && p.status === 'PENDING_VALIDATION' && (
                    <>
                      <button
                        type="button"
                        disabled={busyId === p.id}
                        onClick={() => handleApprove(p.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 text-[10px] font-bold uppercase cursor-pointer disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        <span>Valider</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyId === p.id}
                        onClick={() => handleReject(p.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-secondary/15 hover:bg-secondary/25 border border-secondary/35 text-secondary text-[10px] font-bold uppercase cursor-pointer disabled:opacity-50"
                      >
                        <XCircle className="w-3 h-3" />
                        <span>Refuser</span>
                      </button>
                    </>
                  )}

                  {isAdmin && p.status === 'TO_REIMBURSE' && (
                    <button
                      type="button"
                      disabled={busyId === p.id}
                      onClick={() => {
                        setReimburseTarget(p);
                        setReimbMethod('BANQUE');
                        setReimbRegisterId('');
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 text-[10px] font-bold uppercase cursor-pointer disabled:opacity-50"
                    >
                      <Banknote className="w-3 h-3" />
                      <span>Marquer remboursé</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
