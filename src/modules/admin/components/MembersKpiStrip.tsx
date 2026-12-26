'use client';

import React, { useEffect, useState } from 'react';
import { TrendingUp, CheckCircle2, Clock, Calendar } from 'lucide-react';
import { getPilotesKpis, PilotesKpis } from '../pilot-payment-actions';

interface MembersKpiStripProps {
  refreshKey?: number;
  initialYear?: number;
}

export default function MembersKpiStrip({
  refreshKey = 0,
  initialYear = new Date().getFullYear(),
}: MembersKpiStripProps) {
  const currentYear = new Date().getFullYear();
  const [selectedYear, setSelectedYear] = useState<number>(initialYear);
  const [kpis, setKpis] = useState<PilotesKpis>({
    year: initialYear,
    totalCollected: 0,
    paidCount: 0,
    pendingCount: 0,
  });
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setErrorMsg(null);
    getPilotesKpis(selectedYear).then((res) => {
      if (!active) return;
      if (res.error) {
        setErrorMsg(res.error);
      } else {
        setKpis(res.data);
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [selectedYear, refreshKey]);

  return (
    <div className="space-y-2.5 mb-5">
      <div className="flex items-center justify-end gap-2 font-mono text-xs">
        <Calendar className="w-3.5 h-3.5 text-primary" />
        <span className="text-foreground/60 text-[11px]">Saison KPI :</span>
        <select
          value={selectedYear}
          onChange={(e) => setSelectedYear(Number(e.target.value))}
          className="bg-background border border-[#353535] rounded-lg px-2.5 py-1 text-white text-xs font-mono focus:outline-none focus:border-primary cursor-pointer"
        >
          <option value={currentYear}>{currentYear}</option>
          <option value={currentYear + 1}>{currentYear + 1}</option>
          <option value={currentYear - 1}>{currentYear - 1}</option>
        </select>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {errorMsg && (
          <div className="sm:col-span-3 p-2.5 rounded-lg bg-secondary/15 border border-secondary/40 text-secondary text-xs font-mono">
            Erreur chargement KPIs : {errorMsg}
          </div>
        )}
        <div className="p-3.5 rounded-xl bg-surface border border-green-500/30 flex items-center justify-between shadow-[3px_3px_0px_#000]">
          <div className="space-y-0.5">
            <span className="text-[10px] font-mono text-foreground/50 uppercase block">
              Total encaissé ({selectedYear})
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
              Cotisations réglées ({selectedYear})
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
              En attente de virement ({selectedYear})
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
    </div>
  );
}
