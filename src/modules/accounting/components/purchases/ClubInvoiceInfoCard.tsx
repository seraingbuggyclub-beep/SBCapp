'use client';

import React, { useState } from 'react';
import { Building2, Check, ChevronDown, ChevronUp, Copy } from 'lucide-react';
import { useClubSettings } from '@/hooks/useClubSettings';

export default function ClubInvoiceInfoCard() {
  const { settings } = useClubSettings();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const invoiceBlock = [
    settings.club_name,
    settings.address_full,
    `BCE / TVA : ${settings.bce_number}`,
    `Email : ${settings.email}`,
  ].join('\n');

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(invoiceBlock);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard indisponible
    }
  };

  return (
    <div className="rounded-xl border border-primary/30 bg-primary/5 overflow-hidden font-mono text-xs">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-primary/10 transition-colors"
      >
        <div className="flex items-center gap-2 text-primary font-bold uppercase tracking-wider text-[11px]">
          <Building2 className="w-4 h-4 shrink-0" />
          <span>Coordonnées officielles de l&apos;ASBL (facturation)</span>
        </div>
        {open ? <ChevronUp className="w-4 h-4 text-primary" /> : <ChevronDown className="w-4 h-4 text-primary" />}
      </button>

      {open && (
        <div className="px-4 pb-4 pt-1 border-t border-primary/20 space-y-2.5 text-foreground/85">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <span className="text-[10px] uppercase text-foreground/50 block">Nom officiel</span>
              <span className="font-bold text-white">{settings.club_name}</span>
            </div>
            <div>
              <span className="text-[10px] uppercase text-foreground/50 block">N° BCE / TVA</span>
              <span className="font-bold text-white">{settings.bce_number}</span>
            </div>
            <div>
              <span className="text-[10px] uppercase text-foreground/50 block">Adresse</span>
              <span>{settings.address_full}</span>
            </div>
            <div>
              <span className="text-[10px] uppercase text-foreground/50 block">E-mail facturation</span>
              <span>{settings.email}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-black font-bold text-[11px] uppercase cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Coordonnées copiées' : 'Copier pour facture'}</span>
          </button>
        </div>
      )}
    </div>
  );
}
