'use client';

import React from 'react';
import { Edit2, Trash2 } from 'lucide-react';
import { BarItem } from '@/types/models';

interface BarStockMobileCardProps {
  item: BarItem;
  isDeleting: boolean;
  onEdit: (item: BarItem) => void;
  onDelete: (id: string, name: string) => void;
}

export default function BarStockMobileCard({
  item,
  isDeleting,
  onEdit,
  onDelete,
}: BarStockMobileCardProps) {
  const isAlert = item.stock_quantity <= item.alert_threshold;

  return (
    <article className="bg-surface rounded-xl border border-[#353535] p-4 space-y-3 font-mono text-xs min-w-0">
      {/* En-tête : Nom, catégorie, prix de vente */}
      <div className="flex items-start justify-between gap-2 min-w-0">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="font-bold text-white font-sans text-sm break-words">
            {item.name}
          </div>
          <span className="inline-block px-2 py-0.5 rounded bg-background border border-[#353535] text-foreground/65 text-[10px]">
            {item.category?.name || 'Général'}
          </span>
        </div>
        <span className="font-bold text-primary text-sm whitespace-nowrap shrink-0">
          {item.selling_price.toFixed(2)} €
        </span>
      </div>

      {/* Détails : Prix d'achat, Stock actuel, Seuil */}
      <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#353535]/60 text-[11px]">
        <div className="min-w-0">
          <span className="text-[9px] uppercase text-foreground/45 block">Achat</span>
          <span className="text-foreground/75 whitespace-nowrap">
            {item.cost_price.toFixed(2)} €
          </span>
        </div>
        <div className="min-w-0 text-center">
          <span className="text-[9px] uppercase text-foreground/45 block">Stock</span>
          <span
            className={`inline-block mt-0.5 px-2 py-0.5 rounded text-[10px] font-bold ${
              isAlert
                ? 'bg-secondary/15 text-secondary border border-secondary/30 animate-pulse'
                : 'bg-green-500/15 text-green-400 border border-green-500/30'
            }`}
          >
            {item.stock_quantity}
          </span>
        </div>
        <div className="min-w-0 text-right">
          <span className="text-[9px] uppercase text-foreground/45 block">Seuil</span>
          <span className="text-foreground/60">{item.alert_threshold}</span>
        </div>
      </div>

      {/* Actions */}
      <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#353535]/60">
        <button
          type="button"
          onClick={() => onEdit(item)}
          className="min-h-[40px] px-3 py-2 rounded-lg bg-background hover:bg-surface-high border border-[#353535] text-foreground/80 hover:text-white inline-flex items-center gap-1.5 cursor-pointer text-[11px] font-bold"
        >
          <Edit2 className="w-3.5 h-3.5 shrink-0" />
          <span>Modifier</span>
        </button>
        <button
          type="button"
          onClick={() => onDelete(item.id, item.name)}
          disabled={isDeleting}
          className="min-h-[40px] min-w-[40px] px-2.5 py-2 rounded-lg bg-background hover:bg-red-950/40 border border-[#353535] hover:border-red-500/40 text-foreground/65 hover:text-red-400 inline-flex items-center justify-center cursor-pointer disabled:opacity-50"
          title="Supprimer l'article"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
    </article>
  );
}
