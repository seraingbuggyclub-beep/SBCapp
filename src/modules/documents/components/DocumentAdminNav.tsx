'use client';

import React from 'react';
import { FileText, ShieldCheck } from 'lucide-react';
import { AdminOfficialDocument } from '../schemas/document.schema';

interface DocumentAdminNavProps {
  docs: AdminOfficialDocument[];
  activeSection: 'documents' | 'referent';
  selectedDocId: string | null;
  onSelectDoc: (doc: AdminOfficialDocument) => void;
  onSelectReferent: () => void;
}

export default function DocumentAdminNav({
  docs,
  activeSection,
  selectedDocId,
  onSelectDoc,
  onSelectReferent,
}: DocumentAdminNavProps) {
  return (
    <div className="flex flex-wrap gap-2">
      {docs.map((doc) => (
        <button
          key={doc.id}
          type="button"
          onClick={() => onSelectDoc(doc)}
          className={`min-h-[44px] px-4 py-2 rounded-lg border text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer transition-colors ${
            activeSection === 'documents' && doc.id === selectedDocId
              ? 'bg-slate-900 text-white border-slate-900'
              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
          }`}
        >
          <FileText className="w-4 h-4" />
          <span>{doc.slug === 'roi' ? 'ROI' : 'Charte de bienveillance'}</span>
          <span className="px-1.5 py-0.5 rounded bg-primary/20 text-primary text-[10px]">
            v{doc.current_version} {doc.status === 'brouillon' ? 'Brouillon' : 'Publié'}
          </span>
        </button>
      ))}

      <button
        type="button"
        onClick={onSelectReferent}
        className={`min-h-[44px] px-4 py-2 rounded-lg border text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer transition-colors ${
          activeSection === 'referent'
            ? 'bg-slate-900 text-white border-slate-900'
            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
        }`}
      >
        <ShieldCheck className="w-4 h-4" />
        <span>Engagement Référent</span>
      </button>
    </div>
  );
}
