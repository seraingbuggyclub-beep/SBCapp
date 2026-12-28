'use client';

import React from 'react';
import { Coffee, CreditCard } from 'lucide-react';
import { formatNetBarBalance } from '@/modules/buvette/utils/balance';

interface DashboardBuvetteCardProps {
  walletBalance: number;
  onOpenRecharge: () => void;
}

export default function DashboardBuvetteCard({
  walletBalance,
  onOpenRecharge,
}: DashboardBuvetteCardProps) {
  const isDebt = walletBalance < 0;

  return (
    <div className="premium-card p-5 rounded-lg border border-[#353535] flex flex-col justify-between space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Coffee className="w-5 h-5 text-primary" />
          <h3 className="font-anybody font-black text-sm uppercase sport-skew text-white">
            Solde Buvette
          </h3>
        </div>
        <span
          className={`px-2 py-0.5 rounded text-[9px] font-mono font-bold uppercase tracking-wider border ${
            isDebt
              ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
              : walletBalance > 0
              ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
              : 'bg-surface border-[#353535] text-foreground/60'
          }`}
        >
          {isDebt ? 'À RÉGLER' : walletBalance > 0 ? 'En positif' : 'À zéro'}
        </span>
      </div>

      <div className="py-1 space-y-2">
        <div>
          <span className="text-[10px] font-mono text-foreground/45 uppercase tracking-wider block mb-0.5">
            {isDebt ? 'Ardoise en cours' : 'Crédit dispo'}
          </span>
          <div
            className={`text-2xl font-anybody font-black tracking-tight ${
              isDebt
                ? 'text-rose-300'
                : walletBalance > 0
                ? 'text-emerald-400'
                : 'text-white'
            }`}
          >
            {formatNetBarBalance(walletBalance)}
          </div>
          {isDebt && (
            <p className="text-[11px] font-mono text-foreground/60 mt-1">
              Pensez à régler votre compte à la buvette.
            </p>
          )}
        </div>

        <button
          onClick={onOpenRecharge}
          className={`w-full py-2 rounded font-anybody font-bold text-xs uppercase tracking-wider transition-all cursor-pointer sport-skew flex items-center justify-center gap-1.5 border ${
            isDebt
              ? 'bg-rose-500/20 hover:bg-rose-500/30 border-rose-500/40 text-rose-200'
              : 'bg-primary/20 hover:bg-primary/30 border-primary/40 text-primary'
          }`}
        >
          <CreditCard className="w-3.5 h-3.5" />
          <span className="transform skew-x-8">
            {isDebt ? 'RÉGLER MON ARDOISE' : 'Recharger par virement'}
          </span>
        </button>
      </div>

      <div className="text-[10px] font-mono text-foreground/40 border-t border-[#353535]/40 pt-2 flex items-center gap-1">
        <span>Débité à la caisse du club</span>
      </div>
    </div>
  );
}
