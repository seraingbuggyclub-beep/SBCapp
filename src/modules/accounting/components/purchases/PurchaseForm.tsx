'use client';

import React, { useState, useRef } from 'react';
import { AlertCircle, CheckCircle2, Camera, FileText, Save, Upload } from 'lucide-react';
import type { BarRegisterItem } from '@/modules/buvette/schemas/register.schema';
import { getAccountingCategoryLabel } from '../../categories';
import {
  EXPENSE_CATEGORIES,
  PURCHASE_MODE_LABELS,
  PurchasePaymentMode,
} from '../../purchase-schema';
import { createPurchaseRequest } from '../../purchase-actions';

interface PurchaseFormProps {
  isAdmin: boolean;
  registers: BarRegisterItem[];
  onCreated: () => void;
}

export default function PurchaseForm({ isAdmin, registers, onCreated }: PurchaseFormProps) {
  const todayIso = new Date().toISOString().split('T')[0];
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [purchaseDate, setPurchaseDate] = useState(todayIso);
  const [label, setLabel] = useState('');
  const [category, setCategory] = useState<(typeof EXPENSE_CATEGORIES)[number]>('ACHAT_MATERIEL');
  const [amount, setAmount] = useState('');
  const [paymentMode, setPaymentMode] = useState<PurchasePaymentMode>('ASBL_CARD');
  const [registerId, setRegisterId] = useState('');
  const [committeeAck, setCommitteeAck] = useState(false);
  const [invoiceAck, setInvoiceAck] = useState(false);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!selectedFile) {
      setErrorMsg('La pièce justificative (photo du ticket ou PDF de facture) est obligatoire.');
      return;
    }

    const numericAmount = Number(amount.replace(',', '.'));
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setErrorMsg('Veuillez indiquer un montant valide supérieur à 0 €.');
      return;
    }

    if (paymentMode === 'CASH_REGISTER' && !registerId) {
      setErrorMsg('Veuillez sélectionner la caisse espèces utilisée.');
      return;
    }

    if (!isAdmin && (!committeeAck || !invoiceAck)) {
      setErrorMsg('Veuillez cocher les deux confirmations obligatoires avant l\'envoi.');
      return;
    }

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('file', selectedFile);
      fd.append('year', purchaseDate.slice(0, 4));

      const uploadRes = await fetch('/api/accounting/receipts', {
        method: 'POST',
        body: fd,
      });
      const uploadJson = await uploadRes.json();
      if (!uploadRes.ok) {
        setErrorMsg(uploadJson.error || 'Échec de l\'upload du justificatif.');
        setSubmitting(false);
        return;
      }

      const res = await createPurchaseRequest({
        purchaseDate,
        label: label.trim(),
        category,
        amount: numericAmount,
        paymentMode,
        registerId: paymentMode === 'CASH_REGISTER' ? registerId : null,
        receiptStorageKey: uploadJson.storageKey,
        receiptFilename: uploadJson.filename,
        receiptMimeType: uploadJson.mimeType,
        committeeApprovedAck: isAdmin ? true : committeeAck,
        invoiceRequestedAck: isAdmin ? true : invoiceAck,
      });

      if (!res.success) {
        setErrorMsg(res.error || 'Erreur lors de l\'enregistrement.');
        setSubmitting(false);
        return;
      }

      setLabel('');
      setAmount('');
      setSelectedFile(null);
      setCommitteeAck(false);
      setInvoiceAck(false);
      if (cameraInputRef.current) cameraInputRef.current.value = '';
      if (fileInputRef.current) fileInputRef.current.value = '';

      setSuccessMsg(
        isAdmin
          ? res.status === 'TO_REIMBURSE'
            ? 'Avance enregistrée au statut "À rembourser".'
            : 'Achat validé et enregistré au Grand Livre.'
          : 'Demande transmise au comité (statut : En attente de validation).'
      );
      onCreated();
      setTimeout(() => setSuccessMsg(null), 5000);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur réseau.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="p-4 sm:p-5 rounded-xl bg-surface border border-[#353535] space-y-4 font-mono text-xs shadow-[4px_4px_0px_#000]"
    >
      <div className="flex items-center justify-between gap-2 border-b border-[#353535] pb-2.5">
        <h2 className="font-anybody font-black text-base uppercase tracking-tight text-white sport-skew">
          Nouvel achat / Demande de remboursement
        </h2>
        <span className="text-[10px] text-foreground/50 uppercase">Justificatif obligatoire</span>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-lg bg-secondary/15 border border-secondary/40 text-secondary flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
      {successMsg && (
        <div className="p-3 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="space-y-1">
          <span className="text-[10px] uppercase text-foreground/60">Date *</span>
          <input
            type="date"
            value={purchaseDate}
            onChange={(e) => setPurchaseDate(e.target.value)}
            required
            className="w-full min-h-[42px] bg-background border border-[#353535] rounded-lg px-3 py-2 text-white focus:outline-none focus:border-primary"
          />
        </label>

        <label className="space-y-1">
          <span className="text-[10px] uppercase text-foreground/60">Montant (€) *</span>
          <input
            type="number"
            step="0.01"
            min="0.01"
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0.00"
            required
            className="w-full min-h-[42px] bg-background border border-[#353535] rounded-lg px-3 py-2 text-base font-bold text-white focus:outline-none focus:border-primary"
          />
        </label>
      </div>

      <label className="block space-y-1">
        <span className="text-[10px] uppercase text-foreground/60">Libellé / Description *</span>
        <input
          type="text"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="Ex : Facture bricolage visserie podium"
          required
          className="w-full min-h-[42px] bg-background border border-[#353535] rounded-lg px-3 py-2 text-white focus:outline-none focus:border-primary"
        />
      </label>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="space-y-1">
          <span className="text-[10px] uppercase text-foreground/60">Catégorie *</span>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as (typeof EXPENSE_CATEGORIES)[number])}
            className="w-full min-h-[42px] bg-background border border-[#353535] rounded-lg px-3 py-2 text-white focus:outline-none focus:border-primary font-sans"
          >
            {EXPENSE_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {getAccountingCategoryLabel(cat)}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1">
          <span className="text-[10px] uppercase text-foreground/60">Mode de paiement *</span>
          <select
            value={paymentMode}
            onChange={(e) => setPaymentMode(e.target.value as PurchasePaymentMode)}
            className="w-full min-h-[42px] bg-background border border-[#353535] rounded-lg px-3 py-2 text-white focus:outline-none focus:border-primary font-sans"
          >
            {(['ASBL_CARD', 'CASH_REGISTER', 'PERSONAL_ADVANCE'] as PurchasePaymentMode[]).map((mode) => (
              <option key={mode} value={mode}>
                {PURCHASE_MODE_LABELS[mode]}
              </option>
            ))}
          </select>
        </label>
      </div>

      {paymentMode === 'CASH_REGISTER' && (
        <label className="block space-y-1">
          <span className="text-[10px] uppercase text-foreground/60">Caisse espèces utilisée *</span>
          <select
            value={registerId}
            onChange={(e) => setRegisterId(e.target.value)}
            required
            className="w-full min-h-[42px] bg-background border border-[#353535] rounded-lg px-3 py-2 text-white focus:outline-none focus:border-primary font-sans"
          >
            <option value="">Choisir une caisse...</option>
            {registers.map((reg) => (
              <option key={reg.id} value={reg.id}>
                {reg.name} ({reg.current_float.toFixed(2)} €)
              </option>
            ))}
          </select>
        </label>
      )}

      {/* Upload justificatif obligatoire */}
      <div className="space-y-2">
        <span className="text-[10px] uppercase text-foreground/60 block">
          Pièce justificative (photo ticket ou facture PDF, max 10 Mo) *
        </span>
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
          className="hidden"
          id="purchase-receipt-camera"
        />
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,application/pdf"
          onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
          className="hidden"
          id="purchase-receipt-file"
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <label
            htmlFor="purchase-receipt-camera"
            className="flex items-center justify-center gap-2 min-h-[46px] px-4 py-2.5 rounded-lg border border-primary/45 bg-primary/10 hover:bg-primary/20 text-primary font-bold cursor-pointer transition-colors"
          >
            <Camera className="w-4 h-4 shrink-0" />
            <span>Prendre une photo</span>
          </label>

          <label
            htmlFor="purchase-receipt-file"
            className="flex items-center justify-center gap-2 min-h-[46px] px-4 py-2.5 rounded-lg border border-[#444] bg-background hover:border-primary text-foreground/85 hover:text-white font-bold cursor-pointer transition-colors"
          >
            <Upload className="w-4 h-4 shrink-0 text-primary" />
            <span>Joindre un fichier (PDF / image)</span>
          </label>
        </div>

        {selectedFile && (
          <div className="flex items-center gap-2 px-3 py-2 rounded-lg border border-emerald-500/45 bg-emerald-500/10 text-emerald-300">
            <FileText className="w-4 h-4 shrink-0" />
            <span className="truncate font-bold">{selectedFile.name}</span>
          </div>
        )}
      </div>

      {/* Cases obligatoires pour référents */}
      {!isAdmin && (
        <div className="p-3 rounded-lg bg-surface-dim border border-amber-500/30 space-y-2">
          <label className="flex items-start gap-2 cursor-pointer text-foreground/90">
            <input
              type="checkbox"
              checked={committeeAck}
              onChange={(e) => setCommitteeAck(e.target.checked)}
              className="mt-0.5 accent-primary"
              required
            />
            <span>Je confirme que cet achat a été validé préalablement par le comité.</span>
          </label>
          <label className="flex items-start gap-2 cursor-pointer text-foreground/90">
            <input
              type="checkbox"
              checked={invoiceAck}
              onChange={(e) => setInvoiceAck(e.target.checked)}
              className="mt-0.5 accent-primary"
              required
            />
            <span>Je confirme qu&apos;une facture au nom officiel de l&apos;ASBL a été demandée / jointe.</span>
          </label>
        </div>
      )}

      <div className="pt-1 flex justify-end">
        <button
          type="submit"
          disabled={submitting}
          className="w-full sm:w-auto premium-btn min-h-[44px] text-xs px-6 py-2.5 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
        >
          <Save className="w-4 h-4" />
          <span className="transform skew-x-8">
            {submitting
              ? 'Envoi en cours...'
              : isAdmin
              ? paymentMode === 'PERSONAL_ADVANCE'
                ? 'Enregistrer l\'avance'
                : 'Valider & Comptabiliser'
              : 'Soumettre pour validation'}
          </span>
        </button>
      </div>
    </form>
  );
}
