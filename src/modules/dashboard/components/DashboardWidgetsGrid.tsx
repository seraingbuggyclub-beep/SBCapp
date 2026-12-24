'use client';

import React from 'react';
import {
  AlertTriangle,
  Coffee,
  CreditCard,
  Lock,
  MapPin,
  Shield,
  Sliders,
  Sparkles,
  Unlock,
} from 'lucide-react';
import { formatNetBarBalance } from '@/modules/buvette/utils/balance';

interface DashboardWidgetsGridProps {
  isPaid: boolean;
  lockCode: string | null;
  walletBalance: number;
  onOpenPayment: () => void;
  onOpenRecharge: () => void;
}

export default function DashboardWidgetsGrid({
  isPaid,
  lockCode,
  walletBalance,
  onOpenPayment,
  onOpenRecharge,
}: DashboardWidgetsGridProps) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
      {/* Widget Cadenas d'accès */}
      <div className="premium-card p-5 rounded-lg border border-[#353535] flex flex-col justify-between space-y-3 relative overflow-hidden">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            {isPaid ? (
              <Unlock className="w-5 h-5 text-success" />
            ) : (
              <Lock className="w-5 h-5 text-secondary" />
            )}
            <h3 className="font-anybody font-black text-sm uppercase sport-skew text-white">
              Cadenas Club
            </h3>
          </div>
          <span
            className={`px-2 py-0.5 rounded text-[9px] font-mono font-bold uppercase tracking-wider border ${
              isPaid
                ? 'bg-success/15 border-success/30 text-success'
                : 'bg-secondary/15 border-secondary/30 text-secondary'
            }`}
          >
            {isPaid ? 'Accès Ouvert' : 'Verrouillé'}
          </span>
        </div>

        <div className="py-1">
          {isPaid ? (
            <div>
              <span className="text-[10px] font-mono text-foreground/45 uppercase tracking-wider block mb-1">
                Combinaison Active
              </span>
              <div className="text-3xl font-mono font-bold tracking-widest text-primary bg-background/80 px-3 py-1.5 rounded border border-primary/30 inline-block">
                {lockCode || 'Indisponible'}
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <p className="text-xs font-mono text-foreground/60 leading-relaxed">
                Le code d&apos;accès au portail et aux stands est réservé aux membres en ordre de
                cotisation.
              </p>
              <button
                onClick={onOpenPayment}
                className="w-full py-2 rounded bg-primary/20 hover:bg-primary/30 border border-primary/40 text-primary font-anybody font-bold text-xs uppercase tracking-wider transition-all cursor-pointer sport-skew flex items-center justify-center gap-1.5"
              >
                <span className="transform skew-x-8">Régler ma cotisation</span>
              </button>
            </div>
          )}
        </div>

        <div className="text-[10px] font-mono text-foreground/40 border-t border-[#353535]/40 pt-2 flex items-center gap-1">
          {isPaid ? (
            <>
              <AlertTriangle className="w-3 h-3 text-warning shrink-0" />
              <span>Reverrouiller le cadenas après départ</span>
            </>
          ) : (
            <span>Cotisation annuelle requise</span>
          )}
        </div>
      </div>

      {/* Widget Solde Buvette Pilote */}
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
              walletBalance < 0
                ? 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                : walletBalance > 0
                ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
                : 'bg-surface border-[#353535] text-foreground/60'
            }`}
          >
            {walletBalance < 0
              ? 'Ardoise en cours'
              : walletBalance > 0
              ? 'Créditeur'
              : 'À l’équilibre'}
          </span>
        </div>

        <div className="py-1 space-y-2">
          <div>
            <span className="text-[10px] font-mono text-foreground/45 uppercase tracking-wider block mb-0.5">
              {walletBalance < 0 ? 'Ardoise en cours' : 'Solde disponible'}
            </span>
            <div
              className={`text-2xl font-anybody font-black tracking-tight ${
                walletBalance < 0
                  ? 'text-amber-300'
                  : walletBalance > 0
                  ? 'text-emerald-400'
                  : 'text-white'
              }`}
            >
              {formatNetBarBalance(walletBalance)}
            </div>
            {walletBalance < 0 && (
              <p className="text-[11px] font-mono text-foreground/60 mt-1">
                Pensez à régler votre compte à la buvette.
              </p>
            )}
          </div>

          <button
            onClick={onOpenRecharge}
            className="w-full py-2 rounded bg-primary/20 hover:bg-primary/30 border border-primary/40 text-primary font-anybody font-bold text-xs uppercase tracking-wider transition-all cursor-pointer sport-skew flex items-center justify-center gap-1.5"
          >
            <CreditCard className="w-3.5 h-3.5" />
            <span className="transform skew-x-8">Recharger par virement</span>
          </button>
        </div>

        <div className="text-[10px] font-mono text-foreground/40 border-t border-[#353535]/40 pt-2 flex items-center gap-1">
          <span>Débité à la caisse du club</span>
        </div>
      </div>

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
