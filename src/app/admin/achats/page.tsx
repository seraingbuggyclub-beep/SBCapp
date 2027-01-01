'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, CheckCircle2, AlertCircle, RefreshCw, Receipt } from 'lucide-react';
import { getBarRegisters } from '@/modules/buvette/actions/register-actions';
import type { BarRegisterItem } from '@/modules/buvette/schemas/register.schema';
import { getPurchasesList } from '@/modules/accounting/purchase-actions';
import type { PurchaseItem } from '@/modules/accounting/purchase-schema';
import ClubInvoiceInfoCard from '@/modules/accounting/components/purchases/ClubInvoiceInfoCard';
import PurchaseForm from '@/modules/accounting/components/purchases/PurchaseForm';
import PurchasesList from '@/modules/accounting/components/purchases/PurchasesList';

export default function AdminAchatsPage() {
  const [items, setItems] = useState<PurchaseItem[]>([]);
  const [registers, setRegisters] = useState<BarRegisterItem[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    const [pRes, rRes] = await Promise.all([getPurchasesList(), getBarRegisters()]);
    setItems(pRes.items);
    setIsAdmin(pRes.isAdmin);
    setRegisters(rRes.registers);
    if (pRes.error) {
      setNotice({ type: 'err', text: pRes.error });
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const showNotice = (type: 'ok' | 'err', text: string) => {
    setNotice({ type, text });
    setTimeout(() => setNotice(null), 4500);
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-5 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#353535] pb-4">
        <div className="flex items-center gap-3">
          <Link
            href="/admin"
            className="p-2 rounded-lg bg-surface hover:bg-surface-high border border-[#353535] text-foreground/60 hover:text-white"
            title="Retour Administration"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <Receipt className="w-5 h-5 text-primary" />
              <h1 className="font-anybody font-black text-xl sm:text-2xl uppercase tracking-tight text-white sport-skew">
                Achats &amp; <span className="text-primary">Remboursements</span>
              </h1>
            </div>
            <p className="text-xs font-mono text-foreground/50">
              {isAdmin
                ? 'Saisie rapide avec pièce justificative obligatoire et validation des demandes référents.'
                : 'Déclarez un achat approuvé par le comité ou demandez le remboursement d\'une avance.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={loadData}
          disabled={loading}
          className="self-start sm:self-auto px-3 py-2 rounded-lg bg-surface hover:bg-surface-high border border-[#353535] text-foreground/80 text-xs font-mono flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Actualiser</span>
        </button>
      </div>

      {notice && (
        <div
          className={`p-3 rounded-xl border text-xs font-mono flex items-center gap-2 ${
            notice.type === 'ok'
              ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-300'
              : 'bg-secondary/15 border-secondary/40 text-secondary'
          }`}
        >
          {notice.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      <ClubInvoiceInfoCard />

      <PurchaseForm isAdmin={isAdmin} registers={registers} onCreated={loadData} />

      <PurchasesList
        items={items}
        isAdmin={isAdmin}
        registers={registers}
        onChanged={loadData}
        onNotice={showNotice}
      />
    </div>
  );
}
