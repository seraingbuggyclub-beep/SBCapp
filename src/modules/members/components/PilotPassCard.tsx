'use client';

import React, { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Shield, Maximize2, CheckCircle2, AlertTriangle, Calendar, Trophy } from 'lucide-react';
import { MemberProfile, MembershipPaymentItem, MembershipPricing } from '@/types/models';
import { getMemberQrPayload, getMemberQrTheme } from '../utils/qrcode';
import { resolveMemberSeasonStatus } from '../utils/membership-season';
import QrCodeModal from './QrCodeModal';
import PilotPassRenewalBox from './PilotPassRenewalBox';

interface PilotPassCardProps {
  member: MemberProfile | null;
  currentYear: number;
  currentYearPayment: MembershipPaymentItem | null;
  nextYearPayment: MembershipPaymentItem | null;
  nextYearPricing: MembershipPricing | null;
  onRenewNextYear: () => void;
}

function getFbaLabel(
  memberPaid: boolean,
  payment: MembershipPaymentItem | null
): { label: string; tone: 'ok' | 'warn' | 'err' } {
  if (!payment) {
    return memberPaid
      ? { label: 'Incluse via SBC', tone: 'ok' }
      : { label: 'En attente de règlement', tone: 'warn' };
  }
  if (payment.formula === 'without_fba') {
    if (payment.fba_verification_status === 'verified') return { label: 'Licence externe vérifiée', tone: 'ok' };
    if (payment.fba_verification_status === 'rejected_supplement_due') return { label: 'Complément assurance requis', tone: 'err' };
    return { label: 'En cours de vérification', tone: 'warn' };
  }
  return memberPaid ? { label: 'Incluse via SBC', tone: 'ok' } : { label: 'En attente de validation', tone: 'warn' };
}

export default function PilotPassCard({
  member,
  currentYear,
  currentYearPayment,
  nextYearPayment,
  nextYearPricing,
  onRenewNextYear,
}: PilotPassCardProps) {
  const [modalOpen, setModalOpen] = useState(false);
  if (!member) return null;

  const payload = getMemberQrPayload(member.id);
  const seasonStatus = resolveMemberSeasonStatus(member, currentYearPayment, currentYear);
  const isPaidCurrent = seasonStatus.isPaidForCurrentYear;
  const theme = getMemberQrTheme(isPaidCurrent ? 'paid' : member.payment_status, {
    role: member.role,
    buvetteStatus: member.buvette_status,
    paymentYear: currentYearPayment?.status === 'paid' ? currentYearPayment.year : null,
    currentYear,
  });
  const fbaInfo = getFbaLabel(isPaidCurrent, currentYearPayment);

  return (
    <>
      <div className={`bg-surface border rounded-2xl p-5 md:p-6 relative overflow-hidden transition-all duration-300 shadow-[4px_4px_0px_#000] space-y-5 ${theme.containerBorder}`}>
        <div className={`absolute -top-12 -right-12 w-36 h-36 rounded-full blur-2xl pointer-events-none ${theme.isPaid ? 'bg-green-500/10' : 'bg-red-500/15'}`} />

        {/* En-tête unique */}
        <div className="flex flex-wrap items-center justify-between gap-2 relative z-10 border-b border-[#353535] pb-3 min-w-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-1.5 rounded-lg bg-primary/10 border border-primary/30 text-primary shrink-0">
              <Shield className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <span className="font-anybody font-black text-sm uppercase tracking-wider text-white block truncate">
                Pass Pilote Officiel
              </span>
              <span className="text-[10px] font-mono text-foreground/50">Seraing Buggy Club</span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="min-h-[36px] px-2.5 py-1 rounded-lg bg-surface hover:bg-surface-high border border-[#353535] text-xs font-mono text-foreground/70 hover:text-white flex items-center gap-1.5 transition-all cursor-pointer hover:border-primary shrink-0"
          >
            <Maximize2 className="w-3.5 h-3.5 text-primary" />
            <span className="text-[11px] font-bold">Agrandir</span>
          </button>
        </div>

        {/* Corps unifié : Gauche (QR + identité) | Droite (3 infos + prolongation N+1) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center relative z-10">
          <div className="lg:col-span-5 flex items-center gap-4 lg:border-r lg:border-[#353535] lg:pr-6">
            <div
              onClick={() => setModalOpen(true)}
              className={`p-2.5 rounded-xl border bg-black shrink-0 cursor-pointer transition-transform hover:scale-105 group relative ${theme.containerBorder} ${theme.glowClass}`}
              title="Cliquer pour afficher en grand écran"
            >
              <QRCodeSVG value={payload} size={92} level="M" fgColor={theme.fgColor} bgColor="transparent" />
              <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 rounded-xl transition-opacity flex items-center justify-center">
                <Maximize2 className="w-4 h-4 text-white" />
              </div>
            </div>

            <div className="space-y-1.5 min-w-0 flex-1">
              <h3 className="font-anybody font-black text-lg text-white uppercase tracking-tight truncate">
                {member.first_name} {member.last_name}
              </h3>
              <div className="text-xs font-mono flex flex-wrap items-center gap-1.5 text-foreground/70">
                <span className="text-foreground/45">Licence FBA :</span>
                <span className="font-bold text-primary truncate">
                  {member.fba_license_number || member.license_number || 'En attente'}
                </span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono text-xs">
              <div className="p-3 rounded-xl bg-background border border-[#353535] space-y-1">
                <span className="text-[10px] text-foreground/45 uppercase flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-primary shrink-0" />
                  Validité
                </span>
                <strong className="text-white block text-[11px]">
                  {isPaidCurrent
                    ? `Saison ${currentYear} • Valide jusqu'au 31/12/${currentYear}`
                    : currentYearPayment?.status === 'pending'
                    ? `Saison ${currentYear} • En attente de réception`
                    : `Saison ${currentYear} • Paiement non reçu`}
                </strong>
              </div>

              <div className="p-3 rounded-xl bg-background border border-[#353535] space-y-1">
                <span className="text-[10px] text-foreground/45 uppercase flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5 text-primary shrink-0" />
                  Assurance FBA
                </span>
                <strong className={`block text-[11px] ${fbaInfo.tone === 'ok' ? 'text-green-400' : fbaInfo.tone === 'err' ? 'text-secondary' : 'text-yellow-400'}`}>
                  {fbaInfo.label}
                </strong>
              </div>

              <div className="p-3 rounded-xl bg-background border border-[#353535] space-y-1">
                <span className="text-[10px] text-foreground/45 uppercase flex items-center gap-1.5">
                  <Trophy className="w-3.5 h-3.5 text-yellow-400 shrink-0" />
                  Championnat de Belgique
                </span>
                <strong className="text-white block text-[11px]">
                  {currentYearPayment?.includes_belgian_championship ? 'Inscrit' : 'Non inscrit'}
                </strong>
              </div>
            </div>

            <PilotPassRenewalBox
              nextYear={currentYear + 1}
              nextYearPayment={nextYearPayment}
              nextYearPricing={nextYearPricing}
              onRenewNextYear={onRenewNextYear}
            />
          </div>
        </div>

        {/* Pied de carte unique */}
        <div className="pt-2 border-t border-[#353535] relative z-10 flex flex-wrap items-center justify-between gap-2 min-w-0">
          <div className={`px-2.5 py-1 rounded-lg border flex items-center gap-1.5 text-[11px] font-mono font-bold min-w-0 max-w-full ${theme.badgeClass}`}>
            {theme.isPaid ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> : <AlertTriangle className="w-3.5 h-3.5 shrink-0" />}
            <span className="truncate">{theme.badgeText}</span>
          </div>
          <span className="text-[10px] font-mono text-foreground/40 shrink-0">ID: {member.id.substring(0, 8)}...</span>
        </div>
      </div>

      <QrCodeModal member={member} isOpen={modalOpen} onClose={() => setModalOpen(false)} />
    </>
  );
}
