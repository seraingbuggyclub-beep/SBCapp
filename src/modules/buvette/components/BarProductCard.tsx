'use client';

import React from 'react';
import { Minus, Plus } from 'lucide-react';
import { BarItem } from '@/types/models';
import BarItemVisual from './BarItemVisual';

interface BarProductCardProps {
  item: BarItem;
  cartQty: number;
  onAdd: (item: BarItem) => void;
  onUpdateQty: (itemId: string, delta: number) => void;
}

export default function BarProductCard({
  item,
  cartQty,
  onAdd,
  onUpdateQty,
}: BarProductCardProps) {
  const remainingStock = Math.max(0, item.stock_quantity - cartQty);
  const isOutOfStock = remainingStock <= 0;
  const isLowStock = remainingStock >= 1 && remainingStock <= 5;
  const isCompletelyEmpty = item.stock_quantity <= 0;

  return (
    <div
      onClick={() => !isOutOfStock && onAdd(item)}
      className={`p-2.5 rounded-2xl border flex flex-col justify-between min-h-[168px] transition-all select-none relative group ${
        isCompletelyEmpty
          ? 'bg-surface/30 border-[#353535]/50 opacity-45 grayscale cursor-not-allowed'
          : isOutOfStock && cartQty === 0
          ? 'bg-surface/30 border-[#353535]/50 opacity-45 grayscale cursor-not-allowed'
          : cartQty > 0
          ? 'bg-primary/10 border-primary shadow-[0_0_20px_rgba(255,110,0,0.18)] ring-1 ring-primary/50 cursor-pointer'
          : 'bg-surface hover:bg-surface-high border-[#353535] hover:border-primary/60 cursor-pointer active:scale-[0.98]'
      }`}
    >
      {/* Visuel + Infos Produit */}
      <div className="space-y-1.5 w-full">
        <div className={isOutOfStock && cartQty === 0 ? 'grayscale' : ''}>
          <BarItemVisual name={item.name} imageUrl={item.image_url} />
        </div>

        <span className="font-sans font-semibold text-[11px] text-foreground/85 leading-tight block truncate group-hover:text-white transition-colors">
          {item.name}
        </span>

        <div className="flex items-center justify-between gap-1.5">
          <span className="font-mono text-sm font-bold text-primary">
            {item.selling_price.toFixed(2)} €
          </span>

          {isOutOfStock ? (
            <span className="px-1.5 py-0.5 rounded bg-secondary/20 border border-secondary/40 text-secondary font-mono font-bold text-[9px] uppercase tracking-wider">
              RUPTURE
            </span>
          ) : isLowStock ? (
            <span className="font-mono font-bold text-[10px] text-amber-400">
              Reste : {remainingStock}
            </span>
          ) : (
            <span className="font-mono text-[10px] text-foreground/50">
              Stock : {remainingStock}
            </span>
          )}
        </div>
      </div>

      {/* Contrôle tactile */}
      <div className="mt-2.5 pt-2 border-t border-[#353535]/60 font-mono">
        {cartQty > 0 ? (
          <div className="flex items-center justify-between gap-1.5 w-full">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onUpdateQty(item.id, -1);
              }}
              aria-label={`Retirer un ${item.name}`}
              className="w-8 h-8 rounded-lg bg-surface-dim hover:bg-surface border border-[#353535] text-white flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
            >
              <Minus className="w-4 h-4" />
            </button>

            <span className="font-bold text-sm text-primary px-2">
              {cartQty}
            </span>

            <button
              type="button"
              disabled={isOutOfStock}
              onClick={(e) => {
                e.stopPropagation();
                if (!isOutOfStock) onUpdateQty(item.id, 1);
              }}
              aria-label={`Ajouter un ${item.name}`}
              className="w-8 h-8 rounded-lg bg-primary text-black font-bold flex items-center justify-center active:scale-95 transition-transform cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={isOutOfStock}
            onClick={(e) => {
              e.stopPropagation();
              if (!isOutOfStock) onAdd(item);
            }}
            className={`w-full h-8 rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 transition-colors ${
              isOutOfStock
                ? 'bg-surface-dim border border-[#353535]/50 text-foreground/40 cursor-not-allowed'
                : 'bg-primary/15 hover:bg-primary border border-primary/40 text-primary hover:text-black cursor-pointer'
            }`}
          >
            {isOutOfStock ? (
              <span>ÉPUISÉ</span>
            ) : (
              <>
                <Plus className="w-3.5 h-3.5" />
                <span>Ajouter</span>
              </>
            )}
          </button>
        )}
      </div>
    </div>
  );
}
