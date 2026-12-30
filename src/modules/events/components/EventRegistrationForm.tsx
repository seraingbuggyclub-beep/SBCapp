'use client';

import React from 'react';
import { ArrowLeft, AlertTriangle, CheckCircle2, Trophy, Check } from 'lucide-react';
import EventRegistrationMeals from '@/modules/events/components/EventRegistrationMeals';
import EventRegistrationSummary from '@/modules/events/components/EventRegistrationSummary';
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
              <EventRegistrationMeals
                meals={getEventMeals(selectedEvent)}
                mealQuantities={mealQuantities}
                onUpdateMealQuantity={onUpdateMealQuantity}
              />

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

          <EventRegistrationSummary
            selectedCategories={selectedCategories}
            selectedMeals={getSelectedMealsArray()}
            total={calculateTotal()}
            editingRegistrationId={editingRegistrationId}
            loading={regLoading}
            success={regSuccess}
          />
        </form>
      </div>
    </div>
  );
}
