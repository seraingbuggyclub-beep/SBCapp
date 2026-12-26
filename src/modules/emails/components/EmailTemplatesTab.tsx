'use client';

import React, { useState } from 'react';
import { FileText, Send, Mail } from 'lucide-react';
import { MemberProfile } from '@/types/models';
import TemplateEditorView from './TemplateEditorView';
import BulkEmailAndLogsView from './BulkEmailAndLogsView';

interface EmailTemplatesTabProps {
  members: MemberProfile[];
  canEdit: boolean;
}

export default function EmailTemplatesTab({ members, canEdit }: EmailTemplatesTabProps) {
  const [subTab, setSubTab] = useState<'templates' | 'bulk'>('templates');

  return (
    <div className="space-y-5 font-mono text-xs animate-fade-in">
      <div className="bg-surface border border-[#353535] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Mail className="w-5 h-5 text-primary shrink-0" />
          <div>
            <h2 className="font-anybody font-black text-lg uppercase text-white sport-skew">
              Mails modèles &amp; Envois sécurisés
            </h2>
            <p className="text-foreground/60 text-[11px]">
              Gestion des templates transactionnels, envois groupés Resend en CCI, filtres RGPD et journal d&apos;audit.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setSubTab('templates')}
            className={`whitespace-nowrap shrink-0 px-3 py-2 rounded-lg flex items-center gap-1.5 font-anybody font-bold uppercase text-xs tracking-wider cursor-pointer transition-all sport-skew ${
              subTab === 'templates'
                ? 'bg-primary text-black shadow-[2px_2px_0px_#000]'
                : 'bg-surface-high border border-[#353535] text-foreground/70 hover:text-white'
            }`}
          >
            <FileText className="w-3.5 h-3.5 transform skew-x-8 shrink-0" />
            <span className="transform skew-x-8">Modèles</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('bulk')}
            className={`whitespace-nowrap shrink-0 px-3 py-2 rounded-lg flex items-center gap-1.5 font-anybody font-bold uppercase text-xs tracking-wider cursor-pointer transition-all sport-skew ${
              subTab === 'bulk'
                ? 'bg-primary text-black shadow-[2px_2px_0px_#000]'
                : 'bg-surface-high border border-[#353535] text-foreground/70 hover:text-white'
            }`}
          >
            <Send className="w-3.5 h-3.5 transform skew-x-8 shrink-0" />
            <span className="transform skew-x-8">Envoi &amp; Historique</span>
          </button>
        </div>
      </div>

      {subTab === 'templates' ? (
        <TemplateEditorView members={members} canEdit={canEdit} />
      ) : (
        <BulkEmailAndLogsView members={members} />
      )}
    </div>
  );
}
