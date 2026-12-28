'use client';

import React, { useState } from 'react';
import { ChevronDown, ChevronUp, FileText, ListOrdered, Trophy } from 'lucide-react';
import DocumentContentRenderer from '@/modules/documents/utils/render-content';
import type { PublicPodiumDataset } from '../actions/podium-public-actions';
import PodiumByRaceTab from './PodiumByRaceTab';
import PodiumGeneralTab from './PodiumGeneralTab';

interface PodiumPublicViewProps {
  dataset: PublicPodiumDataset;
}

export default function PodiumPublicView({ dataset }: PodiumPublicViewProps) {
  const [tab, setTab] = useState<'race' | 'general'>('race');
  const [rulesOpen, setRulesOpen] = useState(false);

  const defaultSeason = dataset.seasons[0] || new Date().getFullYear();
  const [selectedTypeId, setSelectedTypeId] = useState<string>(dataset.eventTypes[0]?.id || '');
  const [selectedSeason, setSelectedSeason] = useState<number>(defaultSeason);
  const [selectedCategory, setSelectedCategory] = useState<string>('');

  const activeType = dataset.eventTypes.find((t) => t.id === selectedTypeId) || null;
  const rulesText = activeType?.rules_markdown?.trim() || '';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setTab('race')}
          className={`min-h-[44px] px-4 py-2 rounded-lg border text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer transition-colors ${
            tab === 'race'
              ? 'bg-primary text-black border-primary'
              : 'bg-surface text-foreground/80 border-[#353535] hover:border-primary'
          }`}
        >
          <Trophy className="w-4 h-4" />
          <span>Par course</span>
        </button>

        <button
          type="button"
          onClick={() => setTab('general')}
          className={`min-h-[44px] px-4 py-2 rounded-lg border text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer transition-colors ${
            tab === 'general'
              ? 'bg-primary text-black border-primary'
              : 'bg-surface text-foreground/80 border-[#353535] hover:border-primary'
          }`}
        >
          <ListOrdered className="w-4 h-4" />
          <span>Classement général</span>
        </button>
      </div>

      {tab === 'race' ? (
        <PodiumByRaceTab sessions={dataset.sessions} />
      ) : (
        <PodiumGeneralTab
          sessions={dataset.sessions}
          eventTypes={dataset.eventTypes}
          seasons={dataset.seasons.length > 0 ? dataset.seasons : [defaultSeason]}
          selectedTypeId={selectedTypeId}
          selectedSeason={selectedSeason}
          selectedCategory={selectedCategory}
          onTypeChange={setSelectedTypeId}
          onSeasonChange={setSelectedSeason}
          onCategoryChange={setSelectedCategory}
        />
      )}

      {rulesText && (
        <div className="rounded-xl bg-surface border border-[#353535] overflow-hidden">
          <button
            type="button"
            onClick={() => setRulesOpen((v) => !v)}
            className="w-full min-h-[44px] px-4 py-3 flex items-center justify-between gap-2 text-left text-xs font-bold uppercase tracking-wider text-white hover:bg-surface-high cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <FileText className="w-4 h-4 text-primary" />
              Règlement sportif : {activeType?.name || 'Course'}
            </span>
            {rulesOpen ? (
              <ChevronUp className="w-4 h-4 text-foreground/60" />
            ) : (
              <ChevronDown className="w-4 h-4 text-foreground/60" />
            )}
          </button>
          {rulesOpen && (
            <div className="p-4 sm:p-6 border-t border-[#353535] bg-background/50 text-foreground/85 space-y-3">
              {activeType?.rules_updated_at && (
                <p className="text-[11px] font-mono text-foreground/55">
                  Dernière mise à jour :{' '}
                  {new Date(activeType.rules_updated_at).toLocaleDateString('fr-BE', {
                    day: '2-digit',
                    month: '2-digit',
                    year: 'numeric',
                  })}
                </p>
              )}
              <DocumentContentRenderer content={rulesText} className="text-foreground/85" />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
