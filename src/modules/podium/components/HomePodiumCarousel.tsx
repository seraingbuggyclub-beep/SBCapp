'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Award, ChevronLeft, ChevronRight, Medal, Pause, Play, Trophy } from 'lucide-react';
import type { PublicStandingSlide } from '../actions/podium-public-actions';

interface HomePodiumCarouselProps {
  slides: PublicStandingSlide[];
}

const ROTATE_MS = 5500;

export default function HomePodiumCarousel({ slides }: HomePodiumCarouselProps) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hovered, setHovered] = useState(false);

  const visibleSlides = slides.filter((s) => s.top3.length > 0);

  useEffect(() => {
    if (visibleSlides.length <= 1 || paused || hovered) return;
    const timer = setInterval(() => {
      setIndex((prev) => (prev + 1) % visibleSlides.length);
    }, ROTATE_MS);
    return () => clearInterval(timer);
  }, [visibleSlides.length, paused, hovered]);

  if (visibleSlides.length === 0) return null;

  const current = visibleSlides[index % visibleSlides.length];
  const PodiumIcons = [Trophy, Medal, Award];
  const rankStyles = [
    'text-amber-300 border-amber-400/40 bg-amber-400/10',
    'text-slate-200 border-slate-300/35 bg-slate-300/10',
    'text-orange-300 border-orange-500/40 bg-orange-500/10',
  ];

  const handlePrev = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIndex((prev) => (prev - 1 + visibleSlides.length) % visibleSlides.length);
  };

  const handleNext = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIndex((prev) => (prev + 1) % visibleSlides.length);
  };

  const handleTogglePause = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setPaused((v) => !v);
  };

  return (
    <div
      className="rounded-xl bg-surface border border-[#353535] hover:border-primary/60 transition-colors overflow-hidden"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <div className="px-4 py-3 border-b border-[#2c2c2c] flex flex-wrap items-center justify-between gap-2">
        <Link href="/podium" className="min-w-0 flex-1 group">
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-primary shrink-0" />
            <span className="font-anybody font-black text-sm uppercase text-white group-hover:text-primary transition-colors truncate">
              {current.label}
            </span>
          </div>
          <p className="text-[11px] font-mono text-foreground/60 mt-0.5 truncate">
            {current.subtitle}
          </p>
        </Link>

        {visibleSlides.length > 1 && (
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handlePrev}
              aria-label="Classement précédent"
              className="p-1.5 rounded bg-background border border-[#353535] text-foreground/75 hover:text-white cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleTogglePause}
              aria-label={paused ? 'Reprendre la rotation' : 'Mettre en pause'}
              className="p-1.5 rounded bg-background border border-[#353535] text-foreground/75 hover:text-white cursor-pointer"
            >
              {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={handleNext}
              aria-label="Classement suivant"
              className="p-1.5 rounded bg-background border border-[#353535] text-foreground/75 hover:text-white cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      <Link href="/podium" className="block p-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {current.top3.map((entry, idx) => {
            const Icon = PodiumIcons[idx] || Award;
            return (
              <div
                key={`${current.key}-${entry.rank}`}
                className={`p-3 rounded-lg border flex items-center justify-between gap-2 ${
                  rankStyles[idx] || 'border-[#353535] bg-background text-white'
                }`}
              >
                <div className="min-w-0 flex items-center gap-2">
                  <Icon className="w-4 h-4 shrink-0" />
                  <div className="min-w-0">
                    <span className="text-[10px] font-mono uppercase block opacity-80">
                      {entry.rank}e
                    </span>
                    <span className="text-xs font-bold text-white truncate block">
                      {entry.display_name}
                    </span>
                  </div>
                </div>
                <span className="text-[11px] font-mono font-bold shrink-0">
                  {entry.value_label}
                </span>
              </div>
            );
          })}
        </div>
        <p className="text-[10px] font-mono text-primary text-right mt-3">
          Voir tous les classements et règlements
        </p>
      </Link>
    </div>
  );
}
