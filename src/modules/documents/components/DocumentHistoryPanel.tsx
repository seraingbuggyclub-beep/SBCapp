'use client';

import React, { useState } from 'react';
import { ChevronDown, ChevronUp, History } from 'lucide-react';
import { DocumentVersionItem } from '../schemas/document.schema';
import DocumentContentRenderer from '../utils/render-content';

interface DocumentHistoryPanelProps {
  versions: DocumentVersionItem[];
  loading: boolean;
}

export default function DocumentHistoryPanel({ versions, loading }: DocumentHistoryPanelProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  if (loading) {
    return (
      <div className="p-4 rounded-xl border border-slate-200 bg-white text-xs text-slate-600">
        Chargement de l&apos;historique...
      </div>
    );
  }

  if (versions.length === 0) {
    return (
      <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-600 flex items-center gap-2">
        <History className="w-4 h-4 shrink-0 text-slate-400" />
        <span>Aucune version publiée archivée pour le moment.</span>
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-700">
        <History className="w-4 h-4 text-primary" />
        <span>Historique des versions publiées ({versions.length})</span>
      </div>

      <div className="space-y-2">
        {versions.map((ver) => {
          const isOpen = expandedId === ver.id;
          const dateStr = new Date(ver.published_at).toLocaleDateString('fr-BE', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          });

          return (
            <div
              key={ver.id}
              className="rounded-xl border border-slate-200 bg-white overflow-hidden"
            >
              <button
                type="button"
                onClick={() => setExpandedId(isOpen ? null : ver.id)}
                className="w-full min-h-[44px] px-4 py-3 text-left flex items-center justify-between gap-3 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="px-2 py-0.5 rounded bg-slate-900 text-white font-bold">
                      v{ver.version}
                    </span>
                    <span className="font-semibold text-slate-900">{dateStr}</span>
                    <span className="text-slate-500">
                      {ver.paper_format} {ver.orientation === 'portrait' ? 'portrait' : 'paysage'}
                    </span>
                    {ver.published_by_name && (
                      <span className="text-slate-500">par {ver.published_by_name}</span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 mt-1 break-words">{ver.change_summary}</p>
                </div>
                {isOpen ? (
                  <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
                )}
              </button>

              {isOpen && (
                <div className="px-4 py-4 border-t border-slate-200 bg-slate-50 text-slate-800 max-h-96 overflow-y-auto">
                  <DocumentContentRenderer content={ver.content} />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
