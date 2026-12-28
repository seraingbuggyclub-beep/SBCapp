'use client';

import React from 'react';
import { FileText } from 'lucide-react';

interface ReferentRoiTitleFieldProps {
  value: string;
  onChange: (value: string) => void;
}

export default function ReferentRoiTitleField({
  value,
  onChange,
}: ReferentRoiTitleFieldProps) {
  return (
    <div className="border border-[#2c2c2c] rounded-xl bg-[#161616] overflow-hidden">
      <div className="px-3.5 py-2 bg-[#1c1c1c] border-b border-[#2c2c2c] flex items-center justify-between text-white">
        <div className="flex items-center gap-2">
          <FileText className="w-3.5 h-3.5 text-primary" />
          <h4 className="font-bold text-xs uppercase tracking-wider">
            Titre de référence (ROI)
          </h4>
        </div>
        <span className="text-[10px] text-foreground/40">Optionnel · {value.length}/120</span>
      </div>
      <div className="p-3 space-y-1.5">
        <input
          type="text"
          value={value}
          maxLength={120}
          onChange={(e) => onChange(e.target.value)}
          placeholder="ex. : Comptage"
          className="w-full bg-background border border-[#353535] rounded-lg px-3 py-2 text-xs text-white placeholder:text-foreground/30 focus:outline-none focus:border-primary"
        />
        <p className="text-[10px] text-foreground/50 leading-snug">
          Affiché dans le PDF du ROI (section 5.2, colonne Fonction) : <span className="text-foreground/75">Titre - Pistes</span> si des pistes sont cochées, <span className="text-foreground/75">Titre</span> seul sinon. Laissez vide pour le fallback automatique.
        </p>
      </div>
    </div>
  );
}
