'use client';

import React from 'react';
import { AlertCircle } from 'lucide-react';
import {
  RechargePresetOption,
  formatProjectedBalance,
  roundEur,
} from '../utils/recharge-options';

interface BarRechargeAmountSelectorProps {
  currentBalance: number;
  amount: number;
  minAmount: number;
  presets: RechargePresetOption[];
  isVisitorOrDaily: boolean;
  validationError: string | null;
  onChangeAmount: (nextAmount: number) => void;
}

export default function BarRechargeAmountSelector({
  currentBalance,
  amount,
  minAmount,
  presets,
  isVisitorOrDaily,
  validationError,
  onChangeAmount,
}: BarRechargeAmountSelectorProps) {
  const isDebt = currentBalance < 0;
  const projected = roundEur(currentBalance + (Number.isFinite(amount) ? amount : 0));
  const projectedLabel = formatProjectedBalance(currentBalance, amount);

  return (
    <div className="space-y-2.5">
      <label className="text-[10px] text-foreground/60 uppercase font-bold block">
        {isDebt
          ? isVisitorOrDaily && Math.abs(currentBalance) < 10
            ? 'Quel montant veux-tu virer ?'
            : 'Montant à virer (min. 10 €) :'
          : 'Montant du pack à créditer (min. 10 €) :'}
      </label>

      <div className="flex flex-wrap gap-2">
        {presets.map((preset) => {
          const isSelected = roundEur(amount) === roundEur(preset.amount);
          return (
            <button
              key={`${preset.label}-${preset.amount}`}
              type="button"
              onClick={() => onChangeAmount(preset.amount)}
              className={`px-3 py-2 rounded-xl border font-bold text-xs transition-all cursor-pointer ${
                preset.isSettleExact ? 'flex-1 min-w-[170px]' : 'min-w-[68px] flex-1'
              } ${
                isSelected
                  ? 'bg-primary text-black border-primary font-black shadow-[0_0_15px_rgba(255,110,0,0.3)]'
                  : 'bg-surface border-[#353535] text-white hover:border-primary/50'
              }`}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      <div className="flex items-center gap-2">
        <input
          type="number"
          min={minAmount}
          step="0.01"
          value={amount > 0 ? amount : ''}
          onChange={(e) => onChangeAmount(Math.max(0, Number(e.target.value)))}
          placeholder={`Autre montant (min. ${minAmount.toFixed(2)} €)...`}
          className={`flex-1 bg-surface border rounded-xl px-3 py-2 text-white font-mono text-xs focus:outline-none ${
            validationError
              ? 'border-rose-500/70 focus:border-rose-400'
              : 'border-[#353535] focus:border-primary'
          }`}
        />
        <span className="font-bold text-foreground/60">EUR (€)</span>
      </div>

      {validationError ? (
        <div className="flex items-center gap-1.5 text-[11px] text-rose-300">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{validationError}</span>
        </div>
      ) : (
        <div className="text-[11px] text-foreground/70 flex items-center justify-between pt-0.5">
          <span>Solde après virement :</span>
          <strong
            className={`font-bold ${
              projected < 0
                ? 'text-rose-300'
                : projected > 0
                ? 'text-emerald-400'
                : 'text-white'
            }`}
          >
            {projectedLabel}
          </strong>
        </div>
      )}
    </div>
  );
}
