'use client';

import React, { useState } from 'react';
import dynamic from 'next/dynamic';
import { AlertCircle, CheckCircle2, Coins, Lock, Wallet } from 'lucide-react';
import BarCashRegisterCloseModal from './BarCashRegisterCloseModal';
import BarCashRegisterOpenModal from './BarCashRegisterOpenModal';
import BarPosQuickTopUpModal from './BarPosQuickTopUpModal';
import BarPosCatalogueGrid from './pos/BarPosCatalogueGrid';
import BarPosTicketPanel from './pos/BarPosTicketPanel';
import BarPosPaymentModals from './pos/BarPosPaymentModals';
import { useBarPosCart } from './pos/useBarPosCart';

const BarQrScannerModal = dynamic(() => import('./BarQrScannerModal'), {
  ssr: false,
});

export default function BarPosTerminal() {
  const pos = useBarPosCart();

  const [openRegisterModalOpen, setOpenRegisterModalOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [closeRegisterOpen, setCloseRegisterOpen] = useState(false);
  const [quickTopUpOpen, setQuickTopUpOpen] = useState(false);
  const [cashModalOpen, setCashModalOpen] = useState(false);
  const [payconiqModalOpen, setPayconiqModalOpen] = useState(false);

  if (pos.loading) {
    return (
      <div className="py-16 flex flex-col items-center justify-center gap-3 text-foreground/50 font-mono text-xs">
        <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        <span>Chargement du terminal POS Buvette SBC...</span>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Top Bar Session Info */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-surface p-3.5 rounded-xl border border-[#353535]">
        <div className="flex flex-wrap items-center gap-2.5 font-mono text-xs">
          {pos.isAdminUser && pos.registers.length > 1 ? (
            <select
              value={pos.activeRegisterId || ''}
              onChange={(e) => pos.switchRegister(e.target.value)}
              className="bg-background border border-primary/40 rounded-lg px-2.5 py-1 text-white font-bold text-xs focus:outline-none focus:border-primary cursor-pointer"
            >
              {pos.registers.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          ) : pos.activeRegister ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-primary/15 border border-primary/35 text-primary font-bold text-[11px]">
              <Coins className="w-3.5 h-3.5" />
              {pos.activeRegister.name}
            </span>
          ) : null}

          {pos.session ? (
            <>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-green-500/15 border border-green-500/30 text-green-400 font-bold uppercase tracking-wider text-[10px]">
                <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
                Session Espèces Active
              </span>
              <span className="text-foreground/70">
                Fond : <strong className="text-white">{pos.session.opening_cash.toFixed(2)} €</strong>
              </span>
            </>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-500/15 border border-blue-500/30 text-blue-400 font-bold uppercase tracking-wider text-[10px]">
              <Wallet className="w-3 h-3" />
              Débit Compte / Dématérialisé
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {pos.session ? (
            <button
              onClick={() => setCloseRegisterOpen(true)}
              title="Bilan espèces de fin de session"
              className="px-3.5 py-1.5 rounded-lg bg-secondary/15 hover:bg-secondary/30 border border-secondary/40 text-secondary text-xs font-mono font-bold uppercase tracking-wider flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Clôture fin de journée</span>
            </button>
          ) : (
            <button
              onClick={() => setOpenRegisterModalOpen(true)}
              className="px-3.5 py-1.5 rounded-lg bg-surface-high hover:bg-surface-dim border border-[#353535] hover:border-primary text-foreground/80 hover:text-white text-xs font-mono font-bold uppercase tracking-wider flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <Coins className="w-3.5 h-3.5 text-primary" />
              <span>Préparer / Ouvrir le fond de caisse</span>
            </button>
          )}
        </div>
      </div>

      {/* Bandeau conseil ardoise */}
      <div className="p-2.5 px-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 font-mono text-[11px] flex items-center gap-2">
        <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
        <span>
          <strong>Conseil :</strong> invitez les membres à mettre leurs consommations sur l&apos;ardoise toute la journée et à régler leur compte en une seule fois pour éviter de multiplier les entrées bancaires.
        </span>
      </div>

      {/* Notifications */}
      {pos.msg && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-mono flex items-center justify-between animate-fade-in ${
            pos.msg.type === 'success'
              ? 'bg-primary/10 border-primary/30 text-primary'
              : 'bg-secondary/15 border-secondary/40 text-secondary'
          }`}
        >
          <div className="flex items-center gap-2">
            {pos.msg.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{pos.msg.text}</span>
          </div>
          <button onClick={() => pos.setMsg(null)} className="text-foreground/40 hover:text-white">
            ×
          </button>
        </div>
      )}

      {/* Grille Principale POS */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <BarPosCatalogueGrid
          categories={pos.categories}
          selectedCategory={pos.selectedCategory}
          onSelectCategory={pos.setSelectedCategory}
          items={pos.filteredItems}
          cart={pos.cart}
          onAdd={pos.addToCart}
          onUpdateQty={pos.updateQuantity}
        />

        <BarPosTicketPanel
          cart={pos.cart}
          cartTotal={pos.cartTotal}
          checkoutLoading={pos.checkoutLoading}
          membersList={pos.membersList}
          selectedBuyer={pos.selectedBuyer}
          onSelectBuyer={(member, notify) => {
            pos.setSelectedBuyer(member);
            if (notify && member) {
              pos.setMsg({
                text: `Pilote sélectionné : ${member.first_name} ${member.last_name}`,
                type: 'success',
              });
            }
          }}
          onUpdateQty={pos.updateQuantity}
          onClearCart={pos.clearCart}
          onOpenScanner={() => setScannerOpen(true)}
          onOpenQuickTopUp={() => setQuickTopUpOpen(true)}
          onOpenCashModal={() => {
            pos.setCashReceived(pos.cartTotal.toString());
            setCashModalOpen(true);
          }}
          onOpenPayconiqModal={() => setPayconiqModalOpen(true)}
          onCheckout={(method) => pos.handleCheckout(method)}
        />
      </div>

      <BarPosPaymentModals
        cashModalOpen={cashModalOpen}
        onCloseCashModal={() => setCashModalOpen(false)}
        payconiqModalOpen={payconiqModalOpen}
        onClosePayconiqModal={() => setPayconiqModalOpen(false)}
        cartTotal={pos.cartTotal}
        cashReceived={pos.cashReceived}
        onChangeCashReceived={pos.setCashReceived}
        changeDue={pos.changeDue}
        checkoutLoading={pos.checkoutLoading}
        onCheckout={(method) =>
          pos.handleCheckout(method, () => {
            setCashModalOpen(false);
            setPayconiqModalOpen(false);
          })
        }
      />

      {quickTopUpOpen && pos.selectedBuyer && (
        <BarPosQuickTopUpModal
          member={pos.selectedBuyer}
          sessionOpen={Boolean(pos.session)}
          onClose={() => setQuickTopUpOpen(false)}
          onSuccess={async (message) => {
            pos.setMsg({ text: message, type: 'success' });
            await pos.loadPosData();
          }}
        />
      )}

      {scannerOpen && (
        <BarQrScannerModal
          isOpen={scannerOpen}
          onClose={() => setScannerOpen(false)}
          onMemberSelected={(member) => {
            pos.setSelectedBuyer(member);
            pos.setMsg({
              text: `Membre identifié : ${member.first_name} ${member.last_name}`,
              type: 'success',
            });
          }}
        />
      )}

      {openRegisterModalOpen && (
        <BarCashRegisterOpenModal
          isOpen={openRegisterModalOpen}
          registerId={pos.activeRegisterId}
          onClose={() => setOpenRegisterModalOpen(false)}
          onSessionOpened={(newSession) => {
            pos.setSession(newSession);
            pos.loadPosData();
            pos.setMsg({
              text: `Session espèces activée avec ${newSession.opening_cash.toFixed(2)} € de fond de caisse !`,
              type: 'success',
            });
          }}
        />
      )}

      {pos.session && (
        <BarCashRegisterCloseModal
          session={pos.session}
          isOpen={closeRegisterOpen}
          onClose={() => setCloseRegisterOpen(false)}
          onSessionClosed={() => {
            pos.setSession(null);
            pos.loadPosData();
          }}
        />
      )}
    </div>
  );
}
