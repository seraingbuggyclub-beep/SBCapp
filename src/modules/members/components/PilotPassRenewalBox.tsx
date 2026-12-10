'use client';

import React from 'react';
import { CheckCircle2, Clock, QrCode, Sparkles, ArrowRight, Calendar } from 'lucide-react';
import { MembershipPaymentItem, MembershipPricing } from '@/types/models';

interface PilotPassRenewalBoxProps {
  nextYear: number;
  nextYearPayment: MembershipPaymentItem | null;
  nextYearPricing: MembershipPricing | null;
  onRenewNextYear: () => void;
}

function isNextPromoActive(pricing: MembershipPricing | null): boolean {
  if (!pricing?.discount_enabled || pricing.discount_amount <= 0) return false;
  const today = new Date().toISOString().split('T')[0];
  return (!pricing.discount_start_date || today >= pricing.discount_start_date) &&
    (!pricing.discount_end_date || today <= pricing.discount_end_date);
}

function formatDateFr(isoDate: string): string {
  const [y, m, d] = isoDate.split('-');
  return y && m && d ? `${d}/${m}/${y}` : isoDate;
}

export default function PilotPassRenewalBox({
  nextYear,
  nextYearPayment,
  nextYearPricing,
  onRenewNextYear,
}: PilotPassRenewalBoxProps) {
  const today = new Date().toISOString().split('T')[0];
  const preregDate = nextYearPricing?.preregistration_start_date || null;
  const isPreregOpen = Boolean(preregDate && today >= preregDate);
  const promoActive = isNextPromoActive(nextYearPricing);

  return (
    <div className="p-3.5 rounded-xl bg-background/80 border border-[#353535] flex flex-col sm:flex-row sm:items-center justify-between gap-3 font-mono text-xs">
      {nextYearPayment?.status === 'paid' ? (
        <div className="inline-flex items-center gap-2 text-green-400 font-bold">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>Réinscrit pour la saison {nextYear}</span>
        </div>
      ) : nextYearPayment?.status === 'pending' ? (
        <>
          <span className="text-yellow-300 flex items-center gap-2 text-[11px]">
            <Clock className="w-4 h-4 shrink-0" />
            <span>Demande de réinscription {nextYear} enregistrée (en attente de validation)</span>
          </span>
          <button
            type="button"
            onClick={onRenewNextYear}
            className="px-3 py-1.5 rounded-lg bg-surface hover:bg-surface-high border border-[#353535] hover:border-primary text-white text-[11px] font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <QrCode className="w-3.5 h-3.5 text-primary" />
            <span>Revoir le QR SEPA</span>
          </button>
        </>
      ) : isPreregOpen ? (
        <>
          <div className="space-y-1">
            <span className="text-white font-bold block">
              Les réinscriptions pour la saison {nextYear} sont ouvertes !
            </span>
            {promoActive && nextYearPricing && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/20 border border-primary/40 text-primary text-[10px] font-bold">
                <Sparkles className="w-3 h-3" />
                Réduction saisonnière -{nextYearPricing.discount_amount.toFixed(0)}€ active
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onRenewNextYear}
            className="px-4 py-2 rounded-lg bg-primary text-black font-anybody font-black uppercase text-xs tracking-wider border border-black hover:bg-secondary hover:text-white transition-all sport-skew shadow-[3px_3px_0px_#000] cursor-pointer shrink-0 flex items-center gap-1.5"
          >
            <span className="transform skew-x-8 flex items-center gap-1.5">
              <span>Se réinscrire pour la saison {nextYear}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </button>
        </>
      ) : preregDate ? (
        <span className="text-foreground/65 text-[11px] flex items-center gap-2">
          <Calendar className="w-4 h-4 text-primary shrink-0" />
          <span>Réinscriptions pour la saison {nextYear} ouvertes à partir du {formatDateFr(preregDate)}</span>
        </span>
      ) : (
        <span className="text-foreground/50 text-[11px] flex items-center gap-2">
          <Calendar className="w-4 h-4 text-foreground/40 shrink-0" />
          <span>Réinscriptions {nextYear} pas encore ouvertes</span>
        </span>
      )}
    </div>
  );
}
