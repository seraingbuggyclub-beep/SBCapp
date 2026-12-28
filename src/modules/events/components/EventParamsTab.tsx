'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { Trophy, Utensils, Plus, Trash2, Save, RefreshCw, ArrowUp, ArrowDown } from 'lucide-react';
import {
  getRaceCategoryParams,
  getMealOptionParams,
  upsertRaceCategoryParam,
  deleteRaceCategoryParam,
  upsertMealOptionParam,
  deleteMealOptionParam,
} from '../params-actions';
import { reorderEventParamRows } from '../reorder-params-action';
import type { MealOptionParamRow, RaceCategoryParamRow } from '../schemas/event-params.schema';
import EventTitlesParamsSection from './EventTitlesParamsSection';

export default function EventParamsTab() {
  const [categories, setCategories] = useState<RaceCategoryParamRow[]>([]);
  const [meals, setMeals] = useState<MealOptionParamRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ text: string; type: 'ok' | 'err' } | null>(null);

  const [newCatName, setNewCatName] = useState('');
  const [newCatFee, setNewCatFee] = useState('10');
  const [newCatPower, setNewCatPower] = useState('Electric');

  const [newMealName, setNewMealName] = useState('');
  const [newMealPrice, setNewMealPrice] = useState('4.5');
  const [newMealDesc, setNewMealDesc] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    const [cRes, mRes] = await Promise.all([getRaceCategoryParams(), getMealOptionParams()]);
    setCategories(cRes.data || []);
    setMeals(mRes.data || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const notify = (text: string, type: 'ok' | 'err') => {
    setFeedback({ text, type });
    setTimeout(() => setFeedback(null), 3500);
  };

  const handleAddCat = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await upsertRaceCategoryParam({
      name: newCatName,
      default_fee: Number(newCatFee.replace(',', '.')) || 0,
      power_type: newCatPower,
      display_order: categories.length + 1,
    });
    if (!res.success) return notify(res.error || 'Erreur ajout catégorie.', 'err');
    setNewCatName('');
    notify('Catégorie ajoutée.', 'ok');
    loadAll();
  };

  const handleSaveCat = async (cat: RaceCategoryParamRow) => {
    const res = await upsertRaceCategoryParam(cat);
    if (!res.success) return notify(res.error || 'Erreur sauvegarde.', 'err');
    notify('Catégorie mise à jour.', 'ok');
    loadAll();
  };

  const handleDeleteCat = async (id: string) => {
    const res = await deleteRaceCategoryParam(id);
    if (!res.success) return notify(res.error || 'Erreur suppression.', 'err');
    notify('Catégorie supprimée.', 'ok');
    loadAll();
  };

  const handleAddMeal = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await upsertMealOptionParam({
      name: newMealName,
      default_price: Number(newMealPrice.replace(',', '.')) || 0,
      description: newMealDesc || null,
      display_order: meals.length + 1,
    });
    if (!res.success) return notify(res.error || 'Erreur ajout repas.', 'err');
    setNewMealName('');
    setNewMealDesc('');
    notify('Option repas ajoutée.', 'ok');
    loadAll();
  };

  const handleSaveMeal = async (meal: MealOptionParamRow) => {
    const res = await upsertMealOptionParam(meal);
    if (!res.success) return notify(res.error || 'Erreur sauvegarde.', 'err');
    notify('Option repas mise à jour.', 'ok');
    loadAll();
  };

  const handleDeleteMeal = async (id: string) => {
    const res = await deleteMealOptionParam(id);
    if (!res.success) return notify(res.error || 'Erreur suppression.', 'err');
    notify('Option repas supprimée.', 'ok');
    loadAll();
  };

  const handleMoveCat = async (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= categories.length) return;
    const next = [...categories];
    [next[idx], next[target]] = [next[target], next[idx]];
    setCategories(next);
    const res = await reorderEventParamRows('sbc_race_categories', next.map((c) => c.id));
    if (!res.success) {
      notify(res.error || 'Erreur réorganisation.', 'err');
      loadAll();
    }
  };

  const handleMoveMeal = async (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= meals.length) return;
    const next = [...meals];
    [next[idx], next[target]] = [next[target], next[idx]];
    setMeals(next);
    const res = await reorderEventParamRows('sbc_meal_options', next.map((m) => m.id));
    if (!res.success) {
      notify(res.error || 'Erreur réorganisation.', 'err');
      loadAll();
    }
  };

  return (
    <div className="space-y-6 font-mono text-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#353535] pb-3">
        <div>
          <h2 className="font-anybody font-black text-xl uppercase text-white">
            Paramètres Courses &amp; Restauration
          </h2>
          <p className="text-foreground/50">
            Modèles pré-chargés lors de la création d&apos;un événement (les événements passés conservent leur snapshot figé).
          </p>
        </div>
        <button
          type="button"
          onClick={loadAll}
          disabled={loading}
          className="px-3 py-1.5 rounded-lg bg-surface border border-[#353535] text-foreground/80 flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Actualiser</span>
        </button>
      </div>

      {feedback && (
        <div className={`p-3 rounded-xl border ${feedback.type === 'ok' ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300' : 'bg-secondary/15 border-secondary/40 text-secondary'}`}>
          {feedback.text}
        </div>
      )}

      {/* Categories de course */}
      <div className="p-4 rounded-xl bg-surface border border-[#353535] space-y-3">
        <h3 className="font-anybody font-bold text-sm uppercase text-white flex items-center gap-2">
          <Trophy className="w-4 h-4 text-primary" />
          <span>Catégories de course ({categories.length})</span>
        </h3>

        <div className="space-y-2">
          {categories.map((cat, idx) => (
            <div key={cat.id} className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center bg-background p-2 rounded border border-[#353535]">
              <input
                className="md:col-span-5 bg-surface border border-[#353535] rounded px-2 py-1 text-white"
                value={cat.name}
                onChange={(e) => setCategories((prev) => prev.map((c, i) => (i === idx ? { ...c, name: e.target.value } : c)))}
              />
              <input
                className="md:col-span-3 bg-surface border border-[#353535] rounded px-2 py-1 text-foreground/80"
                value={cat.power_type}
                onChange={(e) => setCategories((prev) => prev.map((c, i) => (i === idx ? { ...c, power_type: e.target.value } : c)))}
              />
              <input
                type="number"
                step="0.5"
                min="0"
                className="md:col-span-2 bg-surface border border-[#353535] rounded px-2 py-1 text-right text-primary font-bold"
                value={cat.default_fee}
                onChange={(e) => setCategories((prev) => prev.map((c, i) => (i === idx ? { ...c, default_fee: Number(e.target.value) || 0 } : c)))}
              />
              <div className="md:col-span-2 flex justify-end gap-1">
                <button type="button" disabled={idx === 0} onClick={() => handleMoveCat(idx, -1)} className="p-1 rounded bg-surface border border-[#353535] text-foreground/70 hover:text-white disabled:opacity-25 cursor-pointer" title="Monter"><ArrowUp className="w-3 h-3" /></button>
                <button type="button" disabled={idx === categories.length - 1} onClick={() => handleMoveCat(idx, 1)} className="p-1 rounded bg-surface border border-[#353535] text-foreground/70 hover:text-white disabled:opacity-25 cursor-pointer" title="Descendre"><ArrowDown className="w-3 h-3" /></button>
                <button type="button" onClick={() => handleSaveCat(cat)} className="p-1.5 rounded bg-emerald-500/15 text-emerald-300 cursor-pointer" title="Enregistrer"><Save className="w-3.5 h-3.5" /></button>
                <button type="button" onClick={() => handleDeleteCat(cat.id)} className="p-1.5 rounded bg-secondary/15 text-secondary cursor-pointer" title="Supprimer"><Trash2 className="w-3.5 h-3.5" /></button>
              </div>
            </div>
          ))}
        </div>

        <form onSubmit={handleAddCat} className="grid grid-cols-1 md:grid-cols-12 gap-2 pt-2 border-t border-[#353535]">
          <input className="md:col-span-5 bg-background border border-[#353535] rounded px-2.5 py-1.5 text-white" placeholder="Nom (ex: Buggy 1/10 2WD)" value={newCatName} onChange={(e) => setNewCatName(e.target.value)} />
          <input className="md:col-span-3 bg-background border border-[#353535] rounded px-2.5 py-1.5 text-white" placeholder="Motorisation" value={newCatPower} onChange={(e) => setNewCatPower(e.target.value)} />
          <input type="number" step="0.5" min="0" className="md:col-span-2 bg-background border border-[#353535] rounded px-2.5 py-1.5 text-right text-white" value={newCatFee} onChange={(e) => setNewCatFee(e.target.value)} />
          <button type="submit" className="md:col-span-2 premium-btn px-3 py-1.5 flex items-center justify-center gap-1 cursor-pointer"><Plus className="w-3.5 h-3.5" /> Ajouter</button>
        </form>
      </div>

      {/* Options repas */}
      <div className="p-4 rounded-xl bg-surface border border-[#353535] space-y-3">
        <h3 className="font-anybody font-bold text-sm uppercase text-white flex items-center gap-2">
          <Utensils className="w-4 h-4 text-primary" />
          <span>Options de restauration ({meals.length})</span>
        </h3>

        <div className="space-y-2">
          {meals.map((meal, idx) => (
            <div key={meal.id} className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center bg-background p-2 rounded border border-[#353535]">
              <input className="md:col-span-4 bg-surface border border-[#353535] rounded px-2 py-1 text-white" value={meal.name} onChange={(e) => setMeals((prev) => prev.map((m, i) => (i === idx ? { ...m, name: e.target.value } : m)))} />
              <input className="md:col-span-4 bg-surface border border-[#353535] rounded px-2 py-1 text-foreground/80" value={meal.description || ''} placeholder="Description" onChange={(e) => setMeals((prev) => prev.map((m, i) => (i === idx ? { ...m, description: e.target.value } : m)))} />
              <input type="number" step="0.5" min="0" className="md:col-span-2 bg-surface border border-[#353535] rounded px-2 py-1 text-right text-primary font-bold" value={meal.default_price} onChange={(e) => setMeals((prev) => prev.map((m, i) => (i === idx ? { ...m, default_price: Number(e.target.value) || 0 } : m)))} />
              <div className="md:col-span-2 flex justify-end gap-1">
                <button type="button" disabled={idx === 0} onClick={() => handleMoveMeal(idx, -1)} className="p-1 rounded bg-surface border border-[#353535] text-foreground/70 hover:text-white disabled:opacity-25 cursor-pointer" title="Monter"><ArrowUp className="w-3 h-3" /></button>
                <button type="button" disabled={idx === meals.length - 1} onClick={() => handleMoveMeal(idx, 1)} className="p-1 rounded bg-surface border border-[#353535] text-foreground/70 hover:text-white disabled:opacity-25 cursor-pointer" title="Descendre"><ArrowDown className="w-3 h-3" /></button>
                <button type="button" onClick={() => handleSaveMeal(meal)} className="p-1.5 rounded bg-emerald-500/15 text-emerald-300 cursor-pointer" title="Enregistrer"><Save className="w-3.5 h-3.5" /></button>
                <button type="button" onClick={() => handleDeleteMeal(meal.id)} className="p-1.5 rounded bg-secondary/15 text-secondary cursor-pointer" title="Supprimer"><Trash2 className="w-3.5 h-3.5" /></button>
              </div>
            </div>
          ))}
        </div>

        <form onSubmit={handleAddMeal} className="grid grid-cols-1 md:grid-cols-12 gap-2 pt-2 border-t border-[#353535]">
          <input className="md:col-span-4 bg-background border border-[#353535] rounded px-2.5 py-1.5 text-white" placeholder="Nom (ex: Pain garni Hamburger)" value={newMealName} onChange={(e) => setNewMealName(e.target.value)} />
          <input className="md:col-span-4 bg-background border border-[#353535] rounded px-2.5 py-1.5 text-white" placeholder="Description (optionnel)" value={newMealDesc} onChange={(e) => setNewMealDesc(e.target.value)} />
          <input type="number" step="0.5" min="0" className="md:col-span-2 bg-background border border-[#353535] rounded px-2.5 py-1.5 text-right text-white" value={newMealPrice} onChange={(e) => setNewMealPrice(e.target.value)} />
          <button type="submit" className="md:col-span-2 premium-btn px-3 py-1.5 flex items-center justify-center gap-1 cursor-pointer"><Plus className="w-3.5 h-3.5" /> Ajouter</button>
        </form>
      </div>

      {/* Modeles de titres */}
      <EventTitlesParamsSection onNotify={notify} />
    </div>
  );
}
