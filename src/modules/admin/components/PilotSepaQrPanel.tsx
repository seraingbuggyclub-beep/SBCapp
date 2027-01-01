'use client';

import React, { useState } from 'react';
import { AlertCircle, Check, Copy, QrCode } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useClubSettings } from '@/hooks/useClubSettings';
import { hasValidBankDetails } from '@/modules/admin/settings-schema';
import { generateSepaQrPayload } from '@/modules/payments/utils/sepa-qr';

interface PilotSepaQrPanelProps {
  year: number;
  amount: number;
  memberName: string;
}

export default function PilotSepaQrPanel({
  year,
  amount,
  memberName,
}: PilotSepaQrPanelProps) {
  const { settings } = useClubSettings();
  const [copiedIban, setCopiedIban] = useState(false);

  const hasBank = hasValidBankDetails(settings);
  const communication = `Cotisation ${year} - ${memberName}`.trim().slice(0, 140);
  const numericAmount = Number.isFinite(amount) && amount > 0 ? amount : 0;

  const payload =
    hasBank && numericAmount > 0
      ? generateSepaQrPayload({
          beneficiaryName: settings.club_name,
          iban: settings.bank_iban,
          amount: numericAmount,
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

  if (!hasBank) {
    return (
      <div className="p-3 rounded-xl bg-secondary/15 border border-secondary/40 text-secondary text-[11px] font-mono flex items-center gap-2">
        <AlertCircle className="w-4 h-4 shrink-0" />
        <span>IBAN du club manquant ou invalide dans les paramètres.</span>
      </div>
    );
  }

  return (
    <div className="p-4 rounded-xl bg-surface-dim border border-primary/30 space-y-3 font-mono text-xs">
      <div className="flex items-center gap-2 text-primary font-bold uppercase text-[10px] tracking-wider">
        <QrCode className="w-3.5 h-3.5 shrink-0" />
        <span>QR Code SEPA (EPC069-12) — virement bancaire</span>
      </div>

      {payload ? (
        <div className="flex justify-center p-3 bg-white rounded-xl">
          <QRCodeSVG
            value={payload}
            size={148}
            level="M"
            fgColor="#000000"
            bgColor="#FFFFFF"
          />
        </div>
      ) : (
        <div className="p-2.5 rounded-lg bg-background border border-[#353535] text-foreground/55 text-center text-[11px]">
          Indiquez un montant supérieur à 0 € pour générer le QR code.
        </div>
      )}

      <div className="space-y-1.5 text-[11px] text-foreground/85 bg-background/70 p-3 rounded-lg border border-[#353535]">
        <div className="flex justify-between gap-2">
          <span className="text-foreground/50">Bénéficiaire :</span>
          <span className="font-bold text-white text-right">{settings.club_name}</span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-foreground/50">IBAN :</span>
          <span className="font-bold text-white flex items-center gap-1.5">
            <span>{settings.bank_iban}</span>
            <button
              type="button"
              onClick={handleCopyIban}
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-surface hover:bg-surface-high border border-[#353535] text-[10px] text-primary cursor-pointer"
              title="Copier l'IBAN"
            >
              {copiedIban ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              <span>{copiedIban ? 'Copié' : 'Copier'}</span>
            </button>
          </span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-foreground/50">Montant :</span>
          <span className="font-bold text-primary">{numericAmount.toFixed(2)} €</span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-foreground/50">Communication :</span>
          <span className="text-white text-right break-words">{communication}</span>
        </div>
      </div>
    </div>
  );
}
