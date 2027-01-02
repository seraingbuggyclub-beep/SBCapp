'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { QRCodeSVG } from 'qrcode.react';
import { MemberProfile, MembershipPaymentItem, MembershipPricing } from '@/types/models';
import { getMemberQrPayload, getMemberQrTheme } from '../utils/qrcode';
import { useSimulation } from '@/modules/admin/contexts/SimulationContext';
import QrCodeModal from './QrCodeModal';
import { Maximize2, Shield, CheckCircle2, AlertTriangle, Sparkles, Hash, ArrowRight } from 'lucide-react';

interface MemberQrCodeCardProps {
  member: MemberProfile | null;
  className?: string;
  nextYear?: number;
  nextYearPricing?: MembershipPricing | null;
  nextYearPayment?: MembershipPaymentItem | null;
}

function isPromoActive(pricing?: MembershipPricing | null): boolean {
  if (!pricing?.discount_enabled || pricing.discount_amount <= 0) return false;
  const today = new Date().toISOString().split('T')[0];
  return (!pricing.discount_start_date || today >= pricing.discount_start_date) &&
    (!pricing.discount_end_date || today <= pricing.discount_end_date);
}

export default function MemberQrCodeCard({
  member,
  className = '',
  nextYear = new Date().getFullYear() + 1,
  nextYearPricing = null,
  nextYearPayment = null,
}: MemberQrCodeCardProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const { simulatedProfile } = useSimulation();

  const effectiveMember = simulatedProfile || member;
  if (!effectiveMember) return null;

  const isSimulating = Boolean(simulatedProfile);
  const payload = getMemberQrPayload(effectiveMember.id);
  const currentYear = new Date().getFullYear();
  const theme = getMemberQrTheme(effectiveMember.payment_status, {
    role: effectiveMember.role,
    buvetteStatus: effectiveMember.buvette_status,
    paymentYear: !isSimulating && effectiveMember.payment_status === 'paid' ? currentYear : undefined,
    currentYear,
  });
  const isNonAnnual = effectiveMember.role === 'visitor' || effectiveMember.role === 'daily_member';

  const today = new Date().toISOString().split('T')[0];
  const preregDate = nextYearPricing?.preregistration_start_date || null;
  const isPreregOpen = !isNonAnnual && Boolean(preregDate && today >= preregDate);
  const isNextYearPaid = !isSimulating && nextYearPayment?.status === 'paid';
  const promoActive = isPromoActive(nextYearPricing);

  return (
    <>
      <div
        className={`h-full bg-surface border rounded-2xl p-5 relative overflow-hidden transition-all duration-300 shadow-[4px_4px_0px_#000] flex flex-col justify-between gap-4 ${theme.containerBorder} ${className}`}
      >
        {/* Glow background effect */}
        <div
          className={`absolute -top-12 -right-12 w-32 h-32 rounded-full blur-2xl pointer-events-none ${
            theme.isPaid ? 'bg-green-500/10' : 'bg-red-500/15'
          }`}
        />

        {/* Top bar: Header & Expand button */}
        <div className="flex items-center justify-between gap-2 relative z-10">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-primary/10 border border-primary/30 text-primary">
              <Shield className="w-4 h-4" />
            </div>
            <div>
              <span className="font-anybody font-black text-xs uppercase tracking-wider text-white block">
                {isNonAnnual ? 'Pass Buvette SBC' : 'Pass Pilote Officiel'}
              </span>
              <span className="text-[10px] font-mono text-foreground/50">
                Seraing Buggy Club
              </span>
            </div>
          </div>

          <button
            onClick={() => setModalOpen(true)}
            className="px-2.5 py-1 rounded-lg bg-surface hover:bg-surface-high border border-[#353535] text-xs font-mono text-foreground/70 hover:text-white flex items-center gap-1.5 transition-all cursor-pointer hover:border-primary"
            title="Agrandir le QR Code pour le scanner"
          >
            <Maximize2 className="w-3.5 h-3.5 text-primary" />
            <span className="text-[11px] font-bold">Agrandir</span>
          </button>
        </div>

        {/* Middle: Content with QR Code and Pilot details */}
        <div className="flex items-center gap-4 relative z-10">
          {/* QR Code thumbnail (Clickable to open modal) */}
          <div
            onClick={() => setModalOpen(true)}
            className={`p-2.5 rounded-xl border bg-black shrink-0 cursor-pointer transition-transform hover:scale-105 group relative ${theme.containerBorder} ${theme.glowClass}`}
            title="Cliquer pour afficher en grand écran"
          >
            <QRCodeSVG
              value={payload}
              size={84}
              level="M"
              fgColor={theme.fgColor}
              bgColor="transparent"
            />
            <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 rounded-xl transition-opacity flex items-center justify-center">
              <Maximize2 className="w-4 h-4 text-white" />
            </div>
          </div>

          {/* Pilot information */}
          <div className="space-y-1.5 min-w-0 flex-1">
            <h3 className="font-anybody font-black text-base md:text-lg text-white uppercase tracking-tight truncate">
              {effectiveMember.first_name} {effectiveMember.last_name}
            </h3>

            {!isNonAnnual && (
              <div className="space-y-1 text-xs font-mono">
                <div className="flex items-center gap-1.5 text-foreground/70">
                  <span className="text-foreground/40">Licence FBA :</span>
                  <span className="font-bold text-primary truncate">
                    {effectiveMember.fba_license_number || effectiveMember.license_number || 'En attente'}
                  </span>
                </div>

                {effectiveMember.transponder_number && (
                  <div className="flex items-center gap-1.5 text-foreground/60 text-[11px]">
                    <Hash className="w-3 h-3 text-foreground/40" />
                    <span>Transpondeur : {effectiveMember.transponder_number}</span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Bottom: Status Badge */}
        <div className="pt-2 border-t border-[#353535] relative z-10 flex items-center justify-between gap-2">
          <div className={`px-2.5 py-1 rounded-lg border flex items-center gap-1.5 text-[11px] font-mono font-bold ${theme.badgeClass}`}>
            {theme.isPaid ? (
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            )}
            <span className="truncate">{theme.badgeText}</span>
          </div>

          <span className="text-[10px] font-mono text-foreground/40 shrink-0">
            ID: {effectiveMember.id.substring(0, 8)}...
          </span>
        </div>

        {/* Bandeau compact réinscription N+1 */}
        {isPreregOpen && (
          <div className="pt-2 border-t border-[#353535] relative z-10 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
            {isNextYearPaid ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-green-500/15 border border-green-500/40 text-green-400 font-bold">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                Réinscrit Saison {nextYear}
              </span>
            ) : (
              <>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-white font-bold">Réinscriptions {nextYear} ouvertes</span>
                  {promoActive && nextYearPricing && (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-primary/20 border border-primary/40 text-primary text-[9px] font-bold">
                      <Sparkles className="w-2.5 h-2.5" />
                      -{nextYearPricing.discount_amount.toFixed(0)}€
                    </span>
                  )}
                </div>
                <Link
                  href={`/dashboard?renew=${nextYear}`}
                  className="px-2.5 py-1 rounded-lg bg-primary text-black font-anybody font-black uppercase text-[10px] tracking-wider border border-black hover:bg-secondary hover:text-white transition-all flex items-center gap-1 shrink-0"
                >
                  <span>Me réinscrire {nextYear}</span>
                  <ArrowRight className="w-3 h-3" />
                </Link>
              </>
            )}
          </div>
        )}
      </div>

      {/* Fullscreen Sun Mode Modal */}
      {modalOpen && (
        <QrCodeModal
          member={effectiveMember}
          isOpen={modalOpen}
          onClose={() => setModalOpen(false)}
        />
      )}
    </>
  );
}
