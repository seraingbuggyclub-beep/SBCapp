'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { UserPlus, Check } from 'lucide-react';
import {
  getNewRegisteredMembers,
  markNewMembersSeen,
  type NewRegisteredMember,
} from '@/modules/admin/seen-state-actions';
import {
  ADMIN_ALERTS_CHANGED_EVENT,
  dispatchAdminAlertsChanged,
} from '@/hooks/useAdminAlerts';

export default function NewMembersAlertBanner() {
  const [members, setMembers] = useState<NewRegisteredMember[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const loadNewMembers = useCallback(async () => {
    const res = await getNewRegisteredMembers();
    setMembers(res.latestMembers || []);
  }, []);

  useEffect(() => {
    loadNewMembers();
    const handleRefresh = () => {
      loadNewMembers();
    };
    window.addEventListener(ADMIN_ALERTS_CHANGED_EVENT, handleRefresh);
    return () => {
      window.removeEventListener(ADMIN_ALERTS_CHANGED_EVENT, handleRefresh);
    };
  }, [loadNewMembers]);

  const handleMarkSeen = async () => {
    setSubmitting(true);
    const res = await markNewMembersSeen();
    setSubmitting(false);
    if (res.success) {
      setMembers([]);
      dispatchAdminAlertsChanged();
    }
  };

  if (members.length === 0) {
    return null;
  }

  const formatName = (m: NewRegisteredMember) => `${m.first_name} ${m.last_name}`.trim() || 'Sans nom';

  const message =
    members.length === 1
      ? `Nouveau membre : ${formatName(members[0])} s'est inscrit.`
      : (() => {
          const displayed = members.slice(0, 3).map(formatName).join(', ');
          const remaining = members.length - 3;
          return remaining > 0
            ? `${members.length} nouveaux membres se sont inscrits : ${displayed} et ${remaining} autre${remaining > 1 ? 's' : ''}.`
            : `${members.length} nouveaux membres se sont inscrits : ${displayed}.`;
        })();

  return (
    <div className="p-3.5 rounded-xl bg-primary/10 border border-primary/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-[0_0_16px_rgba(255,110,0,0.12)]">
      <div className="flex items-center gap-2.5 text-xs font-mono text-white">
        <div className="w-8 h-8 rounded-lg bg-primary/20 border border-primary/40 flex items-center justify-center text-primary shrink-0">
          <UserPlus className="w-4 h-4" />
        </div>
        <span className="leading-relaxed">{message}</span>
      </div>

      <button
        type="button"
        disabled={submitting}
        onClick={handleMarkSeen}
        className="self-start sm:self-auto shrink-0 px-3.5 py-1.5 rounded-lg bg-primary hover:bg-primary/90 text-black font-anybody font-extrabold uppercase text-xs tracking-wider flex items-center gap-1.5 cursor-pointer disabled:opacity-50 sport-skew shadow-[2px_2px_0px_#000]"
      >
        <Check className="w-3.5 h-3.5 transform skew-x-8" />
        <span className="transform skew-x-8">{submitting ? '...' : 'Vu'}</span>
      </button>
    </div>
  );
}
