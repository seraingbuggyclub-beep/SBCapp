'use client';

import React, { useState } from 'react';
import { AlertTriangle, Check, Copy, QrCode, FileText } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useClubSettings } from '@/hooks/useClubSettings';
import { hasValidBankDetails } from '@/modules/admin/settings-schema';
import { generateSepaQrPayload } from '@/modules/payments/utils/sepa-qr';
import { MemberProfile, MembershipPaymentItem, MembershipPricing } from '@/types/models';

interface DashboardUnpaidSepaCardProps {
  member: MemberProfile | null;
  year: number;
  memberPayment: MembershipPaymentItem | null;
  currentYearPricing: MembershipPricing | null;
  onOpenPaymentModal: () => void;
}

export default function DashboardUnpaidSepaCard({
  member,
  year,
  memberPayment,
  currentYearPricing,
  onOpenPaymentModal,
}: DashboardUnpaidSepaCardProps) {
  const { settings, loading: settingsLoading } = useClubSettings();
  const [copiedIban, setCopiedIban] = useState(false);

  if (!member) return null;

  const hasPendingRequest = memberPayment?.status === 'pending' && memberPayment.year === year;
  const baseAmount =
    memberPayment && Number(memberPayment.amount) > 0
      ? Number(memberPayment.amount)
      : Number(currentYearPricing?.price_with_fba || 85);

  const todayIso = new Date().toISOString().slice(0, 10);
  const lateFeeDeadline = `${year}-01-31`;
  const hasLateFee = todayIso > lateFeeDeadline;
  const finalAmount = hasLateFee ? baseAmount + 10 : baseAmount;

  const fullName =
    `${member.last_name?.toUpperCase() || ''} ${member.first_name || ''}`.trim() ||
    member.email ||
    'Membre';
  const communication = `Cotisation ${year} - ${fullName}`.trim().slice(0, 140);
  const hasBank = hasValidBankDetails(settings);

  const sepaPayload =
    hasBank && finalAmount > 0
      ? generateSepaQrPayload({
          beneficiaryName: settings.club_name,
          iban: settings.bank_iban,
          amount: finalAmount,
          communication,
        })
      : '';

  const handleCopyIban = async () => {
    try {
      await navigator.clipboard.writeText(settings.bank_iban);
      setCopiedIban(true);
      setTimeout(() => setCopiedIban(false), 2000);
    } catch {
      // Clipboard indisponible
    }
  };

  return (
    <div className="p-4 md:p-5 rounded-xl border-2 border-amber-500/45 bg-amber-500/10 text-white font-mono text-xs space-y-4 shadow-[0_0_24px_rgba(245,158,11,0.12)]">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <div>
            <strong className="text-amber-300 font-bold block text-sm font-sans uppercase">
              {hasPendingRequest
                ? `Cotisation ${year} — En attente de réception`
                : `Paiement de la cotisation ${year} non reçu`}
            </strong>
            <span className="text-foreground/85 text-xs">
              Scannez directement ce QR code SEPA avec votre application bancaire pour régler votre cotisation {year}.
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenPaymentModal}
          className="px-3.5 py-2 rounded-lg bg-surface hover:bg-surface-high border border-[#353535] hover:border-primary text-[11px] font-bold uppercase text-white flex items-center gap-1.5 cursor-pointer shrink-0 self-start sm:self-center"
        >
          <FileText className="w-3.5 h-3.5 text-primary" />
          <span>Choisir / modifier ma formule</span>
        </button>
      </div>

      {hasLateFee && (
        <div className="p-2.5 rounded-lg bg-secondary/15 border border-secondary/40 text-secondary text-[11px] font-bold">
          Majoration tardive +10 € incluse après le 31/01/{year} ({baseAmount.toFixed(2)} € + 10.00 €).
        </div>
      )}

      {settingsLoading ? (
        <div className="p-4 rounded-xl bg-surface border border-[#353535] text-center text-foreground/60">
          Chargement des coordonnées bancaires...
        </div>
      ) : !hasBank ? (
        <div className="p-4 rounded-xl bg-secondary/15 border border-secondary/40 text-center text-secondary">
          Coordonnées bancaires du club indisponibles pour le moment.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
          <div className="md:col-span-5 flex flex-col items-center justify-center p-4 bg-white rounded-xl border border-zinc-300 text-black text-center">
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-zinc-700 mb-2">
              <QrCode className="w-3.5 h-3.5 text-primary" />
              <span>QR Code SEPA (EPC069-12)</span>
            </div>
            <QRCodeSVG
              value={sepaPayload}
              size={148}
              level="M"
              fgColor="#000000"
              bgColor="#FFFFFF"
            />
          </div>

          <div className="md:col-span-7 space-y-2 text-[11px] bg-background/80 p-4 rounded-xl border border-[#353535]">
            <div className="flex flex-wrap justify-between gap-2">
              <span className="text-foreground/50">Bénéficiaire :</span>
              <strong className="text-white text-right">{settings.club_name}</strong>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-foreground/50">IBAN :</span>
              <span className="flex items-center gap-1.5">
                <strong className="text-primary tracking-wider">{settings.bank_iban}</strong>
                <button
                  type="button"
                  onClick={handleCopyIban}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-surface hover:bg-surface-high border border-[#353535] text-[10px] text-white cursor-pointer"
                  title="Copier l'IBAN"
                >
                  {copiedIban ? <Check className="w-3 h-3 text-primary" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedIban ? 'Copié' : 'Copier l\'IBAN'}</span>
                </button>
              </span>
            </div>

            <div className="flex flex-wrap justify-between gap-2">
              <span className="text-foreground/50">Montant exact :</span>
              <strong className="text-primary text-sm">{finalAmount.toFixed(2)} €</strong>
            </div>

            <div className="flex flex-wrap justify-between gap-2">
              <span className="text-foreground/50">Communication :</span>
              <strong className="text-white text-right break-words">{communication}</strong>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
