import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Scale, ArrowLeft, FileText, ExternalLink } from 'lucide-react';
import { CLUB_CONFIG } from '@/config/club';
import { getPublishedDocuments } from '@/modules/documents/actions/document-read-actions';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Mentions Légales ASBL',
  description: 'Informations légales, statuts, BCE et règlements officiels du Seraing Buggy Club ASBL.',
};

export default async function MentionsLegalesPage() {
  const publishedDocs = await getPublishedDocuments();
  const hasRoi = publishedDocs.some((d) => d.slug === 'roi');
  const hasCharte = publishedDocs.some((d) => d.slug === 'charte_bienveillance');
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
            <Scale className="w-3.5 h-3.5" />
            Informations officielles ASBL
          </div>
          <h1 className="font-anybody font-black text-3xl sm:text-4xl uppercase tracking-tight text-white sport-skew">
            Mentions <span className="text-primary">Légales</span>
          </h1>
          <p className="text-xs font-mono text-foreground/70">
            {CLUB_CONFIG.name} • Fondée en {CLUB_CONFIG.foundationYear}
          </p>
        </header>

        <section className="p-4 sm:p-6 rounded-xl bg-surface border border-[#353535] space-y-2 font-mono text-xs text-foreground/85">
          <p><strong>Dénomination :</strong> {CLUB_CONFIG.name}</p>
          <p><strong>Forme juridique :</strong> {CLUB_CONFIG.legalForm} de droit belge</p>
          <p><strong>Année de fondation :</strong> {CLUB_CONFIG.foundationYear}</p>
          <p><strong>Numéro d&apos;entreprise BCE :</strong> {CLUB_CONFIG.bce}</p>
          <p><strong>Registre des personnes morales :</strong> {CLUB_CONFIG.rpm}</p>
          <p><strong>Siège social :</strong> {CLUB_CONFIG.address.full}</p>
          <p><strong>Téléphone officiel :</strong> {CLUB_CONFIG.contact.phone}</p>
          <p><strong>E-mail officiel :</strong> {CLUB_CONFIG.contact.email}</p>
        </section>

        <article className="space-y-6 font-sans text-sm text-foreground/85 leading-relaxed">
          <section className="space-y-2">
            <h2 className="font-anybody font-bold text-lg uppercase text-white border-b border-[#282828] pb-1.5">
              Affiliation et fédération
            </h2>
            <p>
              Le club est affilié à la <strong>{CLUB_CONFIG.affiliation.name}</strong>, organisme national régissant la pratique de l&apos;automodélisme radiocommandé en Belgique.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="font-anybody font-bold text-lg uppercase text-white border-b border-[#282828] pb-1.5">
              Règlements et chartes officiels
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {hasRoi ? (
                <Link
                  href="/documents/roi"
                  className="p-4 rounded-xl bg-surface border border-[#353535] hover:border-primary transition-colors flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5">
                    <FileText className="w-4 h-4 text-primary shrink-0" />
                    <span className="text-xs font-mono text-white font-bold">
                      Règlement d&apos;Ordre Intérieur (ROI)
                    </span>
                  </div>
                  <ExternalLink className="w-3.5 h-3.5 text-foreground/65 shrink-0" />
                </Link>
              ) : (
                <a
                  href="/reglement-ordre-interieur.pdf"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-4 rounded-xl bg-surface border border-[#353535] hover:border-primary transition-colors flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5">
                    <FileText className="w-4 h-4 text-primary shrink-0" />
                    <span className="text-xs font-mono text-white font-bold">
                      Règlement d&apos;Ordre Intérieur (PDF)
                    </span>
                  </div>
                  <ExternalLink className="w-3.5 h-3.5 text-foreground/65 shrink-0" />
                </a>
              )}

              {hasCharte ? (
                <Link
                  href="/documents/charte_bienveillance"
                  className="p-4 rounded-xl bg-surface border border-[#353535] hover:border-primary transition-colors flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5">
                    <FileText className="w-4 h-4 text-primary shrink-0" />
                    <span className="text-xs font-mono text-white font-bold">
                      Charte de Bienveillance
                    </span>
                  </div>
                  <ExternalLink className="w-3.5 h-3.5 text-foreground/65 shrink-0" />
                </Link>
              ) : (
                <a
                  href="/charte-bienveillance-comportement.pdf"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-4 rounded-xl bg-surface border border-[#353535] hover:border-primary transition-colors flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5">
                    <FileText className="w-4 h-4 text-primary shrink-0" />
                    <span className="text-xs font-mono text-white font-bold">
                      Charte de Bienveillance (PDF)
                    </span>
                  </div>
                  <ExternalLink className="w-3.5 h-3.5 text-foreground/65 shrink-0" />
                </a>
              )}
            </div>
          </section>

          <section className="space-y-2">
            <h2 className="font-anybody font-bold text-lg uppercase text-white border-b border-[#282828] pb-1.5">
              Propriété intellectuelle et hébergement
            </h2>
            <p>
              L&apos;ensemble des contenus, marques, logos et composants logiciels de la plateforme SBC sont la propriété exclusive de l&apos;ASBL {CLUB_CONFIG.shortName}. La plateforme est hébergée sur une infrastructure cloud sécurisée conforme au RGPD.
            </p>
          </section>
        </article>

        <footer className="pt-6 border-t border-[#2c2c2c] flex flex-wrap gap-4 text-xs font-mono">
          <Link href="/confidentialite" className="text-primary hover:underline">
            Voir la politique de confidentialité
          </Link>
          <Link href="/adhesion" className="text-foreground/70 hover:text-white hover:underline">
            Adhésion et tarifs
          </Link>
        </footer>
      </div>
    </div>
  );
}
