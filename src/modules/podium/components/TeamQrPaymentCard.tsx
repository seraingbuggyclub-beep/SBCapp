'use client';

import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { generateSepaQrPayload } from '@/modules/payments/utils/sepa-qr';
import { formatCurrency } from '@/lib/utils/formatters';

interface TeamQrPaymentCardProps {
  label: string;
  amount: number;
  communication: string;
  beneficiaryName: string;
  iban: string;
}

export default function TeamQrPaymentCard({
  label,
  amount,
  communication,
  beneficiaryName,
  iban,
}: TeamQrPaymentCardProps) {
  const [copied, setCopied] = useState(false);
  const payload = generateSepaQrPayload({
    beneficiaryName,
    iban,
    amount,
    communication,
  });

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(communication);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="p-4 rounded-xl bg-background border border-[#353535] flex flex-col sm:flex-row gap-4 items-center">
      {payload ? (
        <div className="p-2.5 bg-white rounded-lg shrink-0">
          <QRCodeSVG value={payload} size={112} level="M" />
        </div>
      ) : (
        <div className="w-[132px] h-[132px] rounded-lg border border-dashed border-[#454545] flex items-center justify-center text-[10px] text-foreground/50 text-center px-2 shrink-0">
          IBAN du club non configuré
        </div>
      )}

      <div className="flex-1 min-w-0 space-y-2 w-full text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-bold text-white truncate">{label}</span>
          <span className="font-mono font-bold text-primary shrink-0">
            {formatCurrency(amount)}
          </span>
        </div>

        <div className="space-y-1">
          <span className="text-[10px] font-mono uppercase text-foreground/55 block">
            Communication à indiquer
          </span>
          <div className="flex items-center gap-2 bg-surface border border-[#353535] rounded px-2.5 py-1.5">
            <code className="text-[11px] text-emerald-300 break-all flex-1">
              {communication}
            </code>
            <button
              type="button"
              onClick={handleCopy}
              className="p-1.5 rounded hover:bg-surface-high text-foreground/75 hover:text-white cursor-pointer shrink-0"
              title="Copier la communication"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        {iban && (
          <p className="text-[10px] font-mono text-foreground/55">
            IBAN : <strong className="text-foreground/80">{iban}</strong>
          </p>
        )}
      </div>
    </div>
  );
}
