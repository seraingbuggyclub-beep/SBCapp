'use client';

import React from 'react';
import type { RegistrationWithEvent } from '@/modules/events/hooks/useEventsData';
import type { SelectedCategoryItem } from '@/types/models';

interface MemberRegistrationsSidebarProps {
  registrations: RegistrationWithEvent[];
}

export default function MemberRegistrationsSidebar({
  registrations,
}: MemberRegistrationsSidebarProps) {
  return (
    <div className="premium-card p-6 rounded-lg border border-[#353535] h-fit space-y-4">
      <h3 className="font-anybody font-black text-sm uppercase tracking-wider text-white sport-skew border-b border-[#353535] pb-2">
        Mes Engagements ({registrations.length})
      </h3>

      {registrations.length === 0 ? (
        <div className="p-4 text-center text-[10px] text-foreground/40 font-mono">
          Vous n&apos;êtes inscrit à aucune course pour le moment.
        </div>
      ) : (
        <div className="space-y-3 max-h-75 overflow-y-auto">
          {registrations.map((reg) => {
            const selCats = reg.selected_categories as unknown as SelectedCategoryItem[] | null;
            const selMeals = reg.selected_meals as unknown as { name: string; quantity: number }[] | null;

            return (
              <div
                key={reg.id}
                className="p-3 bg-surface-dim border border-[#353535]/50 rounded font-mono text-[11px] space-y-1"
              >
                <div className="font-bold text-white text-xs font-sans truncate uppercase sport-skew">
                  {reg.sbc_events?.title || 'Événement'}
                </div>
                <div className="text-foreground/45 flex justify-between items-start">
                  <span>Catégories :</span>
                  <span className="text-primary font-bold text-right ml-2">
                    {Array.isArray(selCats) && selCats.length > 0
                      ? selCats.map((c) => c.name).join(' + ')
                      : reg.race_category || 'Non spécifié'}
                  </span>
                </div>
                <div className="text-foreground/45 flex justify-between">
                  <span>Transpondeur :</span>
                  <span className="text-white">{reg.transponder_id || 'Aucun'}</span>
                </div>
                {Array.isArray(selMeals) && selMeals.length > 0 ? (
                  <div className="text-foreground/45 flex justify-between">
                    <span>Repas :</span>
                    <span className="text-white">
                      {selMeals.map((m) => `${m.name} x${m.quantity}`).join(', ')}
                    </span>
                  </div>
                ) : Array.isArray(reg.food_options) && reg.food_options.length > 0 ? (
                  <div className="text-foreground/45 flex justify-between">
                    <span>Repas :</span>
                    <span className="text-white">{reg.food_options.join(', ')}</span>
                  </div>
                ) : null}
                <div className="text-foreground/45 flex justify-between">
                  <span>Total :</span>
                  <span className="text-success font-bold">
                    €{Number(reg.total_paid || 0).toFixed(2)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
