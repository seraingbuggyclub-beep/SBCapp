'use client';

import React from 'react';
import type { CalendarColorSpec } from '../utils/calendar-colors';

interface CalendarLegendProps {
  items: CalendarColorSpec[];
}

export default function CalendarLegend({ items }: CalendarLegendProps) {
  if (items.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-3 border-t border-[#353535]/60 text-[10px] font-mono text-foreground/75">
      <span className="uppercase text-foreground/45 font-bold tracking-wider">Légende du mois :</span>
      {items.map((item) => (
        <span key={item.key} className="inline-flex items-center gap-1.5">
          <span
            className="w-2.5 h-2.5 rounded-full shrink-0"
            style={{ backgroundColor: item.dotColor }}
          />
          <span>{item.label}</span>
        </span>
      ))}
    </div>
  );
}
