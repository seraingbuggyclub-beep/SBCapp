'use client';

import React from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  HelpCircle,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { MemberProfile } from '@/types/models';
import {
  FBA_STATUS_LABELS,
  FbaMemberVerificationStatus,
} from '@/modules/members/fba/fba-schemas';
import { isPlaceholderLicense, isVisitorRole } from '@/modules/members/fba/fba-matcher';

interface MemberFbaCellProps {
  member: MemberProfile;
  canEditMembers: boolean;
  isSyncing: boolean;
  onSync: (memberId: string) => void;
  formatLicenseBadge: (license?: string | null) => string;
}

function getStatusBadgeStyle(status: FbaMemberVerificationStatus): string {
  switch (status) {
    case 'verified':
      return 'bg-green-500/15 text-green-400 border-green-500/30';
    case 'missing_from_registry':
      return 'bg-secondary/20 text-secondary border-secondary/40';
    case 'name_mismatch':
    case 'license_mismatch':
    case 'ambiguous':
    case 'not_found':
      return 'bg-yellow-500/15 text-yellow-300 border-yellow-500/40';
    default:
      return 'bg-surface text-foreground/50 border-[#353535]';
  }
}

function StatusIcon({ status }: { status: FbaMemberVerificationStatus }) {
  if (status === 'verified') return <CheckCircle2 className="w-2.5 h-2.5 shrink-0" />;
  if (status === 'missing_from_registry') return <ShieldAlert className="w-2.5 h-2.5 shrink-0" />;
  if (status === 'unknown') return <HelpCircle className="w-2.5 h-2.5 shrink-0" />;
  return <AlertTriangle className="w-2.5 h-2.5 shrink-0" />;
}

export default function MemberFbaCell({
  member,
  canEditMembers,
  isSyncing,
  onSync,
  formatLicenseBadge,
}: MemberFbaCellProps) {
  const status: FbaMemberVerificationStatus =
    (member.fba_verification_status as FbaMemberVerificationStatus | undefined) || 'unknown';
  const displayedLicense = member.fba_license_number || member.license_number;
  const isVisitorWithoutLicense =
    isVisitorRole(member.role) && isPlaceholderLicense(displayedLicense);

  if (isVisitorWithoutLicense) {
    return (
      <div className="space-y-1">
        <span className="text-foreground/45 italic text-[11px]">
          Non requis (visiteur)
        </span>
      </div>
    );
  }

  const clubName = member.fba_club_name;
  const isSbcClub = clubName
    ? clubName.toLowerCase().includes('seraing')
    : false;

  return (
    <div className="space-y-1">
      <div className="flex items-center gap-1.5">
        {displayedLicense ? (
          <span className="font-bold text-white bg-surface px-2 py-0.5 rounded border border-[#353535] text-[11px]">
            {formatLicenseBadge(displayedLicense)}
          </span>
        ) : (
          <span className="text-foreground/30 italic text-[11px]">Aucune</span>
        )}

        {canEditMembers && (
          <button
            type="button"
            onClick={() => onSync(member.id)}
            disabled={isSyncing}
            className="p-1 rounded hover:bg-primary/15 text-foreground/40 hover:text-primary transition-colors cursor-pointer disabled:opacity-40"
            title="Vérifier la licence FBA de ce membre"
          >
            <RefreshCw className={`w-3 h-3 ${isSyncing ? 'animate-spin text-primary' : ''}`} />
          </button>
        )}
      </div>

      {clubName && (
        <div
          className={`flex items-center gap-1 text-[10px] font-mono ${
            isSbcClub ? 'text-foreground/65' : 'text-cyan-300/90'
          }`}
          title={`Club officiel retourné par fba-rc.be : ${clubName}`}
        >
          <Building2 className="w-2.5 h-2.5 shrink-0" />
          <span className="truncate max-w-[190px]">{clubName}</span>
        </div>
      )}

      {status !== 'unknown' && (
        <div
          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[9px] font-bold uppercase tracking-wide ${getStatusBadgeStyle(
            status
          )}`}
          title={member.fba_last_error_detail || undefined}
        >
          <StatusIcon status={status} />
          <span>{FBA_STATUS_LABELS[status]}</span>
        </div>
      )}

      {member.fba_synced_at && (
        <div className="text-[9px] text-foreground/40 font-mono">
          Synchro {new Date(member.fba_synced_at).toLocaleDateString('fr-BE')}
        </div>
      )}

      {member.fba_missing_since && status === 'missing_from_registry' && (
        <div className="text-[9px] text-secondary font-mono">
          Absente depuis le {new Date(member.fba_missing_since).toLocaleDateString('fr-BE')}
        </div>
      )}
    </div>
  );
}
