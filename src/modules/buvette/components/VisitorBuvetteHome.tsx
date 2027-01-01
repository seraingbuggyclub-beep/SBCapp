'use client';

import React from 'react';
import Link from 'next/link';
import { Coffee, Wallet, CreditCard, Trophy, ArrowUpCircle, ShieldAlert, CheckCircle2, Clock } from 'lucide-react';
import { MemberProfile, MembershipPaymentItem } from '@/types/models';
import MemberQrCodeCard from '@/modules/members/components/MemberQrCodeCard';
import MemberPrivacyCenter from '@/modules/gdpr/components/MemberPrivacyCenter';
import BecomeMemberBanner from '@/modules/payments/components/BecomeMemberBanner';
import PendingMembershipBanner from '@/modules/payments/components/PendingMembershipBanner';
import { formatCurrency } from '@/lib/utils/formatters';
import { computeNetBarBalance, formatNetBarBalance } from '../utils/balance';

interface VisitorBuvetteHomeProps {
  member: MemberProfile;
  isDailyMember: boolean;
  currentYear?: number;
  currentYearPayment?: MembershipPaymentItem | null;
  onOpenPayment?: () => void;
  onOpenRecharge: () => void;
  onOpenUpgrade: () => void;
  onProfileUpdated: () => void | Promise<void>;
}

export default function VisitorBuvetteHome({
  member,
  isDailyMember,
  currentYear = new Date().getFullYear(),
  currentYearPayment = null,
  onOpenPayment,
  onOpenRecharge,
  onOpenUpgrade,
  onProfileUpdated,
}: VisitorBuvetteHomeProps) {
  const isBuvetteActive = member.buvette_status === 'active';
  const isPaidCurrent = currentYearPayment?.status === 'paid' && currentYearPayment.year === currentYear;
  const isPendingCurrent = currentYearPayment?.status === 'pending' && currentYearPayment.year === currentYear;
  const balance = computeNetBarBalance(member.wallet_balance, member.tab_balance);

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#353535] pb-5">
        <div>
          {isDailyMember && (
            <span className="text-[10px] font-mono uppercase tracking-wider text-primary font-bold">
              Compte Pilote One Day
            </span>
          )}
          <h1 className="font-anybody font-black text-2xl sm:text-3xl uppercase tracking-tight sport-skew text-white">
            {member.first_name} <span className="text-primary">{member.last_name}</span>
          </h1>
          <p className="text-xs font-mono text-foreground/50 mt-0.5">{member.email}</p>
        </div>

        <div
          className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-mono font-bold ${
            isBuvetteActive
              ? 'bg-success/15 border-success/30 text-success'
              : 'bg-yellow-500/15 border-yellow-500/30 text-yellow-300'
          }`}
        >
          {isBuvetteActive ? <CheckCircle2 className="w-4 h-4" /> : <Clock className="w-4 h-4" />}
          <span>{isBuvetteActive ? 'Compte Buvette actif' : 'En attente de validation bureau'}</span>
        </div>
      </div>

      {!isBuvetteActive && (
        <div className="p-4 rounded-xl bg-yellow-500/10 border border-yellow-500/30 text-yellow-200 text-xs font-mono flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-yellow-400 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            Votre compte est en attente de validation par un responsable du club. Une fois validé, vos transactions à la buvette se feront simplement avec votre QR code.
          </p>
        </div>
      )}

      {isPendingCurrent ? (
        <PendingMembershipBanner
          year={currentYear}
          onOpenPayment={onOpenPayment}
          onCancelled={onProfileUpdated}
        />
      ) : !isPaidCurrent ? (
        <BecomeMemberBanner
          year={currentYear}
          isAuthenticated={true}
          onOpenPayment={onOpenPayment || onOpenUpgrade}
        />
      ) : null}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <MemberQrCodeCard member={member} />

        <div className="premium-card p-5 rounded-2xl border border-[#353535] flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Wallet className="w-5 h-5 text-primary" />
              <h2 className="font-anybody font-black text-base uppercase sport-skew text-white">
                Portefeuille Buvette
              </h2>
            </div>
            <div className="flex items-center gap-2">
              <span
                className={`px-2 py-0.5 rounded text-[9px] font-mono font-bold uppercase tracking-wider border ${
                  balance < 0
                    ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                    : balance > 0
                    ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
                    : 'bg-surface border-[#353535] text-foreground/60'
                }`}
              >
                {balance < 0 ? 'À RÉGLER' : balance > 0 ? 'En positif' : 'À zéro'}
              </span>
              <span
                className={`text-lg font-anybody font-black ${
                  balance < 0
                    ? 'text-rose-300'
                    : balance > 0
                    ? 'text-emerald-400'
                    : 'text-white'
                }`}
              >
                {formatNetBarBalance(balance)}
              </span>
            </div>
          </div>

          <p className="text-xs font-mono text-foreground/60 leading-relaxed">
            Vos consommations à la buvette se règlent simplement avec votre QR code. Aucun découvert automatique autorisé.
          </p>

          <div className="flex flex-wrap gap-2.5 pt-2">
            <Link
              href="/buvette/self-service"
              className="flex-1 min-w-[140px] premium-btn text-xs py-2.5 flex items-center justify-center gap-2"
            >
              <span className="transform skew-x-8 flex items-center gap-2">
                <Coffee className="w-4 h-4" />
                <span>Buvette</span>
              </span>
            </Link>

            <button
              type="button"
              onClick={onOpenRecharge}
              className={`px-4 py-2.5 rounded-lg border text-xs font-mono font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                balance < 0
                  ? 'bg-rose-500/20 hover:bg-rose-500/30 border-rose-500/40 text-rose-200'
                  : 'bg-surface hover:bg-surface-high border-[#353535] hover:border-primary text-white'
              }`}
            >
              <CreditCard className={`w-4 h-4 ${balance < 0 ? 'text-rose-300' : 'text-primary'}`} />
              <span>{balance < 0 ? 'Régler mon ardoise' : 'Recharger'}</span>
            </button>
          </div>
        </div>
      </div>

      {isDailyMember && (
        <div className="premium-card p-5 rounded-2xl border border-primary/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-anybody font-black text-base uppercase text-white sport-skew flex items-center gap-2">
              <Trophy className="w-4 h-4 text-primary" />
              <span>Courses &amp; Événements SBC</span>
            </h2>
            <p className="text-xs font-mono text-foreground/60">
              Inscrivez-vous à une course ponctuelle et suivez la validation de votre engagement.
            </p>
          </div>
          <Link href="/events" className="premium-btn text-xs px-5 py-2.5 shrink-0 flex items-center gap-2">
            <span className="transform skew-x-8 flex items-center gap-2">
              <Trophy className="w-4 h-4" />
              <span>Accéder aux Courses</span>
            </span>
          </Link>
        </div>
      )}

      <div className="p-5 rounded-2xl bg-surface-dim border border-[#353535] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-anybody font-black text-base uppercase text-white sport-skew flex items-center gap-2">
            <ArrowUpCircle className="w-4 h-4 text-primary" />
            <span>Passer Membre Annuel</span>
          </h2>
          <p className="text-xs font-mono text-foreground/60">
            Accédez à la piste toute l&apos;année, au code cadenas et aux avantages membres en réglant votre cotisation annuelle.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenUpgrade}
          className="px-4 py-2.5 rounded-lg bg-primary text-black font-anybody font-black uppercase text-xs tracking-wider border border-black hover:bg-secondary hover:text-white transition-all sport-skew cursor-pointer shrink-0"
        >
          <span className="transform skew-x-8">Devenir Membre Annuel</span>
        </button>
      </div>

      <MemberPrivacyCenter member={member} onUpdate={onProfileUpdated} />
    </div>
  );
}
