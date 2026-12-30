'use client';

import React from 'react';
import { BarCategory, BarCartItem, BarItem } from '@/types/models';
import BarProductCard from '../BarProductCard';

interface BarPosCatalogueGridProps {
  categories: BarCategory[];
  selectedCategory: string;
  onSelectCategory: (categoryId: string) => void;
  items: BarItem[];
  cart: BarCartItem[];
  onAdd: (item: BarItem) => void;
  onUpdateQty: (itemId: string, delta: number) => void;
}

export default function BarPosCatalogueGrid({
  categories,
  selectedCategory,
  onSelectCategory,
  items,
  cart,
  onAdd,
  onUpdateQty,
}: BarPosCatalogueGridProps) {
  return (
    <div className="lg:col-span-7 space-y-3">
      {/* Onglets Catégories */}
      <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pb-1">
        <button
          onClick={() => onSelectCategory('all')}
          className={`min-h-[44px] px-3 py-2 rounded-lg font-anybody font-bold text-xs uppercase tracking-wider transition-all sport-skew inline-flex items-center justify-center cursor-pointer ${
            selectedCategory === 'all'
              ? 'bg-primary text-black shadow-[2px_2px_0px_#000]'
              : 'bg-surface border border-[#353535] text-foreground/70 hover:text-white'
          }`}
        >
          <span className="transform skew-x-8">Tous les articles</span>
        </button>

        {categories.map((cat) => (
          <button
            key={cat.id}
            onClick={() => onSelectCategory(cat.id)}
            className={`min-h-[44px] px-3 py-2 rounded-lg font-anybody font-bold text-xs uppercase tracking-wider transition-all sport-skew inline-flex items-center justify-center cursor-pointer ${
              selectedCategory === cat.id
                ? 'bg-primary text-black shadow-[2px_2px_0px_#000]'
                : 'bg-surface border border-[#353535] text-foreground/70 hover:text-white'
            }`}
          >
            <span className="transform skew-x-8">{cat.name}</span>
          </button>
        ))}
      </div>

      {/* Grille des Touches Articles Tactiles */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 max-h-[620px] overflow-y-auto pr-1">
        {items.map((item) => {
          const cartQty = cart.find((l) => l.item.id === item.id)?.quantity ?? 0;
          return (
            <BarProductCard
              key={item.id}
              item={item}
              cartQty={cartQty}
              onAdd={onAdd}
              onUpdateQty={onUpdateQty}
            />
          );
        })}
      </div>
    </div>
  );
}
