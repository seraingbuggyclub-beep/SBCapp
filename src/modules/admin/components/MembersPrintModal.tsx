'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { X, Printer, Users } from 'lucide-react';
import ModalPortal from '@/components/ui/ModalPortal';
import { CLUB_CONFIG } from '@/config/club';
import { MemberProfile } from '@/types/models';
import { isSimulatorTestAccount } from '@/modules/members/utils/test-accounts';
import { getActivePublicMembershipPricing } from '@/modules/payments/actions';
import { getBlacklistEntries } from '../blacklist-actions';

interface MembersPrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  members: MemberProfile[];
}

const INTERNAL_PLACEHOLDERS = new Set([
  'FBA-VISITOR', 'FBA-MEMBER', 'FBA-DAILY', 'FBA-ADMIN-SEC', 'FBA-REFERENT',
  'SBC-VISITOR', 'SBC-MEMBER', 'SBC-DAILY', 'SBC-REFERENT',
]);

function normalizeText(value?: string | null): string {
  return (value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

function formatFbaLicense(member: MemberProfile): string {
  const raw = (member.fba_license_number || member.license_number || '').trim();
  if (!raw || INTERNAL_PLACEHOLDERS.has(raw.toUpperCase())) return "En cours d'acquisition";
  return raw;
}

export default function MembersPrintModal({ isOpen, onClose, members }: MembersPrintModalProps) {
  const [seasonYear, setSeasonYear] = useState<number>(new Date().getFullYear());
  const [blockedEmails, setBlockedEmails] = useState<Set<string>>(new Set());
  const [blockedNames, setBlockedNames] = useState<Set<string>>(new Set());
  const [loadingMeta, setLoadingMeta] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setLoadingMeta(true);

    Promise.all([getActivePublicMembershipPricing(), getBlacklistEntries()])
      .then(([pricingRes, blacklistRes]) => {
        if (!active) return;
        if (pricingRes.data?.year) {
          setSeasonYear(pricingRes.data.year);
        }
        const emails = new Set<string>();
        const names = new Set<string>();
        for (const entry of blacklistRes.data || []) {
          if (entry.email) emails.add(normalizeText(entry.email));
          if (entry.first_name && entry.last_name) {
            names.add(`${normalizeText(entry.last_name)}|${normalizeText(entry.first_name)}`);
          }
        }
        setBlockedEmails(emails);
        setBlockedNames(names);
      })
      .finally(() => {
        if (active) setLoadingMeta(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen]);

  const printableMembers = useMemo(() => {
    return members
      .filter((m) => {
        if (m.payment_status !== 'paid') return false;
        if (m.role === 'visitor' || m.role === 'daily_member') return false;
        if (isSimulatorTestAccount(m.email)) return false;
        if (m.email && blockedEmails.has(normalizeText(m.email))) return false;
        if (m.first_name && m.last_name) {
          const key = `${normalizeText(m.last_name)}|${normalizeText(m.first_name)}`;
          if (blockedNames.has(key)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const lastCmp = (a.last_name || '').localeCompare(b.last_name || '', 'fr', { sensitivity: 'base' });
        return lastCmp !== 0 ? lastCmp : (a.first_name || '').localeCompare(b.first_name || '', 'fr', { sensitivity: 'base' });
      });
  }, [members, blockedEmails, blockedNames]);

  if (!isOpen) return null;

  const today = new Date().toLocaleDateString('fr-BE', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

  return (
    <ModalPortal onClose={onClose}>
      <style jsx global>{`
        @media print {
          @page { size: A4 portrait; margin: 14mm; }
        }
      `}</style>
      <div className="relative z-10 w-full max-w-4xl bg-white text-black border border-zinc-300 rounded-2xl shadow-[0_0_50px_rgba(0,0,0,0.9)] overflow-hidden flex flex-col max-h-[92vh] print:max-h-none print:border-none print:shadow-none print:rounded-none">
        {/* Barre d'action (non imprimee) */}
        <div className="p-4 border-b border-zinc-200 flex items-center justify-between bg-zinc-50 print:hidden">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-zinc-700" />
            <h2 className="font-bold text-sm uppercase tracking-wide">
              Export PDF Liste des Membres (Affichage Club)
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              disabled={loadingMeta}
              className="px-4 py-1.5 rounded-lg bg-zinc-900 text-white text-xs font-bold flex items-center gap-1.5 hover:bg-zinc-800 transition-colors cursor-pointer disabled:opacity-50"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Imprimer / Exporter PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-zinc-200 text-zinc-500 hover:text-black transition-colors cursor-pointer"
              aria-label="Fermer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Corps A4 imprimable */}
        <div className="p-8 overflow-y-auto space-y-6 font-sans text-xs flex-1 print:p-0 print:overflow-visible">
          <div className="border-b-2 border-black pb-4 flex justify-between items-start gap-4">
            <div>
              <h1 className="text-2xl font-black uppercase tracking-tight text-black">
                {CLUB_CONFIG.name}
              </h1>
              <p className="text-zinc-700 text-xs mt-0.5">
                Liste officielle des membres en ordre de cotisation (Affichage club)
              </p>
              <p className="text-zinc-600 text-[11px] font-mono mt-0.5">
                Saison {seasonYear} | BCE : {CLUB_CONFIG.bce}
              </p>
            </div>

            <div className="text-right shrink-0">
              <span className="inline-block px-3 py-1 bg-zinc-100 border border-zinc-300 font-bold text-xs rounded">
                Edité le {today}
              </span>
              <p className="text-[11px] text-zinc-600 mt-1 font-bold">
                Total : {printableMembers.length} membre(s)
              </p>
            </div>
          </div>

          <table className="w-full text-left border-collapse text-xs">
            <thead className="print:table-header-group">
              <tr className="border-b-2 border-black bg-zinc-100 text-[11px] uppercase tracking-wider">
                <th className="py-2.5 px-3 font-bold">Nom</th>
                <th className="py-2.5 px-3 font-bold">Prénom</th>
                <th className="py-2.5 px-3 font-bold">N° FBA</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200">
              {printableMembers.map((member) => {
                const fbaLabel = formatFbaLicense(member);
                const isPendingLicense = fbaLabel === "En cours d'acquisition";
                return (
                  <tr key={member.id} className="break-inside-avoid">
                    <td className="py-2 px-3 font-bold text-black uppercase">
                      {member.last_name || ''}
                    </td>
                    <td className="py-2 px-3 text-black">
                      {member.first_name || ''}
                    </td>
                    <td
                      className={`py-2 px-3 font-mono ${
                        isPendingLicense ? 'italic text-zinc-600' : 'font-bold text-black'
                      }`}
                    >
                      {fbaLabel}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </ModalPortal>
  );
}
