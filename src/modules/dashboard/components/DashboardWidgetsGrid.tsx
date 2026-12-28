'use client';

import React from 'react';
import {
  MapPin,
  Shield,
  Sliders,
  Sparkles,
} from 'lucide-react';
import DashboardBuvetteCard from './DashboardBuvetteCard';
import DashboardLockCodeCard from './DashboardLockCodeCard';

interface DashboardWidgetsGridProps {
  isPaid: boolean;
  walletBalance: number;
  onOpenPayment: () => void;
  onOpenRecharge: () => void;
}

export default function DashboardWidgetsGrid({
  isPaid,
  walletBalance,
  onOpenPayment,
  onOpenRecharge,
}: DashboardWidgetsGridProps) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
      <DashboardLockCodeCard isPaid={isPaid} onOpenPayment={onOpenPayment} />

      <DashboardBuvetteCard
        walletBalance={walletBalance}
        onOpenRecharge={onOpenRecharge}
      />

      {/* Widget Assurance FBA */}
      <div className="premium-card p-5 rounded-lg border border-[#353535] flex flex-col justify-between space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Shield className="w-5 h-5 text-primary" />
            <h3 className="font-anybody font-black text-sm uppercase sport-skew text-white">
              Assurance FBA
            </h3>
          </div>
          <span className="px-2 py-0.5 rounded text-[9px] font-mono font-bold uppercase tracking-wider bg-primary/15 border border-primary/30 text-primary">
            Fédération FBA
          </span>
        </div>

        <div className="space-y-1">
          <div className="text-xs font-mono text-white font-bold">
            Couverture RC Piste & Entraînements
          </div>
          <p className="text-[11px] font-mono text-foreground/60 leading-relaxed">
            Assurance active lors de toute présence sur la piste de Seraing.
          </p>
        </div>

        <div className="text-[10px] font-mono text-primary/80 border-t border-[#353535]/40 pt-2 flex items-center gap-1">
          <MapPin className="w-3 h-3 shrink-0" />
          <span>Validation GPS requise via Check-in</span>
        </div>
      </div>

      {/* Widget Réglages Voitures (Teaser) */}
      <div className="premium-card p-5 rounded-lg border border-[#353535] flex flex-col justify-between space-y-3 bg-gradient-to-br from-surface to-surface-dim/40 relative">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sliders className="w-5 h-5 text-primary" />
            <h3 className="font-anybody font-black text-sm uppercase sport-skew text-white">
              Setups Voitures
            </h3>
          </div>
          <span className="px-2 py-0.5 rounded text-[9px] font-mono font-bold uppercase tracking-wider bg-purple-500/20 border border-purple-500/40 text-purple-300 animate-pulse flex items-center gap-1">
            <Sparkles className="w-2.5 h-2.5" /> Bientôt
          </span>
        </div>

        <div className="space-y-1">
          <div className="text-xs font-mono text-white font-bold">
            Fiches Réglages 1/8 & 1/10
          </div>
          <p className="text-[11px] font-mono text-foreground/60 leading-relaxed">
            Enregistrez vos configurations (huiles, différentiels, pneus, transmission) selon la
            météo.
          </p>
        </div>

        <div className="text-[10px] font-mono text-foreground/40 border-t border-[#353535]/40 pt-2">
          Module télémétrie en cours de développement
        </div>
      </div>
    </div>
  );
}
