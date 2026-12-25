'use client';

import React from 'react';
import { Users, ShieldAlert } from 'lucide-react';
import { MemberProfile } from '@/types/models';

interface MemberFamilyInfoBlockProps {
  member: MemberProfile;
  allMembers: MemberProfile[];
}

export default function MemberFamilyInfoBlock({
  member,
  allMembers,
}: MemberFamilyInfoBlockProps) {
  const primaryMember = member.primary_member_id
    ? allMembers.find((m) => m.id === member.primary_member_id) || null
    : null;
  const attachedMembers = allMembers.filter((m) => m.primary_member_id === member.id);
  const hasGuardian = Boolean(
    member.guardian_name || member.guardian_email || member.guardian_consent_at
  );

  if (!hasGuardian && !primaryMember && !member.primary_member_id && attachedMembers.length === 0) {
    return null;
  }

  return (
    <div className="p-4 rounded-xl bg-surface/30 border border-[#353535] space-y-3 font-mono text-xs">
      <div className="flex items-center gap-2 text-primary font-anybody font-bold text-xs uppercase tracking-wider">
        <Users className="w-3.5 h-3.5" />
        <span>Foyer &amp; Représentant Légal</span>
      </div>

      {hasGuardian && (
        <div className="p-3 rounded-lg bg-primary/10 border border-primary/25 space-y-1">
          <div className="flex items-center gap-1.5 text-[10px] uppercase text-primary font-bold">
            <ShieldAlert className="w-3 h-3" />
            <span>Représentant légal (mineur)</span>
          </div>
          <div className="text-foreground/85">
            Nom : <strong className="text-white">{member.guardian_name || 'Non renseigné'}</strong>
          </div>
          <div className="text-foreground/85">
            Email : <strong className="text-white">{member.guardian_email || 'Non renseigné'}</strong>
          </div>
          {member.guardian_consent_at && (
            <div className="text-[10px] text-foreground/60">
              Consentement le {new Date(member.guardian_consent_at).toLocaleDateString('fr-BE')}
            </div>
          )}
        </div>
      )}

      {member.primary_member_id && (
        <div className="text-foreground/80">
          Compte principal rattaché :{' '}
          <strong className="text-white">
            {primaryMember
              ? `${primaryMember.first_name || ''} ${primaryMember.last_name || ''}`.trim()
              : member.primary_member_id.slice(0, 8)}
          </strong>
        </div>
      )}

      {attachedMembers.length > 0 && (
        <div className="space-y-1">
          <span className="text-[10px] uppercase text-foreground/55 block">
            Membres rattachés à ce compte ({attachedMembers.length}) :
          </span>
          <div className="flex flex-wrap gap-1.5">
            {attachedMembers.map((child) => (
              <span
                key={child.id}
                className="px-2 py-0.5 rounded bg-surface border border-[#353535] text-white text-[11px]"
              >
                {child.first_name} {child.last_name}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
