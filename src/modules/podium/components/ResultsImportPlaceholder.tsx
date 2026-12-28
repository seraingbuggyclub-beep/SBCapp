'use client';

import React from 'react';
import { FileSpreadsheet } from 'lucide-react';

export default function ResultsImportPlaceholder() {
  return (
    <div className="p-4 rounded-xl bg-surface border border-dashed border-[#454545] flex items-start gap-3 text-xs text-foreground/70">
      <FileSpreadsheet className="w-5 h-5 text-primary shrink-0 mt-0.5" />
      <div className="space-y-1">
        <p className="font-bold uppercase tracking-wide text-white text-[11px]">
          Import CSV / Google Sheet (prochaine étape)
        </p>
        <p className="leading-relaxed">
          Un outil d&apos;import avec aperçu avant validation sera ajouté prochainement sur cette page. En attendant, utilisez la saisie directe des finales ci-dessus.
        </p>
      </div>
    </div>
  );
}
