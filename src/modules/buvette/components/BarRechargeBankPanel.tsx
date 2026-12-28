'use client';

import React, { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { QrCode, Copy, Check } from 'lucide-react';
import { normalizeIban } from '@/modules/admin/settings-schema';

interface BarRechargeBankPanelProps {
  settingsLoading: boolean;
  bankAvailable: boolean;
  clubName: string;
  bankName: string;
  bankIban: string;
  communication: string;
  qrPayload: string;
  validAmount: number | null;
}

export default function BarRechargeBankPanel({
  settingsLoading,
  bankAvailable,
  clubName,
  bankName,
  bankIban,
  communication,
  qrPayload,
  validAmount,
}: BarRechargeBankPanelProps) {
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const handleCopy = (text: string, field: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 2000);
  };

  if (settingsLoading) {
    return (
      <div className="p-4 rounded-xl bg-surface border border-[#353535] text-center text-foreground/60">
        Chargement des coordonnées bancaires...
      </div>
    );
  }

  if (!bankAvailable) {
    return (
      <div className="p-4 rounded-xl bg-secondary/10 border border-secondary/40 text-center text-secondary">
        Coordonnées bancaires temporairement indisponibles. Veuillez réessayer plus tard ou contacter le comité.
      </div>
    );
  }

  return (
    <>
      <div className="p-4 rounded-xl bg-surface border border-[#353535] text-center space-y-3">
        <div className="flex items-center justify-center gap-2 text-primary font-bold text-[11px] uppercase">
          <QrCode className="w-4 h-4" />
          <span>Scan QR Bancaire (via votre application bancaire)</span>
        </div>

        {validAmount !== null ? (
          <>
            <div className="inline-block p-3 bg-white rounded-xl shadow-lg">
              <QRCodeSVG value={qrPayload} size={160} level="M" fgColor="#000000" bgColor="#FFFFFF" />
            </div>
            <p className="text-[10px] text-foreground/50">
              Scannez ce QR Code avec votre application bancaire habituelle pour pré-remplir le virement de {validAmount.toFixed(2)} €.
            </p>
          </>
        ) : (
          <p className="text-[11px] text-rose-300 py-6">
            Ajustez le montant pour générer un QR Code bancaire valide.
          </p>
        )}
      </div>

      <div className="space-y-2 bg-surface-dim p-4 rounded-xl border border-[#353535]">
        <div className="flex items-center justify-between">
          <div>
            <span className="text-[9px] uppercase text-foreground/45 block">À l&apos;ordre de</span>
            <span className="font-bold text-white text-xs">{clubName}</span>
          </div>
          <span className="text-[10px] text-foreground/50 font-mono">{bankName}</span>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-[#353535]">
          <div>
            <span className="text-[9px] uppercase text-foreground/45 block">IBAN</span>
            <span className="font-mono font-bold text-primary text-xs">{bankIban}</span>
          </div>
          <button
            type="button"
            onClick={() => handleCopy(normalizeIban(bankIban), 'iban')}
            className="px-2.5 py-1 rounded-lg bg-surface border border-[#353535] text-foreground/70 hover:text-white flex items-center gap-1.5 text-[10px] cursor-pointer"
          >
            {copiedField === 'iban' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
            <span>{copiedField === 'iban' ? 'Copié !' : 'Copier'}</span>
          </button>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-[#353535]">
          <div>
            <span className="text-[9px] uppercase text-foreground/45 block">Communication à copier (important)</span>
            <span className="font-mono font-bold text-white text-[11px] break-all">{communication}</span>
          </div>
          <button
            type="button"
            onClick={() => handleCopy(communication, 'comm')}
            className="px-2.5 py-1 rounded-lg bg-surface border border-[#353535] text-foreground/70 hover:text-white flex items-center gap-1.5 text-[10px] cursor-pointer"
          >
            {copiedField === 'comm' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
            <span>{copiedField === 'comm' ? 'Copié !' : 'Copier'}</span>
          </button>
        </div>
      </div>
    </>
  );
}
