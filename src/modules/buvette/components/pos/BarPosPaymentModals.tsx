'use client';

import React from 'react';
import { AlertCircle, Banknote, QrCode, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import ModalPortal from '@/components/ui/ModalPortal';
import { BarPaymentMethod } from '@/types/models';
import { useClubSettings } from '@/hooks/useClubSettings';
import { hasValidBankDetails } from '@/modules/admin/settings-schema';
import { generateSepaQrPayload } from '@/modules/payments/utils/sepa-qr';

interface BarPosPaymentModalsProps {
  cashModalOpen: boolean;
  onCloseCashModal: () => void;
  payconiqModalOpen: boolean;
  onClosePayconiqModal: () => void;
  cartTotal: number;
  cashReceived: string;
  onChangeCashReceived: (value: string) => void;
  changeDue: number;
  checkoutLoading: boolean;
  onCheckout: (method: BarPaymentMethod) => void;
}

export default function BarPosPaymentModals({
  cashModalOpen,
  onCloseCashModal,
  payconiqModalOpen,
  onClosePayconiqModal,
  cartTotal,
  cashReceived,
  onChangeCashReceived,
  changeDue,
  checkoutLoading,
  onCheckout,
}: BarPosPaymentModalsProps) {
  const { settings } = useClubSettings();
  const hasBankDetails = hasValidBankDetails(settings);
  const sepaPayload = hasBankDetails
    ? generateSepaQrPayload({
        beneficiaryName: settings.club_name,
        iban: settings.bank_iban,
        amount: cartTotal,
        communication: 'Buvette SBC',
      })
    : '';

  return (
    <>
      {cashModalOpen && (
        <ModalPortal onClose={onCloseCashModal} overlayClassName="bg-black/85 backdrop-blur-md">
          <div className="relative w-full max-w-sm max-h-[90vh] overflow-y-auto bg-[#0f0f0f] border border-[#353535] rounded-2xl p-5 space-y-4 shadow-[0_0_50px_rgba(0,0,0,0.9)] font-mono text-xs">
            <div className="flex items-center justify-between border-b border-[#292929] pb-3">
              <div className="flex items-center gap-2 text-green-400">
                <Banknote className="w-5 h-5" />
                <strong className="font-anybody font-bold uppercase text-white text-sm">
                  Encaissement Espèces
                </strong>
              </div>
              <button onClick={onCloseCashModal} className="text-foreground/40 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="p-3 rounded-xl bg-surface border border-[#353535] flex items-center justify-between">
                <span className="text-foreground/60">Total à payer :</span>
                <strong className="text-white text-base">{cartTotal.toFixed(2)} €</strong>
              </div>

              <div className="space-y-1">
                <label className="block text-foreground/70">Montant reçu du client (€) :</label>
                <input
                  type="number"
                  step="0.50"
                  value={cashReceived}
                  onChange={(e) => onChangeCashReceived(e.target.value)}
                  className="w-full bg-background border border-green-500/50 rounded-xl px-3 py-2 text-lg font-bold text-white focus:outline-none focus:border-green-500"
                  autoFocus
                />
              </div>

              <div className="grid grid-cols-4 gap-1.5">
                {[5, 10, 20, 50].map((b) => (
                  <button
                    key={b}
                    type="button"
                    onClick={() => onChangeCashReceived(b.toString())}
                    className="p-1.5 rounded bg-surface hover:bg-surface-high border border-[#353535] text-center text-xs font-bold text-white"
                  >
                    {b} €
                  </button>
                ))}
              </div>

              <div className="p-3.5 rounded-xl bg-green-500/10 border border-green-500/30 flex items-center justify-between text-green-400">
                <span className="font-bold">Monnaie à rendre :</span>
                <span className="font-anybody font-black text-xl">{changeDue.toFixed(2)} €</span>
              </div>
            </div>

            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={onCloseCashModal}
                className="px-3 py-2 rounded-lg bg-surface border border-[#353535] text-foreground/70 hover:text-white"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={checkoutLoading || Number(cashReceived || 0) < cartTotal}
                onClick={() => onCheckout('CASH')}
                className="px-5 py-2 rounded-lg bg-green-500 text-black font-anybody font-black uppercase text-xs tracking-wider hover:bg-green-400 transition-colors disabled:opacity-40"
              >
                {checkoutLoading ? 'Encaissement...' : 'Valider Vente Cash'}
              </button>
            </div>
          </div>
        </ModalPortal>
      )}

      {payconiqModalOpen && (
        <ModalPortal onClose={onClosePayconiqModal} overlayClassName="bg-black/85 backdrop-blur-md">
          <div className="relative w-full max-w-sm max-h-[90vh] overflow-y-auto bg-[#0f0f0f] border border-[#353535] rounded-2xl p-5 space-y-4 shadow-[0_0_50px_rgba(0,0,0,0.9)] text-center">
            <div className="flex items-center justify-between border-b border-[#292929] pb-3 text-left">
              <div className="flex items-center gap-2 text-pink-400">
                <QrCode className="w-5 h-5" />
                <strong className="font-anybody font-bold uppercase text-white text-sm">
                  Paiement QR SEPA / Scan
                </strong>
              </div>
              <button onClick={onClosePayconiqModal} className="text-foreground/40 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            {sepaPayload ? (
              <div className="flex flex-col items-center justify-center p-4 bg-white rounded-xl">
                <QRCodeSVG
                  value={sepaPayload}
                  size={160}
                  level="M"
                  fgColor="#000000"
                  bgColor="#FFFFFF"
                />
                <span className="text-xs font-mono font-bold text-black mt-2">
                  Montant : {cartTotal.toFixed(2)} €
                </span>
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-secondary/15 border border-secondary/40 text-secondary text-xs font-mono flex items-center gap-2 text-left">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>
                  IBAN du club manquant ou invalide. Vérifiez les paramètres bancaires dans l&apos;administration.
                </span>
              </div>
            )}

            <p className="text-[11px] font-mono text-foreground/60 leading-tight">
              Faites scanner ce QR code depuis l&apos;application bancaire du client (rubrique virement / QR SEPA).
            </p>

            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={onClosePayconiqModal}
                className="px-3 py-2 rounded-lg bg-surface border border-[#353535] text-foreground/70 hover:text-white text-xs font-mono"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={checkoutLoading}
                onClick={() => onCheckout('PAYCONIQ')}
                className="px-5 py-2 rounded-lg bg-pink-500 text-black font-anybody font-black uppercase text-xs tracking-wider hover:bg-pink-400 transition-colors"
              >
                {checkoutLoading ? 'Validation...' : 'Paiement Reçu'}
              </button>
            </div>
          </div>
        </ModalPortal>
      )}
    </>
  );
}
