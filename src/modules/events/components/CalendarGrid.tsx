'use client';

import React, { useMemo } from 'react';
import { ChevronLeft, ChevronRight, Plus, Wrench } from 'lucide-react';
import { MergedCalendarItem } from '@/types/models';
import { getCalendarItemColor, getMonthLegendItems } from '../utils/calendar-colors';
import CalendarLegend from './CalendarLegend';

export type CalendarFilterType =
  | 'all'
  | 'sbc'
  | 'champ'
  | 'club_event'
  | 'meeting'
  | 'work'
  | 'holiday';

export type ExtendedCalendarItem = MergedCalendarItem & { track_name?: string | null };

const MONTH_NAMES = [
  'Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin',
  'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre',
];
const WEEKDAY_NAMES = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];

const FILTERS: { id: CalendarFilterType; label: string }[] = [
  { id: 'all', label: 'Tous' },
  { id: 'sbc', label: 'Courses SBC' },
  { id: 'champ', label: 'Champ. BE' },
  { id: 'club_event', label: 'Événement Club' },
  { id: 'meeting', label: 'Réunion' },
  { id: 'work', label: 'Travaux' },
  { id: 'holiday', label: 'Fériés BE' },
];

interface CalendarGridProps {
  currentYear: number;
  currentMonth: number;
  selectedDate: string;
  mergedItems: ExtendedCalendarItem[];
  showHolidays: boolean;
  selectedFilter: CalendarFilterType;
  isAdmin?: boolean;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onGoToToday: () => void;
  onSelectDate: (date: string) => void;
  onToggleHolidays: (val: boolean) => void;
  onSelectFilter: (filter: CalendarFilterType) => void;
  onOpenCreateModal?: () => void;
}

function buildCalendarDays(year: number, month: number) {
  const firstDay = new Date(Date.UTC(year, month, 1));
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  let startOffset = firstDay.getUTCDay() - 1;
  if (startOffset === -1) startOffset = 6;

  const days: Array<{ dateString: string; dayNumber: number; isCurrentMonth: boolean }> = [];
  const prevMonthDays = new Date(Date.UTC(year, month, 0)).getUTCDate();
  for (let i = startOffset - 1; i >= 0; i--) {
    const prevM = month === 0 ? 12 : month;
    const prevY = month === 0 ? year - 1 : year;
    const d = prevMonthDays - i;
    days.push({
      dateString: `${prevY}-${String(prevM).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
      dayNumber: d,
      isCurrentMonth: false,
    });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    days.push({
      dateString: `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
      dayNumber: d,
      isCurrentMonth: true,
    });
  }
  const remaining = (7 - (days.length % 7)) % 7;
  for (let d = 1; d <= remaining; d++) {
    const nextM = month === 11 ? 1 : month + 2;
    const nextY = month === 11 ? year + 1 : year;
    days.push({
      dateString: `${nextY}-${String(nextM).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
      dayNumber: d,
      isCurrentMonth: false,
    });
  }
  return days;
}

export default function CalendarGrid({
  currentYear,
  currentMonth,
  selectedDate,
  mergedItems,
  showHolidays,
  selectedFilter,
  isAdmin = false,
  onPrevMonth,
  onNextMonth,
  onGoToToday,
  onSelectDate,
  onToggleHolidays,
  onSelectFilter,
  onOpenCreateModal,
}: CalendarGridProps) {
  const today = new Date();
  const todayString = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const monthPrefix = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-`;

  const calendarDays = useMemo(
    () => buildCalendarDays(currentYear, currentMonth),
    [currentYear, currentMonth]
  );

  const monthItems = useMemo(
    () => mergedItems.filter((it) => it.date.startsWith(monthPrefix)),
    [mergedItems, monthPrefix]
  );
  const legendItems = useMemo(() => getMonthLegendItems(monthItems), [monthItems]);

  return (
    <div className="premium-card p-5 md:p-7 rounded-lg border border-[#353535] space-y-5">
      {/* Header : Navigation Mois/Annee + Filtres & Action Admin */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#353535] pb-4">
        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 sm:gap-2.5">
          <div className="flex items-center gap-2">
            <button onClick={onPrevMonth} className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded hover:bg-surface border border-[#353535] text-foreground/70 hover:text-white cursor-pointer" title="Mois précédent">
              <ChevronLeft className="w-4 h-4" />
            </button>
            <h2 className="font-anybody font-black text-lg sm:text-xl md:text-2xl uppercase tracking-tight sport-skew text-white min-w-0 sm:min-w-44 text-center">
              {MONTH_NAMES[currentMonth]} <span className="text-primary">{currentYear}</span>
            </h2>
            <button onClick={onNextMonth} className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded hover:bg-surface border border-[#353535] text-foreground/70 hover:text-white cursor-pointer" title="Mois suivant">
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <button onClick={onGoToToday} className="min-h-[36px] px-3 py-1.5 text-[10px] font-mono uppercase bg-surface hover:bg-surface-high border border-[#353535] text-foreground/70 hover:text-white rounded cursor-pointer">
            Aujourd&apos;hui
          </button>
        </div>

        <div className="flex items-center gap-2 flex-wrap justify-end">
          <div className="flex items-center flex-wrap bg-surface p-0.5 rounded border border-[#353535] text-[10px] font-mono gap-0.5">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                onClick={() => onSelectFilter(f.id)}
                className={`px-2 py-1 rounded transition-colors cursor-pointer inline-flex items-center gap-1 ${
                  selectedFilter === f.id
                    ? 'bg-primary text-black font-bold'
                    : 'text-foreground/65 hover:text-white'
                }`}
              >
                {f.id === 'work' && <Wrench className="w-2.5 h-2.5" />}
                <span>{f.label}</span>
              </button>
            ))}
          </div>

          <label className="flex items-center gap-1.5 text-[10px] font-mono text-foreground/60 cursor-pointer bg-surface px-2 py-1.5 rounded border border-[#353535]">
            <input type="checkbox" checked={showHolidays} onChange={(e) => onToggleHolidays(e.target.checked)} className="accent-primary cursor-pointer w-3 h-3" />
            <span>Fériés BE</span>
          </label>

          {isAdmin && onOpenCreateModal && (
            <button onClick={onOpenCreateModal} className="px-3 py-1.5 bg-primary/20 hover:bg-primary border border-primary/40 hover:border-primary text-primary hover:text-black font-anybody font-black uppercase text-[10px] tracking-wider rounded transition-all sport-skew flex items-center gap-1 cursor-pointer">
              <Plus className="w-3.5 h-3.5" />
              <span className="transform skew-x-8">Ajouter Course</span>
            </button>
          )}
        </div>
      </div>

      {/* Grille */}
      <div className="space-y-1">
        <div className="grid grid-cols-7 gap-1 text-center font-mono text-[10px] text-foreground/45 uppercase tracking-wider pb-2 border-b border-[#353535]/50">
          {WEEKDAY_NAMES.map((w, idx) => (
            <div key={w} className={idx >= 5 ? 'text-primary font-bold' : ''}>{w}</div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1 md:gap-1.5">
          {calendarDays.map((cd) => {
            const items = mergedItems.filter((it) => it.date === cd.dateString);
            const isToday = cd.dateString === todayString;
            const isSelected = cd.dateString === selectedDate;
            const dots = getMonthLegendItems(items);

            return (
              <button
                key={cd.dateString}
                onClick={() => onSelectDate(cd.dateString)}
                className={`min-h-16 md:min-h-20 p-1.5 rounded text-left transition-all flex flex-col justify-between cursor-pointer border ${
                  isSelected
                    ? 'border-primary bg-primary/10 ring-1 ring-primary'
                    : isToday
                    ? 'border-primary/50 bg-surface-high'
                    : cd.isCurrentMonth
                    ? 'border-[#353535]/70 bg-surface/50 hover:bg-surface-high'
                    : 'border-[#252525] bg-surface-dim/30 opacity-40 hover:opacity-75'
                }`}
              >
                <div className="flex items-center justify-between w-full">
                  <span className={`font-mono text-xs md:text-sm font-bold ${isToday ? 'w-5 h-5 rounded-full bg-primary text-black flex items-center justify-center font-black' : isSelected ? 'text-primary font-black' : cd.isCurrentMonth ? 'text-white' : 'text-foreground/40'}`}>
                    {cd.dayNumber}
                  </span>
                  {items.length > 0 && (
                    <span className="text-[9px] font-mono font-bold px-1 rounded bg-primary/20 text-primary border border-primary/30">{items.length}</span>
                  )}
                </div>

                <div className="hidden sm:block space-y-0.5 w-full mt-1 overflow-hidden">
                  {items.slice(0, 2).map((item) => {
                    const spec = getCalendarItemColor(item);
                    return (
                      <div key={item.id} className={`text-[9px] truncate px-1 py-0.5 rounded font-mono font-bold leading-tight ${spec.pillClass}`} title={item.title}>
                        {item.source === 'work_session' ? (
                          <span className="inline-flex items-center gap-1"><Wrench className="w-2.5 h-2.5 shrink-0" /><span className="truncate">{item.title}</span></span>
                        ) : (
                          item.title
                        )}
                      </div>
                    );
                  })}
                  {items.length > 2 && <div className="text-[8px] text-foreground/40 font-mono text-right">+{items.length - 2} autre(s)</div>}
                </div>

                <div className="flex flex-wrap gap-1 mt-auto pt-1">
                  {dots.map((d) => (
                    <div key={d.key} className="w-2 h-2 sm:w-1.5 sm:h-1.5 rounded-full" style={{ backgroundColor: d.dotColor }} title={d.label} />
                  ))}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Legende compacte dynamique du mois */}
      <CalendarLegend items={legendItems} />
    </div>
  );
}
