import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Lock, ArrowLeft, ShieldCheck, Cookie } from 'lucide-react';
import { CLUB_CONFIG } from '@/config/club';

export const metadata: Metadata = {
  title: 'Politique de Confidentialité et RGPD',
  description: 'Traitement des données personnelles, durées de conservation, cookies techniques et droits RGPD au Seraing Buggy Club ASBL.',
};

export default function ConfidentialitePage() {
  return (
    <div className="w-full min-h-screen bg-background py-12 px-4 sm:px-6">
      <div className="max-w-3xl mx-auto space-y-8">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-xs font-mono text-foreground/70 hover:text-primary transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Retour à l&apos;accueil
        </Link>

        <header className="space-y-3 border-b border-[#2c2c2c] pb-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded bg-primary/15 border border-primary/30 text-primary font-mono text-xs uppercase font-bold">
            <Lock className="w-3.5 h-3.5" />
            RGPD et Protection des données
          </div>
          <h1 className="font-anybody font-black text-3xl sm:text-4xl uppercase tracking-tight text-white sport-skew">
            Politique de <span className="text-primary">Confidentialité</span>
          </h1>
          <p className="text-xs font-mono text-foreground/70">
            {CLUB_CONFIG.name} • Fondée en {CLUB_CONFIG.foundationYear} • BCE {CLUB_CONFIG.bce} ({CLUB_CONFIG.rpm})
          </p>
        </header>

        <section className="p-4 sm:p-5 rounded-xl bg-surface border border-[#353535] space-y-1.5 font-mono text-xs text-foreground/85">
          <p><strong>Responsable de traitement :</strong> {CLUB_CONFIG.name}</p>
          <p><strong>Siège social :</strong> {CLUB_CONFIG.address.full}</p>
          <p><strong>Numéro BCE :</strong> {CLUB_CONFIG.bce} ({CLUB_CONFIG.rpm})</p>
          <p><strong>Contact RGPD :</strong> {CLUB_CONFIG.contact.email} / {CLUB_CONFIG.contact.phone}</p>
        </section>

        <article className="space-y-6 font-sans text-sm text-foreground/85 leading-relaxed">
          <section className="space-y-2">
            <h2 className="font-anybody font-bold text-lg uppercase text-white border-b border-[#282828] pb-1.5">
              1. Finalités du traitement
            </h2>
            <p>
              Les données à caractère personnel collectées (nom, prénom, coordonnées, date de naissance, numéro de licence FBA, historique des présences) sont traitées pour la gestion des affiliations, l&apos;établissement du registre légal de présence exigé par l&apos;assureur FBA, ainsi que l&apos;organisation des courses et assemblées générales.
            </p>
            <p>
              <strong>Communications e-mail :</strong> les e-mails de gestion obligatoires (cotisation, assemblée générale, inscriptions, sécurité piste) sont envoyés sur base contractuelle ou légale. Les e-mails d&apos;information du club sont envoyés uniquement sur consentement explicite (opt-in révocable à tout moment depuis l&apos;Espace Pilote ou via le lien de désinscription).
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-anybody font-bold text-lg uppercase text-white border-b border-[#282828] pb-1.5">
              2. Durées de conservation et sécurité
            </h2>
            <p>
              Les données administratives, d&apos;adhésion et de comptabilité ASBL sont conservées pendant la durée de l&apos;adhésion augmentée du délai légal belge de <strong>7 ans</strong> (Code des sociétés et des associations). Les journaux de présence piste (FBA) et les transactions buvette sont conservés <strong>3 ans</strong>.
            </p>
            <p className="flex items-start gap-2 text-foreground/80">
              <ShieldCheck className="w-4 h-4 text-primary shrink-0 mt-1" />
              <span>
                La base de données est hébergée sur des infrastructures sécurisées chiffrées (Supabase / PostgreSQL) avec contrôle d&apos;accès strict par ligne (RLS).
              </span>
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-anybody font-bold text-lg uppercase text-white border-b border-[#282828] pb-1.5 flex items-center gap-2">
              <Cookie className="w-4 h-4 text-primary" />
              3. Cookies et traceurs
            </h2>
            <p>
              Cette plateforme utilise <strong>exclusivement des cookies techniques strictement nécessaires</strong> au fonctionnement de la session authentifiée (Supabase Auth). Aucun cookie publicitaire, aucun traceur marketing et aucun outil de tracking tiers n&apos;est déposé. Conformément aux règles européennes et belges en vigueur, ces cookies techniques ne requièrent pas de bandeau de consentement.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-anybody font-bold text-lg uppercase text-white border-b border-[#282828] pb-1.5">
              4. Vos droits (RGPD / APD Belgique)
            </h2>
            <p>
              Vous disposez d&apos;un droit d&apos;accès, de rectification, de portabilité et d&apos;effacement de vos données, ainsi que du droit d&apos;introduire une réclamation auprès de l&apos;Autorité de Protection des Données (APD Belgique). Pour exercer vos droits : <strong>{CLUB_CONFIG.contact.email}</strong>.
            </p>
          </section>
        </article>

        <footer className="pt-6 border-t border-[#2c2c2c] flex flex-wrap gap-4 text-xs font-mono">
          <Link href="/mentions-legales" className="text-primary hover:underline">
            Voir les mentions légales ASBL
          </Link>
          <Link href="/dashboard" className="text-foreground/70 hover:text-white hover:underline">
            Accéder à l&apos;Espace Pilote
          </Link>
        </footer>
      </div>
    </div>
  );
}
