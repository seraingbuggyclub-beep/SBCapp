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
    </div>
  );
}
