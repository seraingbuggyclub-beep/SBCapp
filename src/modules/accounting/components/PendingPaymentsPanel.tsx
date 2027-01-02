'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { CheckCircle2, Trash2, RefreshCw, AlertTriangle, Clock } from 'lucide-react';
import {
  getClubMembershipPricing,
  getPendingMembershipPaymentsAdmin,
  validateMembershipPayment,
  deletePendingMembershipPayment,
} from '@/modules/payments/actions';
import { isSimulatorTestAccount } from '@/modules/members/utils/test-accounts';
import { dispatchAdminAlertsChanged } from '@/hooks/useAdminAlerts';
import type { MembershipPaymentItem } from '@/types/models';
import BuvetteTabsDueSection from './BuvetteTabsDueSection';

const FORMULA_LABELS: Record<string, string> = {
  with_fba: 'Cotisation + FBA Club',
  without_fba: 'Cotisation sans FBA',
  special: 'Tarif spécial',
};

const FBA_STATUS_LABELS: Record<string, string> = {
  verified: 'FBA vérifié',
  unverified_pending_review: 'FBA à vérifier',
  not_applicable: 'Non applicable',
};

interface PendingPaymentsPanelProps {
  onChanged?: () => void;
}

export default function PendingPaymentsPanel({ onChanged }: PendingPaymentsPanelProps) {
  const [items, setItems] = useState<MembershipPaymentItem[]>([]);
  const [specialRateLabelsByYear, setSpecialRateLabelsByYear] = useState<
    Record<number, Record<string, string>>
  >({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [methods, setMethods] = useState<Record<string, 'virement' | 'cash' | 'autre'>>({});
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadPending = useCallback(async () => {
    setLoading(true);
    const { data, error } = await getPendingMembershipPaymentsAdmin();
    if (error) {
      setNotice({ type: 'err', text: error });
    } else {
      const filtered = (data || []).filter((p) => !isSimulatorTestAccount(p.sbc_members || undefined));
      setItems(filtered);

      const uniqueYears = Array.from(new Set(filtered.map((p) => p.year)));
      if (uniqueYears.length > 0) {
        const pricingEntries = await Promise.all(
          uniqueYears.map(async (y) => {
            const { data: pr } = await getClubMembershipPricing(y);
            const map: Record<string, string> = {};
            for (const r of pr.special_rates || []) {
              map[r.id] = r.label.trim();
            }
            return [y, map] as const;
          })
        );
        const byYear: Record<number, Record<string, string>> = {};
        for (const [y, map] of pricingEntries) {
          byYear[y] = map;
        }
        setSpecialRateLabelsByYear(byYear);
      }
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadPending();
  }, [loadPending]);

  const showNotice = (type: 'ok' | 'err', text: string) => {
    setNotice({ type, text });
    setTimeout(() => setNotice(null), 4000);
  };

  const handleValidate = async (payment: MembershipPaymentItem) => {
    const method =
      methods[payment.id] ||
      (payment.payment_method === 'cash' || payment.payment_method === 'autre'
        ? payment.payment_method
        : 'virement');

    setBusyId(payment.id);
    const { success, error } = await validateMembershipPayment(payment.id, method);
    setBusyId(null);

    if (!success) return showNotice('err', error || 'Erreur de validation.');
    showNotice('ok', 'Paiement validé et enregistré en comptabilité.');
    await loadPending();
    dispatchAdminAlertsChanged();
    onChanged?.();
  };

  const handleDelete = async (payment: MembershipPaymentItem) => {
    const fullName = payment.sbc_members
      ? `${payment.sbc_members.first_name} ${payment.sbc_members.last_name}`
      : 'ce membre';
    if (!window.confirm(`Supprimer le paiement en attente de ${fullName} (${Number(payment.amount).toFixed(2)} EUR) ?`)) {
      return;
    }

    setBusyId(payment.id);
    const { success, error } = await deletePendingMembershipPayment(payment.id);
    setBusyId(null);

    if (!success) return showNotice('err', error || 'Erreur de suppression.');
    showNotice('ok', 'Paiement en attente supprimé.');
    await loadPending();
    dispatchAdminAlertsChanged();
    onChanged?.();
  };

  const totalPendingAmount = items.reduce((sum, item) => sum + Number(item.amount || 0), 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-surface border border-[#353535]">
        <div className="flex items-center gap-2.5 text-xs font-mono">
          <Clock className="w-4 h-4 text-primary shrink-0" />
          <span className="text-white font-bold">
            {items.length} paiement{items.length > 1 ? 's' : ''} en attente
          </span>
          <span className="text-foreground/50">
            (Total attendu : {totalPendingAmount.toFixed(2)} EUR)
          </span>
        </div>
        <button
          type="button"
          onClick={loadPending}
          disabled={loading}
          className="self-start sm:self-auto px-3 py-1.5 rounded bg-surface-high border border-[#353535] hover:border-primary text-xs font-mono text-foreground/80 hover:text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Actualiser</span>
        </button>
      </div>

      {notice && (
        <div className={`p-3 rounded-lg border text-xs font-mono flex items-center gap-2 ${
          notice.type === 'ok'
            ? 'bg-primary/10 border-primary/40 text-primary'
            : 'bg-secondary/15 border-secondary/40 text-secondary'
        }`}>
          {notice.type === 'ok' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
          <span>{notice.text}</span>
        </div>
      )}

      {loading ? (
        <div className="p-8 text-center text-xs font-mono text-foreground/50 bg-surface border border-[#353535] rounded-xl">
          Chargement des paiements en attente...
        </div>
      ) : items.length === 0 ? (
        <div className="p-8 text-center text-xs font-mono text-foreground/50 bg-surface border border-[#353535] rounded-xl">
          Aucun paiement en attente de validation.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[#353535] bg-surface">
          <table className="w-full text-left text-xs font-mono">
            <thead className="bg-surface-high border-b border-[#353535] text-[10px] uppercase text-foreground/60">
              <tr>
                <th className="px-3.5 py-2.5">Pilote</th>
                <th className="px-3.5 py-2.5">Détail &amp; Options</th>
                <th className="px-3.5 py-2.5">Saison</th>
                <th className="px-3.5 py-2.5">Montant dû</th>
                <th className="px-3.5 py-2.5">FBA</th>
                <th className="px-3.5 py-2.5">Moyen</th>
                <th className="px-3.5 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#2a2a2a]">
              {items.map((p) => {
                const selectedMethod =
                  methods[p.id] ||
                  (p.payment_method === 'cash' || p.payment_method === 'autre' ? p.payment_method : 'virement');
                const isBusy = busyId === p.id;
                const fbaStatus = p.fba_verification_status || 'not_applicable';

                return (
                  <tr key={p.id} className="hover:bg-surface-high/40">
                    <td className="px-3.5 py-3 align-top">
                      <div className="font-bold text-white">
                        {p.sbc_members ? `${p.sbc_members.first_name} ${p.sbc_members.last_name}` : p.user_id}
                      </div>
                      <div className="text-[10px] text-foreground/50">{p.sbc_members?.email}</div>
                      {p.created_at && (
                        <div className="text-[10px] text-foreground/40">
                          {new Date(p.created_at).toLocaleDateString('fr-BE')}
                        </div>
                      )}
                    </td>
                    <td className="px-3.5 py-3 align-top text-foreground/80">
                      {(() => {
                        const isSpecial = p.formula === 'special';
                        const resolvedSpecialLabel = p.special_rate_id
                          ? specialRateLabelsByYear[p.year]?.[p.special_rate_id] || p.special_rate_id
                          : null;
                        const labelText = isSpecial
                          ? resolvedSpecialLabel || 'Tarif spécial (non précisé)'
                          : FORMULA_LABELS[p.formula] || p.formula;
                        const isMissingSpecial = isSpecial && !p.special_rate_id;

                        return (
                          <>
                            <div className={`font-bold ${isMissingSpecial ? 'text-amber-300' : 'text-white'}`}>
                              {labelText}
                            </div>
                            <div className="text-[10px] text-foreground/60 space-y-0.5 mt-0.5">
                              <div>{p.includes_fba ? 'Assurance FBA incluse' : 'Sans assurance FBA'}</div>
                              {p.includes_belgian_championship && <div>+ Championnat de Belgique</div>}
                              {Number(p.applied_discount) > 0 && (
                                <div className="text-emerald-400">
                                  Remise : -{Number(p.applied_discount).toFixed(2)} EUR
                                </div>
                              )}
                              {Number(p.supplement_amount) > 0 && (
                                <div>Supplément : +{Number(p.supplement_amount).toFixed(2)} EUR</div>
                              )}
                              <div className="text-foreground/75 font-bold">
                                Net : {Number(p.amount).toFixed(2)} EUR
                              </div>
                              {p.license_number && <div>Licence : {p.license_number}</div>}
                            </div>
                          </>
                        );
                      })()}
                    </td>
                    <td className="px-3.5 py-3 align-top text-foreground/80">{p.year}</td>
                    <td className="px-3.5 py-3 align-top font-bold text-primary whitespace-nowrap">
                      {Number(p.amount).toFixed(2)} EUR
                    </td>
                    <td className="px-3.5 py-3 align-top">
                      <span className={`inline-flex px-2 py-0.5 rounded text-[10px] border ${
                        fbaStatus === 'verified'
                          ? 'bg-green-500/15 border-green-500/40 text-green-400'
                          : fbaStatus === 'unverified_pending_review'
                          ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                          : 'bg-surface-high border-[#353535] text-foreground/60'
                      }`}>
                        {FBA_STATUS_LABELS[fbaStatus] || fbaStatus}
                      </span>
                    </td>
                    <td className="px-3.5 py-3 align-top">
                      <select
                        value={selectedMethod}
                        onChange={(e) =>
                          setMethods((prev) => ({
                            ...prev,
                            [p.id]: e.target.value as 'virement' | 'cash' | 'autre',
                          }))
                        }
                        className="bg-background border border-[#353535] rounded px-2 py-1 text-[11px] text-white"
                      >
                        <option value="virement">Virement</option>
                        <option value="cash">Cash</option>
                        <option value="autre">Autre</option>
                      </select>
                    </td>
                    <td className="px-3.5 py-3 align-top text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleValidate(p)}
                          className="px-2.5 py-1.5 rounded bg-primary text-black font-anybody font-bold uppercase text-[10px] hover:bg-primary/90 cursor-pointer disabled:opacity-40 flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Valider</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDelete(p)}
                          title="Supprimer ce paiement en attente"
                          className="p-1.5 rounded bg-surface-high border border-[#353535] hover:border-secondary text-foreground/60 hover:text-secondary cursor-pointer disabled:opacity-40"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <BuvetteTabsDueSection />
    </div>
  );
}
