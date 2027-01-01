'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Coffee, ExternalLink } from 'lucide-react';
import { getMembersBalancesList } from '@/modules/buvette/actions/account-actions';
import { isSimulatorTestAccount } from '@/modules/members/utils/test-accounts';
import type { MemberBalanceItem } from '@/types/models';

export default function BuvetteTabsDueSection() {
  const [tabs, setTabs] = useState<MemberBalanceItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    getMembersBalancesList().then((res) => {
      if (!active) return;
      const due = (res.data || []).filter(
        (m) => !isSimulatorTestAccount(m) && Number(m.tab_balance || 0) > 0
      );
      due.sort((a, b) => Number(b.tab_balance) - Number(a.tab_balance));
      setTabs(due);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const totalDue = tabs.reduce((sum, m) => sum + Number(m.tab_balance || 0), 0);

  return (
    <div className="pt-4 border-t border-[#353535] space-y-3 font-mono text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 p-4 rounded-xl bg-surface border border-[#353535]">
        <div className="flex items-center gap-2.5">
          <Coffee className="w-4 h-4 text-primary" />
          <span className="font-bold text-white uppercase tracking-wider">
            Ardoises buvette à encaisser ({tabs.length})
          </span>
          <span className="text-primary font-bold">{totalDue.toFixed(2)} €</span>
        </div>
        <Link
          href="/admin/buvette"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-high border border-[#353535] hover:border-primary text-foreground/80 hover:text-white text-[11px] uppercase font-bold"
        >
          <span>Gérer / Encaisser</span>
          <ExternalLink className="w-3 h-3" />
        </Link>
      </div>

      {loading ? (
        <div className="p-4 text-center text-foreground/45 bg-surface rounded-xl border border-[#353535]">
          Chargement des ardoises buvette...
        </div>
      ) : tabs.length === 0 ? (
        <div className="p-4 text-center text-foreground/45 bg-surface rounded-xl border border-[#353535]">
          Aucune ardoise buvette en cours.
        </div>
      ) : (
        <div className="bg-surface rounded-xl border border-[#353535] overflow-hidden divide-y divide-[#353535]/50">
          {tabs.map((m) => (
            <div key={m.id} className="px-4 py-2.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="font-sans font-bold text-white truncate">
                  {m.last_name?.toUpperCase()} {m.first_name}
                </div>
                <div className="text-[11px] text-foreground/50 truncate">{m.email}</div>
              </div>
              <div className="text-right shrink-0">
                <span className="font-anybody font-black text-base text-secondary">
                  -{Number(m.tab_balance).toFixed(2)} €
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
