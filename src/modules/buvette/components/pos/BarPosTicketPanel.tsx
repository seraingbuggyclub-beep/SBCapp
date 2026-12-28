'use client';

import React from 'react';
import { Banknote, FileText, Minus, Plus, QrCode, Trash2, Wallet } from 'lucide-react';
import { BarCartItem, BarPaymentMethod, MemberBalanceItem } from '@/types/models';
import { computeNetBarBalance, formatNetBarBalance } from '../../utils/balance';
import BarPosBuyerSelector from './BarPosBuyerSelector';

interface BarPosTicketPanelProps {
  cart: BarCartItem[];
  cartTotal: number;
  checkoutLoading: boolean;
  membersList: MemberBalanceItem[];
  selectedBuyer: MemberBalanceItem | null;
  onSelectBuyer: (member: MemberBalanceItem | null, notify?: boolean) => void;
  onUpdateQty: (itemId: string, delta: number) => void;
  onClearCart: () => void;
  onOpenScanner: () => void;
  onOpenQuickTopUp: () => void;
  onOpenCashModal: () => void;
  onOpenPayconiqModal: () => void;
  onCheckout: (method: BarPaymentMethod) => void;
}

export default function BarPosTicketPanel({
  cart,
  cartTotal,
  checkoutLoading,
  membersList,
  selectedBuyer,
  onSelectBuyer,
  onUpdateQty,
  onClearCart,
  onOpenScanner,
  onOpenQuickTopUp,
  onOpenCashModal,
  onOpenPayconiqModal,
  onCheckout,
}: BarPosTicketPanelProps) {
  const selectedNet = selectedBuyer
    ? computeNetBarBalance(selectedBuyer.wallet_balance, selectedBuyer.tab_balance)
    : 0;

  return (
    <div className="lg:col-span-5 bg-surface border border-[#353535] rounded-2xl p-4 space-y-4 shadow-[4px_4px_0px_#000]">
      {/* Header Ticket + Sélection Membre */}
      <div className="space-y-3 pb-3 border-b border-[#353535]">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-primary" />
            <h3 className="font-anybody font-black text-sm uppercase text-white sport-skew">
              Ticket de Caisse
            </h3>
          </div>

          {cart.length > 0 && (
            <button
              onClick={onClearCart}
              className="text-[10px] font-mono text-foreground/40 hover:text-secondary flex items-center gap-1 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
              <span>Vider</span>
            </button>
          )}
        </div>

        <BarPosBuyerSelector
          membersList={membersList}
          selectedBuyer={selectedBuyer}
          onSelectBuyer={onSelectBuyer}
          onOpenScanner={onOpenScanner}
          onOpenQuickTopUp={onOpenQuickTopUp}
        />
      </div>

      {/* Lignes du panier */}
      <div className="space-y-2 max-h-56 overflow-y-auto font-mono text-xs pr-1">
        {cart.length === 0 ? (
          <div className="py-8 text-center text-foreground/30 text-xs">
            Aucun article dans le ticket. Touchez les articles à gauche pour composer la commande.
          </div>
        ) : (
          cart.map((line) => (
            <div
              key={line.item.id}
              className="p-2 rounded-lg bg-surface-dim border border-[#353535]/60 flex items-center justify-between gap-2"
            >
              <div className="flex-1 min-w-0">
                <span className="font-bold text-white block truncate">{line.item.name}</span>
                <span className="text-[10px] text-foreground/50">
                  {line.item.selling_price.toFixed(2)} € unitaire
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => onUpdateQty(line.item.id, -1)}
                  className="w-6 h-6 rounded bg-background hover:bg-surface border border-[#353535] text-white flex items-center justify-center cursor-pointer"
                >
                  <Minus className="w-3 h-3" />
                </button>
                <span className="w-6 text-center font-bold text-white">{line.quantity}</span>
                <button
                  onClick={() => onUpdateQty(line.item.id, 1)}
                  className="w-6 h-6 rounded bg-background hover:bg-surface border border-[#353535] text-white flex items-center justify-center cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>

              <span className="font-bold text-primary text-right w-16">
                {(line.item.selling_price * line.quantity).toFixed(2)} €
              </span>
            </div>
          ))
        )}
      </div>

      {/* Total TTC */}
      <div className="p-3.5 rounded-xl bg-surface-dim border border-[#353535] flex items-center justify-between">
        <span className="font-anybody font-bold text-sm uppercase text-foreground/70">
          Total à Encaisser :
        </span>
        <span className="font-anybody font-black text-2xl text-primary sport-skew">
          {cartTotal.toFixed(2)} €
        </span>
      </div>

      {/* Boutons d'encaissement multi-modes */}
      <div className="space-y-2 pt-2 border-t border-[#353535]">
        <p className="text-[10px] font-mono text-amber-300/90 leading-snug bg-amber-500/10 border border-amber-500/25 rounded-lg px-2.5 py-1.5">
          Privilégiez l&apos;ardoise sur la journée puis un seul règlement global pour limiter les petites entrées bancaires.
        </p>
        <span className="text-[10px] font-mono text-foreground/45 uppercase block">
          Sélectionnez le mode de règlement :
        </span>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={cart.length === 0 || checkoutLoading}
            onClick={onOpenCashModal}
            className="p-3 rounded-xl bg-surface hover:bg-surface-high border border-[#353535] hover:border-green-500 text-left transition-all cursor-pointer flex flex-col justify-between gap-1 group disabled:opacity-40"
          >
            <div className="flex items-center justify-between text-green-400">
              <Banknote className="w-4 h-4" />
              <span className="text-[10px] font-mono uppercase">Espèces</span>
            </div>
            <span className="font-anybody font-bold text-xs text-white group-hover:text-green-400 transition-colors">
              Cash (+ Rendu)
            </span>
          </button>

          <button
            type="button"
            disabled={cart.length === 0 || checkoutLoading}
            onClick={onOpenPayconiqModal}
            className="p-3 rounded-xl bg-surface hover:bg-surface-high border border-[#353535] hover:border-pink-500 text-left transition-all cursor-pointer flex flex-col justify-between gap-1 group disabled:opacity-40"
          >
            <div className="flex items-center justify-between text-pink-400">
              <QrCode className="w-4 h-4" />
              <span className="text-[10px] font-mono uppercase">Scan</span>
            </div>
            <span className="font-anybody font-bold text-xs text-white group-hover:text-pink-400 transition-colors">
              Payconiq / QR
            </span>
          </button>

          <button
            type="button"
            disabled={
              cart.length === 0 ||
              checkoutLoading ||
              !selectedBuyer ||
              selectedBuyer.wallet_balance < cartTotal
            }
            onClick={() => onCheckout('WALLET')}
            className="p-3 rounded-xl bg-surface hover:bg-surface-high border border-[#353535] hover:border-emerald-500/60 text-left transition-all cursor-pointer flex flex-col justify-between gap-1 group disabled:opacity-30"
            title={!selectedBuyer ? 'Nécessite de scanner un membre' : ''}
          >
            <div className="flex items-center justify-between text-emerald-400">
              <Wallet className="w-4 h-4" />
              <span className="text-[10px] font-mono font-bold">
                {selectedBuyer && selectedNet > 0 ? formatNetBarBalance(selectedNet) : 'Solde'}
              </span>
            </div>
            <span className="font-anybody font-bold text-xs text-white group-hover:text-emerald-300 transition-colors">
              Portefeuille SBC
            </span>
          </button>

          <button
            type="button"
            disabled={cart.length === 0 || checkoutLoading || !selectedBuyer}
            onClick={() => onCheckout('TAB')}
            className="p-3 rounded-xl bg-surface hover:bg-surface-high border border-[#353535] hover:border-amber-400/60 text-left transition-all cursor-pointer flex flex-col justify-between gap-1 group disabled:opacity-30"
            title={!selectedBuyer ? 'Nécessite de scanner un membre' : ''}
          >
            <div className="flex items-center justify-between text-amber-300">
              <FileText className="w-4 h-4" />
              <span className="text-[10px] font-mono font-bold">
                {selectedBuyer && selectedNet < 0 ? formatNetBarBalance(selectedNet) : 'Ardoise'}
              </span>
            </div>
            <span className="font-anybody font-bold text-xs text-white group-hover:text-amber-300 transition-colors">
              Mettre sur Ardoise
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
