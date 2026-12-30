'use client';

import React from 'react';
import { Utensils, Minus, Plus } from 'lucide-react';
import type { MealOptionItem } from '@/types/models';

interface EventRegistrationMealsProps {
  meals: MealOptionItem[];
  mealQuantities: Record<string, number>;
  onUpdateMealQuantity: (mealName: string, delta: number) => void;
}

export default function EventRegistrationMeals({
  meals,
  mealQuantities,
  onUpdateMealQuantity,
}: EventRegistrationMealsProps) {
  return (
    <div>
      <h4 className="font-anybody font-black text-xs uppercase tracking-wider text-white sport-skew mb-3 flex items-center gap-1.5">
        <Utensils className="w-3.5 h-3.5 text-primary" />
        2. Repas &amp; Restauration (Quantité 0 à 10)
      </h4>
      <div className="space-y-2.5">
        {meals.map((meal) => {
          const qty = mealQuantities[meal.name] || 0;
          return (
            <div
              key={meal.name}
              className={`flex items-center justify-between p-3 rounded border transition-all ${
                qty > 0
                  ? 'border-primary/60 bg-primary/5 shadow-[inset_0_0_10px_rgba(255,110,0,0.08)]'
                  : 'border-[#353535] bg-surface hover:bg-surface-high'
              }`}
            >
              <div className="space-y-0.5 pr-2">
                <div className="text-xs font-bold text-white flex items-center gap-1.5 flex-wrap">
                  <span>{meal.name}</span>
                  <span className="text-primary font-mono text-[11px] font-bold">
                    €{Number(meal.price).toFixed(2)}/u
                  </span>
                </div>
                {meal.desc && (
                  <div className="text-[10px] text-foreground/50">{meal.desc}</div>
                )}
                {qty > 0 && (
                  <div className="text-[10px] text-success font-mono font-bold">
                    Total : €{(qty * Number(meal.price)).toFixed(2)}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-1.5 bg-surface-dim border border-[#353535] rounded p-1 shrink-0">
                <button
                  type="button"
                  onClick={() => onUpdateMealQuantity(meal.name, -1)}
                  disabled={qty <= 0}
                  className="w-7 h-7 flex items-center justify-center rounded bg-surface hover:bg-surface-high border border-[#353535] text-white disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer text-xs font-bold active:scale-95 transition-all"
                >
                  <Minus className="w-3 h-3" />
                </button>
                <span className="w-6 text-center font-mono font-bold text-xs text-white">
                  {qty}
                </span>
                <button
                  type="button"
                  onClick={() => onUpdateMealQuantity(meal.name, 1)}
                  disabled={qty >= 10}
                  className="w-7 h-7 flex items-center justify-center rounded bg-surface hover:bg-surface-high border border-[#353535] text-primary hover:text-white disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer text-xs font-bold active:scale-95 transition-all"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
