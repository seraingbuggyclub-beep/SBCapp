'use client';

import React, { useState, useEffect } from 'react';
import { Search, UserCheck, X, ShieldCheck } from 'lucide-react';
import {
  searchPrimaryMemberCandidates,
  PrimaryMemberCandidate,
} from '@/modules/members/family-actions';

interface PrimaryMemberPickerProps {
  selectedId: string | null;
  selectedLabel: string;
  onSelect: (candidate: PrimaryMemberCandidate | null) => void;
}

export default function PrimaryMemberPicker({
  selectedId,
  selectedLabel,
  onSelect,
}: PrimaryMemberPickerProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PrimaryMemberCandidate[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const clean = query.trim();
    if (selectedId || clean.length < 3) {
      setResults([]);
      setError(null);
      return;
    }

    const timer = setTimeout(async () => {
      setLoading(true);
      setError(null);
      const res = await searchPrimaryMemberCandidates(clean);
      setLoading(false);
      if (res.error) {
        setError(res.error);
        setResults([]);
      } else {
        setResults(res.data);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [query, selectedId]);

  return (
    <div className="p-3.5 rounded-xl bg-surface border border-primary/40 space-y-2.5 font-mono text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="font-anybody font-bold text-xs uppercase text-white">
          Compte principal du foyer *
        </span>
        <span className="text-[10px] text-foreground/50">Tarif Famille</span>
      </div>

      {selectedId ? (
        <div className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-primary/15 border border-primary/40 text-white">
          <div className="flex items-center gap-2 min-w-0">
            <UserCheck className="w-4 h-4 text-primary shrink-0" />
            <span className="truncate font-bold">{selectedLabel}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              onSelect(null);
              setQuery('');
            }}
            className="p-1 rounded hover:bg-black/30 text-foreground/70 hover:text-white cursor-pointer"
            title="Changer de compte principal"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-foreground/40 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input spellCheck={false}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Nom ou prénom (min. 3 caractères)..."
              className="w-full bg-background border border-[#353535] rounded-lg pl-9 pr-3 py-2 text-xs text-white focus:outline-none focus:border-primary"
            />
          </div>

          {loading && (
            <p className="text-[10px] text-foreground/50">Recherche en cours...</p>
          )}
          {error && (
            <p className="text-[10px] text-secondary">{error}</p>
          )}
          {!loading && !error && query.trim().length >= 3 && results.length === 0 && (
            <p className="text-[10px] text-foreground/50">
              Aucun compte principal correspondant trouvé.
            </p>
          )}
          {results.length > 0 && (
            <div className="divide-y divide-[#353535] border border-[#353535] rounded-lg overflow-hidden bg-background">
              {results.map((candidate) => (
                <button
                  key={candidate.id}
                  type="button"
                  onClick={() => onSelect(candidate)}
                  className="w-full px-3 py-2 text-left hover:bg-primary/15 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                >
                  <span className="text-white font-bold truncate">
                    {candidate.display_name}
                  </span>
                  {candidate.has_active_membership ? (
                    <span className="inline-flex items-center gap-1 text-[10px] text-green-400 shrink-0">
                      <ShieldCheck className="w-3 h-3" />
                      Actif
                    </span>
                  ) : (
                    <span className="text-[10px] text-foreground/45 shrink-0">
                      En attente
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <p className="text-[10px] text-foreground/45 leading-snug">
        Recherche confidentielle : aucun email ni numéro de téléphone n&apos;est affiché.
      </p>
    </div>
  );
}
