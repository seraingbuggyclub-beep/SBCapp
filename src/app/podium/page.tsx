import React from 'react';
import type { Metadata } from 'next';
import { Trophy } from 'lucide-react';
import { getPublicPodiumData } from '@/modules/podium/actions/podium-public-actions';
import PodiumPublicView from '@/modules/podium/components/PodiumPublicView';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Podium & Classements',
  description: 'Résultats publiés, classements généraux de la saison et règlements des courses du Seraing Buggy Club ASBL.',
};

export default async function PodiumPage() {
  const dataset = await getPublicPodiumData();

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 sm:py-10 space-y-6">
      <header className="space-y-1.5 border-b border-[#2c2c2c] pb-5">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded bg-primary/15 border border-primary/30 text-primary font-mono text-xs uppercase font-bold">
          <Trophy className="w-3.5 h-3.5" />
          Résultats officiels
        </div>
        <h1 className="font-anybody font-black text-3xl sm:text-4xl uppercase tracking-tight text-white sport-skew">
          Podium &amp; <span className="text-primary">Classements</span>
        </h1>
        <p className="text-xs sm:text-sm text-foreground/65">
          Consultez les podiums par course, les classements généraux de la saison et les règlements sportifs.
        </p>
      </header>

      <PodiumPublicView dataset={dataset} />
    </div>
  );
}
