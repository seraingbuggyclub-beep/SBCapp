'use client';

import React, { useEffect, useState } from 'react';
import { TrendingUp, CheckCircle2, Clock } from 'lucide-react';
import { getPilotesKpis, PilotesKpis } from '../pilot-payment-actions';

interface MembersKpiStripProps {
  refreshKey?: number;
  year?: number;
}

export default function MembersKpiStrip({
  refreshKey = 0,
  year = new Date().getFullYear(),
}: MembersKpiStripProps) {
  const [kpis, setKpis] = useState<PilotesKpis>({
    year,
    totalCollected: 0,
    paidCount: 0,
    pendingCount: 0,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    getPilotesKpis(year).then((res) => {
      if (!active) return;
      setKpis(res.data);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [year, refreshKey]);

  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-5">
      <div className="p-3.5 rounded-xl bg-surface border border-green-500/30 flex items-center justify-between shadow-[3px_3px_0px_#000]">
        <div className="space-y-0.5">
          <span className="text-[10px] font-mono text-foreground/50 uppercase block">
            Total encaissé ({year})
          </span>
          <span className="font-anybody font-black text-xl text-green-400">
            {loading ? '...' : `${kpis.totalCollected.toFixed(2)} €`}
          </span>
        </div>
        <div className="p-2.5 rounded-lg bg-green-500/10 border border-green-500/30 text-green-400">
          <TrendingUp className="w-4 h-4" />
        </div>
      </div>

      <div className="p-3.5 rounded-xl bg-surface border border-primary/30 flex items-center justify-between shadow-[3px_3px_0px_#000]">
        <div className="space-y-0.5">
          <span className="text-[10px] font-mono text-foreground/50 uppercase block">
            Cotisations réglées
          </span>
          <span className="font-anybody font-black text-xl text-white">
            {loading ? '...' : kpis.paidCount}{' '}
            <span className="text-xs font-normal text-foreground/50">pilotes</span>
          </span>
        </div>
        <div className="p-2.5 rounded-lg bg-primary/10 border border-primary/30 text-primary">
          <CheckCircle2 className="w-4 h-4" />
        </div>
      </div>

      <div className="p-3.5 rounded-xl bg-surface border border-yellow-500/30 flex items-center justify-between shadow-[3px_3px_0px_#000]">
        <div className="space-y-0.5">
          <span className="text-[10px] font-mono text-foreground/50 uppercase block">
            En attente de virement
          </span>
          <span className="font-anybody font-black text-xl text-yellow-400">
            {loading ? '...' : kpis.pendingCount}{' '}
            <span className="text-xs font-normal text-foreground/50">demandes</span>
          </span>
        </div>
        <div className="p-2.5 rounded-lg bg-yellow-500/10 border border-yellow-500/30 text-yellow-400">
          <Clock className="w-4 h-4" />
        </div>
      </div>
    </div>
  );
}
