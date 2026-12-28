'use client';

import React, { useEffect, useMemo, useState } from 'react';
import type { EventType } from '@/types/models';
import type { EventTitleParamRow } from '../schemas/event-params.schema';
import { composeEventTitle, parseEventTitle } from '../utils/event-title';

interface EventTitleSelectorProps {
  eventType: EventType;
  titleTemplates: EventTitleParamRow[];
  value: string;
  onChange: (composedTitle: string) => void;
  labelClassName?: string;
}

const CUSTOM_VALUE = '__CUSTOM__';

export default function EventTitleSelector({
  eventType,
  titleTemplates,
  value,
  onChange,
  labelClassName = 'block text-[10px] uppercase tracking-wider text-foreground/50 mb-1',
}: EventTitleSelectorProps) {
  const filteredTemplates = useMemo(
    () => titleTemplates.filter((t) => t.event_type === null || t.event_type === eventType),
    [titleTemplates, eventType]
  );

  const knownNames = useMemo(() => titleTemplates.map((t) => t.name), [titleTemplates]);

  const parsedInitial = useMemo(
    () => parseEventTitle(value, knownNames),
    [value, knownNames]
  );

  const [selectedOption, setSelectedOption] = useState<string>(() => {
    if (!parsedInitial.baseTitle) return '';
    return parsedInitial.isCustom ? CUSTOM_VALUE : parsedInitial.baseTitle;
  });
  const [customTitle, setCustomTitle] = useState<string>(() =>
    parsedInitial.isCustom ? parsedInitial.baseTitle : ''
  );
  const [roundNumber, setRoundNumber] = useState<number>(parsedInitial.roundNumber);

  // Synchronise quand l'evenement edite ou le reset externe change value
  useEffect(() => {
    if (!value) {
      setSelectedOption('');
      setCustomTitle('');
      setRoundNumber(0);
      return;
    }
    const p = parseEventTitle(value, knownNames);
    setRoundNumber(p.roundNumber);
    if (p.isCustom) {
      setSelectedOption(CUSTOM_VALUE);
      setCustomTitle(p.baseTitle);
    } else {
      setSelectedOption(p.baseTitle);
      setCustomTitle('');
    }
  }, [value, knownNames]);

  // Si le type d'evenement change et que le titre selectionne ne correspond plus, reinitialise proprement
  useEffect(() => {
    if (!selectedOption || selectedOption === CUSTOM_VALUE) return;
    const stillValid = filteredTemplates.some(
      (t) => t.name.toLowerCase() === selectedOption.toLowerCase()
    );
    if (!stillValid) {
      setSelectedOption('');
      setRoundNumber(0);
      onChange('');
    }
  }, [eventType, filteredTemplates, selectedOption, onChange]);

  const activeBaseTitle = selectedOption === CUSTOM_VALUE ? customTitle : selectedOption;
  const previewTitle = composeEventTitle(activeBaseTitle, roundNumber);

  const handleSelectChange = (next: string) => {
    setSelectedOption(next);
    const base = next === CUSTOM_VALUE ? customTitle : next;
    onChange(composeEventTitle(base, roundNumber));
  };

  const handleCustomChange = (next: string) => {
    setCustomTitle(next);
    onChange(composeEventTitle(next, roundNumber));
  };

  const handleRoundChange = (raw: string) => {
    const nextRound = Math.max(0, Math.floor(Number(raw) || 0));
    setRoundNumber(nextRound);
    onChange(composeEventTitle(activeBaseTitle, nextRound));
  };

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
        <div className="sm:col-span-9">
          <label className={labelClassName}>Titre de l&apos;événement *</label>
          <select
            required={selectedOption !== CUSTOM_VALUE}
            value={selectedOption}
            onChange={(e) => handleSelectChange(e.target.value)}
            className="w-full bg-background border border-[#353535] rounded px-3 py-2 text-white font-sans text-xs font-bold focus:outline-none focus:border-primary cursor-pointer"
          >
            <option value="">-- Sélectionner un titre --</option>
            {filteredTemplates.map((t) => (
              <option key={t.id} value={t.name}>
                {t.name}
              </option>
            ))}
            <option value={CUSTOM_VALUE}>Autre / titre personnalisé</option>
          </select>
        </div>

        <div className="sm:col-span-3">
          <label className={labelClassName}>Manche</label>
          <input
            type="number"
            min={0}
            step={1}
            value={roundNumber}
            onChange={(e) => handleRoundChange(e.target.value)}
            className="w-full bg-background border border-[#353535] rounded px-3 py-2 text-white font-mono text-xs text-center focus:outline-none focus:border-primary"
          />
        </div>
      </div>

      {selectedOption === CUSTOM_VALUE && (
        <input
          spellCheck={true}
          lang="fr"
          type="text"
          required
          value={customTitle}
          onChange={(e) => handleCustomChange(e.target.value)}
          placeholder="Saisissez le titre personnalisé"
          className="w-full bg-background border border-primary/40 rounded px-3 py-2 text-white font-sans text-xs focus:outline-none focus:border-primary"
        />
      )}

      {roundNumber >= 1 && previewTitle && (
        <p className="text-[10px] font-mono text-primary">
          Titre enregistré : <strong className="text-white">{previewTitle}</strong>
        </p>
      )}
    </div>
  );
}
