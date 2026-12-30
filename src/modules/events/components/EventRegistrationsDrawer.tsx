'use client';

import React, { useState } from 'react';
import { X, Download, Users, CheckCircle2, Banknote, CreditCard, Ban } from 'lucide-react';
import { ClubEvent, SelectedCategoryItem, SelectedMealItem } from '@/types/models';
import { formatCurrency } from '@/lib/utils/formatters';
import { isSimulatorTestAccount } from '@/modules/members/utils/test-accounts';
import {
  validateEventRegistrationPayment,
  cancelEventRegistrationAdmin,
} from '../registration-payment-actions';
import ModalPortal from '@/components/ui/ModalPortal';

export interface EventRegistrationAdminItem {
  id: string;
  race_category: string;
  food_options: string[] | null;
  selected_meals: SelectedMealItem[] | null;
  selected_categories: SelectedCategoryItem[] | null;
  transponder_id: string | null;
  amount_due?: number;
  total_paid: number;
  payment_status?: string;
  payment_method?: string | null;
  created_at: string | null;
  sbc_members: {
    id: string;
    first_name: string;
    last_name: string;
    email: string;
    phone: string | null;
    license_number: string | null;
  } | null;
}

interface EventRegistrationsDrawerProps {
  event: ClubEvent | null;
  registrations: EventRegistrationAdminItem[];
  loading: boolean;
  onClose: () => void;
  onRefresh?: () => void | Promise<void>;
}

export default function EventRegistrationsDrawer({
  event,
  registrations,
  loading,
  onClose,
  onRefresh,
}: EventRegistrationsDrawerProps) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  if (!event) return null;

  const handleValidate = async (regId: string, method: 'bank_transfer' | 'cash') => {
    setBusyId(regId);
    setActionError(null);
    const res = await validateEventRegistrationPayment(regId, method);
    setBusyId(null);
    if (!res.success) {
      setActionError(res.error || 'Erreur lors de la validation.');
      return;
    }
    if (onRefresh) await onRefresh();
  };

  const handleCancel = async (regId: string) => {
    setBusyId(regId);
    setActionError(null);
    const res = await cancelEventRegistrationAdmin(regId);
    setBusyId(null);
    if (!res.success) {
      setActionError(res.error || "Erreur lors de l'annulation.");
      return;
    }
    if (onRefresh) await onRefresh();
  };

  const handleExportCsv = () => {
    const realRegistrations = registrations.filter(
      (r) => !isSimulatorTestAccount(r.sbc_members?.email)
    );
    if (realRegistrations.length === 0) return;
    const headers = ['Nom', 'Prénom', 'Email', 'Téléphone', 'Licence FBA', 'Catégorie', 'Transpondeur', 'Repas', 'Montant dû', 'Statut'];
    const rows = realRegistrations.map((r) => [
      r.sbc_members?.last_name || '',
      r.sbc_members?.first_name || '',
      r.sbc_members?.email || '',
      r.sbc_members?.phone || '',
      r.sbc_members?.license_number || '',
      r.race_category || '',
      r.transponder_id || 'Location club',
      (r.food_options || []).join(' + '),
      formatCurrency(Number(r.amount_due ?? r.total_paid ?? 0)),
      r.payment_status || 'pending',
    ]);

    const csvContent = [headers.join(';'), ...rows.map((e) => e.join(';'))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `inscrits_${event.title.replace(/\s+/g, '_')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <ModalPortal isOpen={Boolean(event)} onClose={onClose}>
      <div className="premium-card rounded-lg max-w-4xl w-full border border-primary/40 overflow-hidden max-h-[85vh] flex flex-col">
        <div className="p-5 bg-surface-dim border-b border-[#353535] flex items-center justify-between">
          <div>
            <span className="text-[10px] font-mono text-primary uppercase font-bold tracking-wider">Registre des Engagés</span>
            <h3 className="font-anybody font-black text-lg text-white uppercase sport-skew">{event.title}</h3>
          </div>
          <div className="flex items-center gap-3">
            {registrations.length > 0 && (
              <button
                onClick={handleExportCsv}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-primary/10 hover:bg-primary/20 border border-primary/40 text-primary font-mono text-xs font-bold uppercase cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV</span>
              </button>
            )}
            <button
              onClick={onClose}
              aria-label="Fermer le panneau"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded text-foreground/40 hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-6 overflow-y-auto space-y-4">
          {actionError && (
            <div className="p-3 rounded bg-secondary/15 border border-secondary/30 text-secondary text-xs font-mono">
              {actionError}
            </div>
          )}

          {loading ? (
            <div className="p-8 text-center font-mono text-xs text-foreground/50">Chargement des inscriptions...</div>
          ) : registrations.length === 0 ? (
            <div className="p-8 text-center font-mono text-xs text-foreground/50 border border-[#353535] rounded">
              <Users className="w-8 h-8 mx-auto text-foreground/20 mb-2" />
              <p>Aucun pilote inscrit pour le moment.</p>
            </div>
          ) : (
            <div className="divide-y divide-[#353535] border border-[#353535] rounded overflow-x-auto">
              <table className="w-full text-left font-mono text-xs">
                <thead className="bg-surface-dim text-[10px] text-foreground/40 uppercase">
                  <tr>
                    <th className="p-3">Pilote</th>
                    <th className="p-3">Catégories</th>
                    <th className="p-3">Statut</th>
                    <th className="p-3 text-right">Montant</th>
                    <th className="p-3 text-right">Validation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#353535]/50">
                  {registrations.map((reg) => {
                    const status = reg.payment_status || 'pending';
                    const amount = Number(reg.amount_due ?? reg.total_paid ?? 0);
                    return (
                      <tr key={reg.id} className="hover:bg-surface-high/20">
                        <td className="p-3">
                          <div className="font-bold text-white font-sans">
                            {reg.sbc_members?.first_name} {reg.sbc_members?.last_name}
                          </div>
                          <div className="text-[10px] text-foreground/40">{reg.sbc_members?.phone || reg.sbc_members?.email}</div>
                        </td>
                        <td className="p-3">
                          <span className="text-primary font-bold">{reg.race_category}</span>
                          {reg.transponder_id && <div className="text-[10px] text-foreground/50">TP: {reg.transponder_id}</div>}
                        </td>
                        <td className="p-3">
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${
                            status === 'paid'
                              ? 'bg-success/15 text-success border-success/30'
                              : status === 'cancelled'
                              ? 'bg-surface text-foreground/40 border-[#353535]'
                              : 'bg-yellow-500/15 text-yellow-300 border-yellow-500/30'
                          }`}>
                            {status === 'paid' ? 'Payé' : status === 'cancelled' ? 'Annulé' : 'En attente'}
                          </span>
                        </td>
                        <td className="p-3 text-right font-bold text-white">{formatCurrency(amount)}</td>
                        <td className="p-3 text-right">
                          {status === 'pending' && (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={busyId === reg.id}
                                onClick={() => handleValidate(reg.id, 'bank_transfer')}
                                className="px-2 py-1 rounded bg-primary/15 hover:bg-primary/25 border border-primary/30 text-primary text-[10px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                title="Valider paiement par virement"
                              >
                                <CreditCard className="w-3 h-3" />
                                <span>Virement</span>
                              </button>
                              <button
                                type="button"
                                disabled={busyId === reg.id}
                                onClick={() => handleValidate(reg.id, 'cash')}
                                className="px-2 py-1 rounded bg-success/15 hover:bg-success/25 border border-success/30 text-success text-[10px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                title="Valider paiement en espèces"
                              >
                                <Banknote className="w-3 h-3" />
                                <span>Cash</span>
                              </button>
                              <button
                                type="button"
                                disabled={busyId === reg.id}
                                onClick={() => handleCancel(reg.id)}
                                className="p-1 rounded bg-surface hover:bg-secondary/20 border border-[#353535] text-foreground/50 hover:text-secondary cursor-pointer disabled:opacity-50"
                                title="Annuler l'inscription"
                              >
                                <Ban className="w-3 h-3" />
                              </button>
                            </div>
                          )}
                          {status === 'paid' && <CheckCircle2 className="w-4 h-4 text-success inline" />}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </ModalPortal>
  );
}
