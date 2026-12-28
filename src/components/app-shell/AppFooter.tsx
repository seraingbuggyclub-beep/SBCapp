'use client';

import React from 'react';
import Link from 'next/link';
import {
  FileText,
  Lock,
  Building2,
  Phone,
  MapPin,
  Scale,
} from 'lucide-react';
import { CLUB_CONFIG } from '@/config/club';
import { useClubSettings } from '@/hooks/useClubSettings';

export default function AppFooter() {
  const { settings } = useClubSettings();
  const currentYear = new Date().getFullYear();
  const phoneHref = `tel:${settings.phone.replace(/[^+\d]/g, '')}`;

  return (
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
                <Link
                  href="/documents/roi"
                  className="hover:text-primary hover:underline transition-colors flex items-center gap-1.5"
                >
                  <FileText className="w-3 h-3 text-primary" />
                  <span>Règlement d&apos;Ordre Intérieur (ROI) et CGU</span>
                </Link>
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
  );
}
