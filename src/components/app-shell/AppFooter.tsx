'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  FileText,
  Lock,
  Building2,
  Phone,
  MapPin,
  X,
  Scale,
} from 'lucide-react';
import { CLUB_CONFIG } from '@/config/club';
import { useClubSettings } from '@/hooks/useClubSettings';
import ModalPortal from '@/components/ui/ModalPortal';
import { createClient } from '@/lib/supabase/client';

export default function AppFooter() {
  const { settings } = useClubSettings();
  const [showRoiModal, setShowRoiModal] = useState(false);
  const [roiPublished, setRoiPublished] = useState(false);
  const currentYear = new Date().getFullYear();
  const phoneHref = `tel:${settings.phone.replace(/[^+\d]/g, '')}`;

  useEffect(() => {
    let active = true;
    const supabase = createClient();
    supabase
      .from('public_official_documents')
      .select('slug')
      .eq('slug', 'roi')
      .maybeSingle()
      .then(({ data }) => {
        if (active && data) setRoiPublished(true);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <>
      <footer className="border-t border-[#2a2a2a] bg-[#0c0c0c] text-foreground/70 font-mono text-xs py-8 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 border-b border-[#222] pb-6">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-primary animate-pulse" />
                <span className="font-anybody font-black text-sm uppercase text-white tracking-wider sport-skew">
                  {settings.club_name}
                </span>
              </div>
              <p className="text-[11px] text-foreground/65 leading-relaxed font-sans">
                {settings.club_subtitle}
                <br />
                {settings.affiliation_text}
              </p>
            </div>

            <div className="space-y-1.5 text-[11px] text-foreground/70">
              <div className="flex items-start gap-2">
                <Building2 className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
                <span>
                  <strong>N° BCE / TVA :</strong> {settings.bce_number} ({settings.rpm_text})
                </span>
              </div>
              <div className="flex items-start gap-2">
                <MapPin className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
                <span>
                  <strong>Siège social :</strong> {settings.address_full}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Phone className="w-3.5 h-3.5 text-primary shrink-0" />
                <a
                  href={phoneHref}
                  className="hover:text-primary hover:underline transition-colors"
                >
                  {settings.phone}
                </a>
              </div>
            </div>

            <div className="space-y-2">
              <span className="text-[10px] text-foreground/65 uppercase font-bold tracking-wider block">
                Transparence et Cadre Légal
              </span>
              <ul className="space-y-1.5 text-[11px]">
                <li>
                  <button
                    onClick={() => setShowRoiModal(true)}
                    className="hover:text-primary hover:underline transition-colors text-left flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileText className="w-3 h-3 text-primary" />
                    <span>Règlement d&apos;Ordre Intérieur (ROI) et CGU</span>
                  </button>
                </li>
                <li>
                  <Link
                    href="/confidentialite"
                    className="hover:text-primary hover:underline transition-colors flex items-center gap-1.5"
                  >
                    <Lock className="w-3 h-3 text-primary" />
                    <span>Politique de Confidentialité et RGPD</span>
                  </Link>
                </li>
                <li>
                  <Link
                    href="/mentions-legales"
                    className="hover:text-primary hover:underline transition-colors flex items-center gap-1.5"
                  >
                    <Scale className="w-3 h-3 text-primary" />
                    <span>Mentions Légales et Statuts ASBL</span>
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-[10px] text-foreground/65 pt-1">
            <div>
              © {currentYear} <strong>{settings.club_name}</strong> • BCE {settings.bce_number} • Tous droits réservés.
            </div>
            <div className="flex items-center gap-2">
              <span>Plateforme Officielle Membres et Terrains</span>
              <span className="text-primary font-bold">{CLUB_CONFIG.appVersion}</span>
            </div>
          </div>
        </div>
      </footer>

      <ModalPortal isOpen={showRoiModal} onClose={() => setShowRoiModal(false)} overlayClassName="bg-black/85 backdrop-blur-md font-mono">
        <div className="relative w-full max-w-2xl bg-[#121212] border border-[#353535] rounded-2xl p-6 md:p-8 text-foreground/85 space-y-5 shadow-2xl max-h-[88vh] overflow-y-auto">
          <div className="flex items-center justify-between border-b border-[#2c2c2c] pb-3.5">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-primary/20 border border-primary/30 flex items-center justify-center text-primary">
                <FileText className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-anybody font-black text-lg uppercase tracking-tight text-white sport-skew">
                  Règlement d&apos;Ordre Intérieur (ROI) et CGU
                </h3>
                <p className="text-[10px] text-primary">{settings.club_name} • BCE {settings.bce_number}</p>
              </div>
            </div>
            <button
              onClick={() => setShowRoiModal(false)}
              className="p-1.5 rounded hover:bg-surface text-foreground/65 hover:text-white cursor-pointer transition-colors"
              aria-label="Fermer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-4 font-sans text-xs text-foreground/90 leading-relaxed">
            <div className="p-3 rounded-lg bg-[#181818] border border-[#2c2c2c] space-y-1 font-mono text-[11px]">
              <p><strong>Association :</strong> {settings.club_name}</p>
              <p><strong>Siège social :</strong> {settings.address_full}</p>
              <p><strong>Affiliation fédérale :</strong> {settings.affiliation_text}</p>
            </div>
            <div className="space-y-3">
              <h4 className="font-bold text-white uppercase font-mono text-[11px] border-b border-[#282828] pb-1">
                Article 1 : Accès aux Pistes et Infrastructures
              </h4>
              <p>
                L&apos;accès aux tracés (Astro 1/10, Crawler / Scale, Multi 1/8, Vintage) et aux infrastructures du club est strictement subordonné à l&apos;adhésion annuelle en règle ou à l&apos;acquittement d&apos;un pass journalier (One Day).
              </p>
              <h4 className="font-bold text-white uppercase font-mono text-[11px] border-b border-[#282828] pb-1">
                Article 2 : Enregistrement Obligatoire et Assurance FBA
              </h4>
              <p>
                Pour bénéficier de la couverture d&apos;assurance responsabilité civile et corporelle de la {CLUB_CONFIG.affiliation.name}, chaque pilote a l&apos;obligation légale de s&apos;enregistrer via le module de check-in à chaque session de roulage.
              </p>
              <h4 className="font-bold text-white uppercase font-mono text-[11px] border-b border-[#282828] pb-1">
                Article 3 : Sécurité, Bruit et Motorisations
              </h4>
              <p>
                Sont admis exclusivement les modèles réduits radiocommandés conformes aux normes techniques et sonores fédérales FBA. Le port du gilet haute visibilité est obligatoire lors du ramassage sur piste.
              </p>
              <h4 className="font-bold text-white uppercase font-mono text-[11px] border-b border-[#282828] pb-1">
                Article 4 : Cadenas d&apos;Accès et Clés
              </h4>
              <p>
                Les détenteurs de clés ou de codes d&apos;accès s&apos;engagent personnellement à ne pas les divulguer et à reverrouiller systématiquement le cadenas d&apos;entrée ainsi que les tableaux électriques lors de la fermeture des installations.
              </p>
            </div>
          </div>

          <div className="pt-3 border-t border-[#2c2c2c] flex items-center justify-between gap-3">
            {roiPublished ? (
              <Link
                href="/documents/roi"
                onClick={() => setShowRoiModal(false)}
                className="text-xs text-primary hover:underline"
              >
                Consulter le ROI officiel
              </Link>
            ) : (
              <a
                href="/reglement-ordre-interieur.pdf"
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-primary hover:underline"
              >
                Télécharger le PDF complet
              </a>
            )}
            <button
              onClick={() => setShowRoiModal(false)}
              className="px-4 py-1.5 rounded bg-primary text-black font-anybody font-black uppercase text-xs sport-skew cursor-pointer"
            >
              <span className="transform skew-x-8">Fermer</span>
            </button>
          </div>
        </div>
      </ModalPortal>
    </>
  );
}
