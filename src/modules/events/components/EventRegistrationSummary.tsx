'use client';

import React from 'react';
import { RotateCcw, Send } from 'lucide-react';
import type { SelectedCategoryItem, SelectedMealItem } from '@/types/models';

interface EventRegistrationSummaryProps {
  selectedCategories: SelectedCategoryItem[];
  selectedMeals: SelectedMealItem[];
  total: number;
  editingRegistrationId: string | null;
  loading: boolean;
  success: boolean;
}

export default function EventRegistrationSummary({
  selectedCategories,
  selectedMeals,
  total,
  editingRegistrationId,
  loading: regLoading,
  success: regSuccess,
}: EventRegistrationSummaryProps) {
  return (
    <div className="lg:col-span-4 p-6 bg-surface-dim flex flex-col justify-between space-y-6">
      <div className="space-y-4">
        <h4 className="font-anybody font-black text-xs uppercase tracking-wider text-white sport-skew border-b border-[#353535] pb-2">
          Résumé Facturation
        </h4>
        <div className="space-y-2 text-xs font-mono">
          {selectedCategories.length === 0 ? (
            <div className="text-secondary text-[11px]">Aucune catégorie cochée</div>
          ) : (
            selectedCategories.map((c) => (
              <div key={c.name} className="flex justify-between">
                <span className="text-foreground/55 truncate max-w-40">Cat. {c.name} :</span>
                <span className="text-primary font-bold">€{Number(c.fee || 0).toFixed(2)}</span>
              </div>
            ))
          )}

          {selectedMeals.map((m) => (
            <div key={m.name} className="flex justify-between">
              <span className="text-foreground/55 truncate max-w-40">
                {m.name} (x{m.quantity}) :
              </span>
              <span className="text-white font-bold">
                €{(m.quantity * m.unit_price).toFixed(2)}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-4 pt-4 border-t border-[#353535]/50">
        <div className="flex justify-between items-end">
          <span className="font-anybody font-black text-sm uppercase sport-skew text-foreground/50">
            Total
          </span>
          <span className="font-anybody font-black text-2xl uppercase sport-skew text-success">
            €{total.toFixed(2)}
          </span>
        </div>

        <button
          type="submit"
          disabled={regLoading || regSuccess || selectedCategories.length === 0}
          className="w-full premium-btn text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <span className="transform skew-x-8 flex items-center gap-1.5">
            {editingRegistrationId ? (
              <RotateCcw className="w-4 h-4" />
            ) : (
              <Send className="w-4 h-4" />
            )}
            {regLoading
              ? 'Traitement...'
              : editingRegistrationId
              ? 'Mettre à jour mon engagement'
              : 'Confirmer Inscription'}
          </span>
        </button>
      </div>
    </div>
  );
}
