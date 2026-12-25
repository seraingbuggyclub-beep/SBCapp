import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { UserPlus, ArrowRight, ShieldCheck } from 'lucide-react';
import { getActivePublicMembershipPricing } from '@/modules/payments/actions';
import PublicPricingGrid from '@/modules/payments/components/PublicPricingGrid';
import FbaRuleExplainer from '@/modules/payments/components/FbaRuleExplainer';

export const metadata: Metadata = {
  title: 'Adhésion et Tarifs Officiels',
  description: 'Découvrez les formules d’adhésion, les tarifs officiels et la couverture FBA du Seraing Buggy Club ASBL.',
};

export const revalidate = 0;

export default async function AdhesionPage() {
  const { data: pricing, isPreregistration } = await getActivePublicMembershipPricing();
  const supplementAmount = Math.max(0, pricing.price_with_fba - pricing.price_without_fba);

  return (
    <div className="w-full min-h-screen bg-background py-12 px-4 sm:px-6">
      <div className="max-w-5xl mx-auto space-y-10">
        {/* En-tête */}
        <header className="text-center space-y-4">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded bg-primary/15 border border-primary/30 text-primary font-mono text-xs uppercase font-bold">
            <ShieldCheck className="w-4 h-4" />
            Saison {pricing.year} {isPreregistration ? '— Préinscriptions ouvertes ' : ''}• Seraing Buggy Club ASBL
          </span>
          <h1 className="font-anybody font-black text-3xl sm:text-5xl uppercase tracking-tight sport-skew text-white">
            Adhésion &amp; <span className="text-primary">Tarifs Officiels</span>
          </h1>
          <p className="text-xs sm:text-sm font-mono text-foreground/70 max-w-2xl mx-auto leading-relaxed">
            Rejoignez le Seraing Buggy Club pour profiter de nos pistes tout-terrain 1/8ème &amp; 1/10ème, participer aux courses du club et bénéficier de la couverture FBA.
          </p>
        </header>

        {/* Grille Tarifaire dynamique */}
        <PublicPricingGrid pricing={pricing} />

        {/* Explication FBA */}
        <FbaRuleExplainer supplementAmount={supplementAmount} />

        {/* CTA Final */}
        <div className="p-6 sm:p-8 rounded-2xl bg-surface border border-primary/40 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="space-y-1 text-center md:text-left">
            <h2 className="font-anybody font-black text-xl sm:text-2xl uppercase text-white sport-skew">
              Prêt à prendre la piste ?
            </h2>
            <p className="text-xs font-mono text-foreground/65">
              Créez votre profil pilote en 2 minutes, sélectionnez votre formule et réglez par virement SEPA ou QR Code bancaire.
            </p>
          </div>
          <Link
            href="/dashboard?mode=signup&type=member"
            className="px-6 py-3.5 bg-primary text-black font-anybody font-black uppercase text-xs sm:text-sm tracking-wider border border-black hover:bg-secondary hover:text-white transition-all sport-skew flex items-center gap-2 shadow-[4px_4px_0px_#000] shrink-0"
          >
            <span className="transform skew-x-8 flex items-center gap-2">
              <UserPlus className="w-4 h-4" />
              Rejoindre le club / S&apos;inscrire
              <ArrowRight className="w-4 h-4" />
            </span>
          </Link>
        </div>
      </div>
    </div>
  );
}
