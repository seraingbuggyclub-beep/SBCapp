import React from 'react';
import Link from 'next/link';
import { UserPlus, Tag, ShieldCheck, KeyRound, Flame } from 'lucide-react';

interface MembershipPromoBannerProps {
  year: number;
  priceWithFba: number;
  priceWithoutFba: number;
  isPreregistration?: boolean;
}

export default function MembershipPromoBanner({
  year,
  priceWithFba,
  priceWithoutFba,
  isPreregistration = false,
}: MembershipPromoBannerProps) {
  return (
    <section className="premium-card p-6 sm:p-8 rounded-2xl border border-primary/40 relative overflow-hidden">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-3 max-w-2xl">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-primary/15 border border-primary/30 text-primary font-mono text-[11px] uppercase font-bold">
            <Flame className="w-3.5 h-3.5" />
            {isPreregistration ? `Saison ${year} — Préinscriptions ouvertes` : `Saison ${year} ouverte`}
          </div>
          <h2 className="font-anybody font-black text-2xl sm:text-3xl uppercase tracking-tight sport-skew text-white">
            Devenir membre du <span className="text-primary">Seraing Buggy Club</span>
          </h2>
          <p className="text-xs sm:text-sm font-sans text-foreground/75 leading-relaxed">
            Accès permanent aux pistes tout-terrain, code portail déverrouillé, ambiance club &amp; buvette conviviale. Cotisation annuelle à partir de{' '}
            <strong className="text-white">{priceWithoutFba.toFixed(0)} €</strong> (ou{' '}
            <strong className="text-primary">{priceWithFba.toFixed(0)} €</strong> assurance FBA incluse).
          </p>
          <div className="flex flex-wrap gap-4 pt-1 text-[11px] font-mono text-foreground/65">
            <span className="inline-flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-primary" />
              Accès piste 7j/7
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-primary" />
              Assurance FBA officielle
            </span>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row lg:flex-col gap-3 shrink-0">
          <Link
            href="/dashboard?mode=signup&type=member"
            className="px-5 py-3 bg-primary text-black font-anybody font-black uppercase text-xs tracking-wider border border-black hover:bg-secondary hover:text-white transition-all sport-skew flex items-center justify-center gap-2 shadow-[4px_4px_0px_#000]"
          >
            <span className="transform skew-x-8 flex items-center gap-2">
              <UserPlus className="w-4 h-4" />
              S&apos;inscrire maintenant
            </span>
          </Link>
          <Link
            href="/adhesion"
            className="px-5 py-3 bg-surface border-2 border-[#353535] hover:border-primary text-white font-anybody font-bold uppercase text-xs tracking-wider transition-all sport-skew flex items-center justify-center gap-2"
          >
            <span className="transform skew-x-8 flex items-center gap-2">
              <Tag className="w-4 h-4 text-primary" />
              Voir les tarifs &amp; avantages
            </span>
          </Link>
        </div>
      </div>
    </section>
  );
}
