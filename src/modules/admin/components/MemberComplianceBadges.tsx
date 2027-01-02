'use client';

import React from 'react';
import { MemberProfile } from '@/types/models';
import { MemberComplianceEntry } from '../compliance-actions';

interface MemberComplianceBadgesProps {
  member: MemberProfile;
  compliance?: MemberComplianceEntry;
  hasPublishedRoi: boolean;
  hasPublishedCharte: boolean;
}

export default function MemberComplianceBadges({
  member,
  compliance,
  hasPublishedRoi,
  hasPublishedCharte,
}: MemberComplianceBadgesProps) {
  const roiOk = hasPublishedRoi
    ? Boolean(compliance?.roiAccepted)
    : Boolean(member.roi_accepted);
  const charteOk = hasPublishedCharte ? Boolean(compliance?.charteAccepted) : false;
  const rgpdOk = Boolean(member.roi_accepted && member.insurance_ack);
  const allDocsAccepted = roiOk && (!hasPublishedCharte || charteOk);
  const unvalidatedViews = Number(member.doc_modal_views_without_accept || 0);

  const badgeClass = (ok: boolean) =>
    ok
      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
      : 'bg-amber-500/10 text-amber-300 border-amber-500/30';

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className={`inline-flex px-2 py-0.5 rounded text-[10px] font-bold uppercase border whitespace-nowrap ${badgeClass(roiOk)}`}>
        ROI : {roiOk ? 'OK' : 'Manquant'}
      </span>
      <span className={`inline-flex px-2 py-0.5 rounded text-[10px] font-bold uppercase border whitespace-nowrap ${badgeClass(rgpdOk)}`}>
        RGPD : {rgpdOk ? 'OK' : 'Manquant'}
      </span>
      {hasPublishedCharte && (
        <span className={`inline-flex px-2 py-0.5 rounded text-[10px] font-bold uppercase border whitespace-nowrap ${badgeClass(charteOk)}`}>
          Charte : {charteOk ? 'OK' : 'Manquant'}
        </span>
      )}
      {!allDocsAccepted && unvalidatedViews > 0 && (
        <span
          className="inline-flex px-2 py-0.5 rounded text-[10px] font-mono font-bold border whitespace-nowrap bg-surface text-foreground/70 border-[#454545]"
          title={
            member.doc_modal_last_seen_at
              ? `Dernier affichage : ${new Date(member.doc_modal_last_seen_at).toLocaleString('fr-BE')}`
              : 'Nombre de sessions où la modale a été affichée sans validation'
          }
        >
          Vu {unvalidatedViews}× sans valider
        </span>
      )}
    </div>
  );
}
