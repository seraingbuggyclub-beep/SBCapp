'use client';

import React, { useEffect, useState } from 'react';
import { FileText, X } from 'lucide-react';
import ModalPortal from '@/components/ui/ModalPortal';
import DocumentContentRenderer from '@/modules/documents/utils/render-content';
import { getEventTitleParams } from '@/modules/events/title-params-actions';
import type { EventTitleParamRow } from '@/modules/events/schemas/event-params.schema';

let cachedTitlesPromise: Promise<EventTitleParamRow[]> | null = null;

function fetchCachedTitles(): Promise<EventTitleParamRow[]> {
  if (!cachedTitlesPromise) {
    cachedTitlesPromise = getEventTitleParams()
      .then((res) => res.data || [])
      .catch(() => []);
  }
  return cachedTitlesPromise;
}

function normalizeLabel(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s*[-–]\s*manche\s+\d+.*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function matchTitleRule(eventTitle: string, rows: EventTitleParamRow[]): EventTitleParamRow | null {
  const normEvent = normalizeLabel(eventTitle);
  return (
    rows.find((r) => {
      if (r.rules_markdown.trim().length === 0) return false;
      const normRule = normalizeLabel(r.name);
      return normEvent === normRule || normEvent.startsWith(normRule) || normEvent.includes(normRule);
    }) || null
  );
}

interface RaceRulesModalButtonProps {
  eventTitle: string;
}

export default function RaceRulesModalButton({ eventTitle }: RaceRulesModalButtonProps) {
  const [ruleRow, setRuleRow] = useState<EventTitleParamRow | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let active = true;
    fetchCachedTitles().then((rows) => {
      if (active) setRuleRow(matchTitleRule(eventTitle, rows));
    });
    return () => {
      active = false;
    };
  }, [eventTitle]);

  if (!ruleRow) return null;

  const updatedLabel = ruleRow.rules_updated_at
    ? new Date(ruleRow.rules_updated_at).toLocaleDateString('fr-BE', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      })
    : null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="text-[11px] font-mono text-primary hover:underline inline-flex items-center gap-1 cursor-pointer"
      >
        <FileText className="w-3.5 h-3.5 shrink-0" />
        <span>Lire le règlement</span>
      </button>

      <ModalPortal isOpen={open} onClose={() => setOpen(false)}>
        <div className="w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-xl bg-surface border border-[#353535] p-5 sm:p-7 space-y-4 relative shadow-2xl">
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="absolute top-4 right-4 p-1.5 rounded hover:bg-surface-high text-foreground/65 hover:text-white cursor-pointer"
            aria-label="Fermer"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="border-b border-[#353535] pb-3 pr-10 space-y-1">
            <h3 className="font-anybody font-black text-lg uppercase text-white">
              Règlement : {ruleRow.name}
            </h3>
            {updatedLabel && (
              <p className="text-[11px] font-mono text-foreground/55">
                Dernière mise à jour : {updatedLabel}
              </p>
            )}
          </div>

          <DocumentContentRenderer content={ruleRow.rules_markdown} className="text-foreground/85" />
        </div>
      </ModalPortal>
    </>
  );
}
