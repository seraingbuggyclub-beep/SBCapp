'use client';

import React, { useState } from 'react';
import { Coins, Pencil, Check, X, Banknote, QrCode, Wallet, FileText } from 'lucide-react';
import type { BarRegisterItem } from '@/modules/buvette/schemas/register.schema';
import type { RegisterPaymentBreakdown } from '@/modules/buvette/actions/register-validation-actions';

interface RegisterCardsGridProps {
  registers: BarRegisterItem[];
  breakdowns: Record<string, RegisterPaymentBreakdown>;
  isAdmin: boolean;
  onRename: (registerId: string, newName: string) => Promise<void>;
}

export default function RegisterCardsGrid({
  registers,
  breakdowns,
  isAdmin,
  onRename,
}: RegisterCardsGridProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');

  const handleSave = async (id: string) => {
    await onRename(id, editingName);
    setEditingId(null);
  };

  if (registers.length === 0) {
    return (
      <div className="p-6 rounded-xl bg-surface border border-[#353535] text-center text-foreground/50">
        Aucune caisse ne vous est actuellement assignée. Contactez un administrateur.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
      {registers.map((reg) => {
        const b = breakdowns[reg.id];
        return (
          <div
            key={reg.id}
            className={`p-3.5 rounded-xl bg-surface border space-y-2.5 shadow-[3px_3px_0px_#000] ${
              reg.is_admin_register ? 'border-primary/40' : 'border-[#353535]'
            }`}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-[10px] uppercase font-bold text-foreground/50">
                {reg.code}
              </span>
              {isAdmin && (
                editingId === reg.id ? (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleSave(reg.id)}
                      className="text-emerald-400 cursor-pointer"
                      title="Valider"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="text-foreground/50 cursor-pointer"
                      title="Annuler"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(reg.id);
                      setEditingName(reg.name);
                    }}
                    className="text-foreground/40 hover:text-primary cursor-pointer"
                    title="Renommer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                )
              )}
            </div>

            {editingId === reg.id ? (
              <input
                type="text"
                value={editingName}
                onChange={(e) => setEditingName(e.target.value)}
                className="w-full bg-background border border-primary/50 rounded px-2 py-1 text-white text-xs"
              />
            ) : (
              <div className="font-anybody font-bold text-sm text-white truncate">
                {reg.name}
              </div>
            )}

            <div className="flex items-center gap-1.5 text-primary font-anybody font-black text-xl">
              <Coins className="w-4 h-4 shrink-0" />
              <span>{reg.current_float.toFixed(2)} €</span>
            </div>

            {/* Ventilation des paiements */}
            <div className="pt-2 border-t border-[#353535]/70 space-y-1 text-[10px]">
              <div className="flex items-center justify-between text-green-400">
                <span className="inline-flex items-center gap-1">
                  <Banknote className="w-3 h-3" /> Espèces
                </span>
                <span className="font-bold">{(b?.cash_sales || 0).toFixed(2)} €</span>
              </div>
              <div className="flex items-center justify-between text-pink-400">
                <span className="inline-flex items-center gap-1">
                  <QrCode className="w-3 h-3" /> QR Code
                </span>
                <span className="font-bold">{(b?.payconiq_sales || 0).toFixed(2)} €</span>
              </div>
              <div className="flex items-center justify-between text-emerald-400">
                <span className="inline-flex items-center gap-1">
                  <Wallet className="w-3 h-3" /> Portefeuille
                </span>
                <span className="font-bold">{(b?.wallet_sales || 0).toFixed(2)} €</span>
              </div>
              <div className="flex items-center justify-between text-amber-300">
                <span className="inline-flex items-center gap-1">
                  <FileText className="w-3 h-3" /> Ardoise
                </span>
                <span className="font-bold">{(b?.tab_sales || 0).toFixed(2)} €</span>
              </div>
              {((b?.cash_account_movements || 0) > 0 || (b?.payconiq_account_movements || 0) > 0) && (
                <div className="pt-1 border-t border-[#353535]/40 text-[9px] text-foreground/50">
                  Rech./Ard. : +{(b?.cash_account_movements || 0).toFixed(2)} € cash / +{(b?.payconiq_account_movements || 0).toFixed(2)} € QR
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
