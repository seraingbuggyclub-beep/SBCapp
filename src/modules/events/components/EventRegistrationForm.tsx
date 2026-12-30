'use client';

import React from 'react';
import {
  ArrowLeft,
  AlertTriangle,
  CheckCircle2,
  Trophy,
  Check,
  Utensils,
  Minus,
  Plus,
  RotateCcw,
  Send,
} from 'lucide-react';
import type { ClubEvent, MealOptionItem, SelectedCategoryItem, SelectedMealItem } from '@/types/models';

interface EventRegistrationFormProps {
  selectedEvent: ClubEvent;
  editingRegistrationId: string | null;
  selectedCategories: SelectedCategoryItem[];
  mealQuantities: Record<string, number>;
  transponderId: string;
  loading: boolean;
  success: boolean;
  error: string;
  onTransponderChange: (value: string) => void;
  onReset: () => void;
  onToggleCategory: (item: SelectedCategoryItem) => void;
  onUpdateMealQuantity: (mealName: string, delta: number) => void;
  getEventCategories: (event: ClubEvent) => SelectedCategoryItem[];
  getEventMeals: (event: ClubEvent) => MealOptionItem[];
  getSelectedMealsArray: () => SelectedMealItem[];
  calculateTotal: () => number;
  onSubmit: (e: React.FormEvent) => void;
}

export default function EventRegistrationForm({
  selectedEvent,
  editingRegistrationId,
  selectedCategories,
  mealQuantities,
  transponderId,
  loading: regLoading,
  success: regSuccess,
  error: regError,
  onTransponderChange,
  onReset,
  onToggleCategory,
  onUpdateMealQuantity,
  getEventCategories,
  getEventMeals,
  getSelectedMealsArray,
  calculateTotal,
  onSubmit,
}: EventRegistrationFormProps) {
  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={onReset}
        className="inline-flex items-center gap-2 text-xs font-mono text-foreground/60 hover:text-primary transition-colors cursor-pointer group py-1"
      >
        <ArrowLeft className="w-4 h-4 transition-transform group-hover:-translate-x-1" />
        <span>← Retour aux événements</span>
      </button>

      <div className="premium-card rounded-lg overflow-hidden border border-primary/30">
        <div className="bg-primary/10 border-b border-[#353535] p-5 flex justify-between items-center">
          <div>
            <span
              className={`text-white text-[9px] font-bold px-2 py-0.5 uppercase tracking-wider rounded ${
                editingRegistrationId ? 'bg-blue-600' : 'bg-racing-red'
              }`}
            >
              {editingRegistrationId ? "Modification d'engagement" : 'Formulaire Officiel'}
            </span>
            <h3 className="font-anybody font-black text-lg text-white uppercase sport-skew mt-1">
              {editingRegistrationId ? 'Mise à jour :' : 'Inscription :'} {selectedEvent.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onReset}
            className="text-xs text-foreground/50 hover:text-primary font-mono uppercase cursor-pointer transition-colors"
          >
            Annuler
          </button>
        </div>

        <form
          onSubmit={onSubmit}
          className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[#353535]"
        >
          {/* Colonne gauche : Catégories et options */}
          <div className="lg:col-span-8 p-6 space-y-6">
            {regError && (
              <div className="p-3 rounded bg-secondary/10 border border-secondary/20 text-secondary text-xs font-mono flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{regError}</span>
              </div>
            )}

            {regSuccess && (
              <div className="p-3 rounded bg-success/15 border border-success/30 text-success text-xs font-mono flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {editingRegistrationId
                    ? 'Engagement mis à jour avec succès !'
                    : 'Inscription validée ! Préparation du départ...'}
                </span>
              </div>
            )}

            {/* 1. Catégories de Course (Multi-Select) */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <h4 className="font-anybody font-black text-xs uppercase tracking-wider text-white sport-skew flex items-center gap-2">
                  <Trophy className="w-3.5 h-3.5 text-primary" />
                  1. Catégories de Course (Choix multiple)
                </h4>
                <span className="text-[10px] font-mono text-primary font-bold">
                  {selectedCategories.length} sélectionnée(s)
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {getEventCategories(selectedEvent).map((item) => {
                  const isSelected = selectedCategories.some((c) => c.name === item.name);
                  return (
                    <button
                      key={item.name}
                      type="button"
                      onClick={() => onToggleCategory(item)}
                      className={`p-4 border text-left rounded flex flex-col justify-between transition-all cursor-pointer relative ${
                        isSelected
                          ? 'border-primary bg-primary/10 text-primary shadow-[inset_0_0_15px_rgba(255,110,0,0.15)] ring-1 ring-primary'
                          : 'border-[#353535] bg-surface hover:bg-surface-high text-foreground'
                      }`}
                    >
                      <div className="flex items-center justify-between w-full">
                        <span className="text-[9px] font-mono uppercase text-foreground/45">
                          {item.type || 'Course'}
                        </span>
                        <span
                          className={`w-4 h-4 rounded flex items-center justify-center text-[10px] border ${
                            isSelected
                              ? 'bg-primary border-primary text-black'
                              : 'border-[#353535] bg-background'
                          }`}
                        >
                          {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                        </span>
                      </div>

                      <span className="font-anybody font-black text-sm uppercase sport-skew text-white mt-2">
                        {item.name}
                      </span>

                      <div className="flex items-center justify-between mt-2 pt-2 border-t border-[#353535]/40">
                        <span className="text-xs font-mono font-bold text-primary">
                          €{Number(item.fee || 0).toFixed(2)}
                        </span>
                        <span className="text-[9px] font-mono text-foreground/50">
                          {isSelected ? 'Cochée' : 'Cliquer pour ajouter'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {selectedCategories.length === 0 && (
                <p className="text-[10px] text-secondary font-mono mt-2 flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3 shrink-0" />
                  <span>Coche au moins une catégorie pour t&apos;inscrire !</span>
                </p>
              )}
            </div>

            {/* 2. Repas & Télémétrie */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              {/* Restauration avec compteur */}
              <div>
                <h4 className="font-anybody font-black text-xs uppercase tracking-wider text-white sport-skew mb-3 flex items-center gap-1.5">
                  <Utensils className="w-3.5 h-3.5 text-primary" />
                  2. Repas &amp; Restauration (Quantité 0 à 10)
                </h4>
                <div className="space-y-2.5">
                  {getEventMeals(selectedEvent).map((meal) => {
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

              {/* Transpondeur */}
              <div>
                <h4 className="font-anybody font-black text-xs uppercase tracking-wider text-white sport-skew mb-3">
                  3. Matériel Télémétrie
                </h4>
                <div className="p-4 bg-surface border border-[#353535] rounded space-y-3">
                  <label className="block text-[10px] font-mono uppercase tracking-wider text-foreground/50">
                    N° Transpondeur (AMB/MyLaps)
                  </label>
                  <input
                    spellCheck={false}
                    type="text"
                    value={transponderId}
                    onChange={(e) => onTransponderChange(e.target.value)}
                    placeholder="#1234567"
                    className="w-full bg-background border border-[#353535] rounded px-3 py-2 text-sm text-white focus:outline-none focus:border-primary font-mono"
                  />
                  <p className="text-[9px] text-foreground/45 font-mono leading-tight">
                    Laissez vide si vous n&apos;avez pas de transpondeur personnel (location possible sur place).
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Colonne droite : Résumé Facturation */}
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

                {getSelectedMealsArray().map((m) => (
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
                  €{calculateTotal().toFixed(2)}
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
        </form>
      </div>
    </div>
  );
}
