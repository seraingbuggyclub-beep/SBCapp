'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { X, CreditCard, Info } from 'lucide-react';
import { generateSepaQrPayload } from '@/modules/payments/utils/sepa-qr';
import { useClubSettings } from '@/hooks/useClubSettings';
import ModalPortal from '@/components/ui/ModalPortal';
import { computeNetBarBalance } from '../utils/balance';
import {
  buildRechargePresets,
  getDefaultRechargeAmount,
  getMinRechargeAmount,
  isVisitorOrDailyRole,
} from '../utils/recharge-options';
import { validateBarRechargeAmount } from '../schemas/buvette.schema';
import BarRechargeAmountSelector from './BarRechargeAmountSelector';
import BarRechargeBankPanel from './BarRechargeBankPanel';

interface BarRechargeModalProps {
  member: {
    id: string;
    first_name: string;
    last_name: string;
    wallet_balance?: number;
    tab_balance?: number;
    role?: string;
  } | null;
  isOpen: boolean;
  onClose: () => void;
}

export default function BarRechargeModal({ member, isOpen, onClose }: BarRechargeModalProps) {
  const { settings, loading: settingsLoading, bankAvailable } = useClubSettings();
  const currentBalance = computeNetBarBalance(member?.wallet_balance, member?.tab_balance);
  const isVisitorOrDaily = isVisitorOrDailyRole(member?.role);

  const [amount, setAmount] = useState<number>(() =>
    getDefaultRechargeAmount(currentBalance, isVisitorOrDaily)
  );

  const memberId = member?.id ?? null;

  useEffect(() => {
    if (isOpen && memberId) {
      setAmount(getDefaultRechargeAmount(currentBalance, isVisitorOrDaily));
    }
  }, [isOpen, memberId, currentBalance, isVisitorOrDaily]);

  const presets = useMemo(
    () => buildRechargePresets(currentBalance, isVisitorOrDaily),
    [currentBalance, isVisitorOrDaily]
  );
  const minAmount = useMemo(
    () => getMinRechargeAmount(currentBalance, isVisitorOrDaily),
    [currentBalance, isVisitorOrDaily]
  );

  if (!isOpen || !member) return null;

  const isDebt = currentBalance < 0;
  const communication = `SOLDE BUVETTE ${member.last_name.toUpperCase()} ${member.first_name.toUpperCase()}`;
  const validation = validateBarRechargeAmount(amount, currentBalance, isVisitorOrDaily);
  const validationError = validation.valid ? null : validation.error;

  const qrPayload =
    bankAvailable && validation.valid
      ? generateSepaQrPayload({
          beneficiaryName: settings.club_name,
          iban: settings.bank_iban,
          amount: validation.amount,
          communication,
        })
      : '';

  return (
    <ModalPortal isOpen={isOpen} onClose={onClose} overlayClassName="bg-black/85 backdrop-blur-md">
      <div className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto bg-[#121212] border border-[#353535] rounded-2xl shadow-[0_0_50px_rgba(0,0,0,0.9)]">
        <div className="p-5 border-b border-[#353535] bg-surface flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/30 flex items-center justify-center text-primary">
              <CreditCard className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-anybody font-black text-lg uppercase text-white tracking-tight sport-skew">
                {isDebt ? 'Régler mon' : 'Recharger mon compte'}{' '}
                <span className="text-primary">{isDebt ? 'ardoise' : 'Buvette'}</span>
              </h2>
              <p className="text-[11px] font-mono text-foreground/60">
                Recharge ton compte ou règle ton ardoise par virement
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg bg-surface-dim hover:bg-surface-high text-foreground/50 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 font-mono text-xs">
          <div
            className={`p-3.5 rounded-xl border flex items-center justify-between ${
              isDebt
                ? 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
            }`}
          >
            <div>
              <span className="text-[10px] uppercase font-bold tracking-wider block opacity-75">
                {isDebt
                  ? `ARDOISE À RÉGLER : -${Math.abs(currentBalance).toFixed(2)} €`
                  : 'Ton crédit buvette'}
              </span>
              {!isDebt && (
                <strong className="font-anybody font-black text-lg">
                  +{currentBalance.toFixed(2)} €
                </strong>
              )}
            </div>
          </div>

          <BarRechargeAmountSelector
            currentBalance={currentBalance}
            amount={amount}
            minAmount={minAmount}
            presets={presets}
            isVisitorOrDaily={isVisitorOrDaily}
            validationError={validationError}
            onChangeAmount={setAmount}
          />

          <BarRechargeBankPanel
            settingsLoading={settingsLoading}
            bankAvailable={bankAvailable}
            clubName={settings.club_name}
            bankName={settings.bank_name}
            bankIban={settings.bank_iban}
            communication={communication}
            qrPayload={qrPayload}
            validAmount={validation.valid ? validation.amount : null}
          />

          <div className="p-3 rounded-xl bg-primary/5 border border-primary/20 flex items-start gap-2.5 text-[10px] text-foreground/70">
            <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
            <p>Votre compte sera crédité dès validation du virement par le trésorier.</p>
          </div>
        </div>

        <div className="p-4 border-t border-[#353535] bg-surface flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-surface-high hover:bg-surface-dim border border-[#353535] text-white font-bold text-xs transition-colors cursor-pointer"
          >
            Fermer
          </button>
        </div>
      </div>
    </ModalPortal>
  );
}
