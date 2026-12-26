'use client';

import React, { useRef, useState } from 'react';
import {
  PaperFormat,
  PaperOrientation,
  REFERENTS_PLACEHOLDER,
} from '../schemas/document.schema';
import {
  DocFontFamily,
  DocFontSize,
  parseDocumentDirectives,
  setDocumentDirectives,
} from '../utils/document-directives';
import DocumentEditorToolbar from './DocumentEditorToolbar';
import DocumentContentRenderer from '../utils/render-content';

interface DocumentEditorFieldsProps {
  isRoi: boolean;
  title: string;
  content: string;
  paperFormat: PaperFormat;
  orientation: PaperOrientation;
  changeSummary: string;
  onTitleChange: (value: string) => void;
  onContentChange: (value: string) => void;
  onPaperFormatChange: (value: PaperFormat) => void;
  onOrientationChange: (value: PaperOrientation) => void;
  onChangeSummaryChange: (value: string) => void;
}

export default function DocumentEditorFields({
  isRoi,
  title,
  content,
  paperFormat,
  orientation,
  changeSummary,
  onTitleChange,
  onContentChange,
  onPaperFormatChange,
  onOrientationChange,
  onChangeSummaryChange,
}: DocumentEditorFieldsProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const { font, size } = parseDocumentDirectives(content);

  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="md:col-span-3 space-y-1">
          <label className="block text-xs font-bold uppercase text-slate-700">Titre</label>
          <input spellCheck={true} lang="fr"
            type="text"
            value={title}
            onChange={(e) => onTitleChange(e.target.value)}
            className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 bg-white text-slate-900 text-base"
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 md:col-span-3 gap-3">
          <div className="space-y-1">
            <label className="block text-xs font-bold uppercase text-slate-700">Format</label>
            <select
              value={paperFormat}
              onChange={(e) => onPaperFormatChange(e.target.value as PaperFormat)}
              className="w-full min-h-[44px] px-2.5 rounded-lg border border-slate-300 bg-white text-slate-900 text-base"
            >
              <option value="A3">A3</option>
              <option value="A4">A4</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-bold uppercase text-slate-700">Sens</label>
            <select
              value={orientation}
              onChange={(e) => onOrientationChange(e.target.value as PaperOrientation)}
              className="w-full min-h-[44px] px-2.5 rounded-lg border border-slate-300 bg-white text-slate-900 text-base"
            >
              <option value="portrait">Portrait</option>
              <option value="landscape">Paysage</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-bold uppercase text-slate-700">Police</label>
            <select
              value={font}
              onChange={(e) =>
                onContentChange(setDocumentDirectives(content, e.target.value as DocFontFamily, size))
              }
              className="w-full min-h-[44px] px-2.5 rounded-lg border border-slate-300 bg-white text-slate-900 text-base"
            >
              <option value="sans">Sans-serif</option>
              <option value="serif">Serif</option>
              <option value="mono">Monospace</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-bold uppercase text-slate-700">Taille</label>
            <select
              value={size}
              onChange={(e) =>
                onContentChange(setDocumentDirectives(content, font, e.target.value as DocFontSize))
              }
              className="w-full min-h-[44px] px-2.5 rounded-lg border border-slate-300 bg-white text-slate-900 text-base"
            >
              <option value="sm">Petit</option>
              <option value="md">Normal</option>
              <option value="lg">Grand</option>
            </select>
          </div>
        </div>
      </div>

      <div className="space-y-2">
        <label className="block text-xs font-bold uppercase text-slate-700">
          Contenu éditable (Markdown sobre)
        </label>
        {isRoi && (
          <p className="text-xs text-slate-600">
            Marqueur dynamique disponible : <code>{REFERENTS_PLACEHOLDER}</code> (remplacé automatiquement par le tableau des référents actifs).
          </p>
        )}

        <DocumentEditorToolbar
          textareaRef={textareaRef}
          content={content}
          isRoi={isRoi}
          showPreview={showPreview}
          onContentChange={onContentChange}
          onTogglePreview={() => setShowPreview((v) => !v)}
        />

        {showPreview ? (
          <div className="min-h-[320px] max-h-[520px] overflow-y-auto p-4 rounded-lg border border-slate-300 bg-white text-black">
            <DocumentContentRenderer content={content} />
          </div>
        ) : (
          <textarea spellCheck={true} lang="fr"
            ref={textareaRef}
            value={content}
            onChange={(e) => onContentChange(e.target.value)}
            rows={14}
            className="w-full p-3 rounded-lg border border-slate-300 bg-white text-slate-900 text-base font-mono leading-relaxed"
          />
        )}
      </div>

      <div className="space-y-1">
        <label className="block text-xs font-bold uppercase text-slate-700">
          Résumé des changements (obligatoire pour publier, affiché dans le bandeau membre)
        </label>
        <input spellCheck={true} lang="fr"
          type="text"
          value={changeSummary}
          onChange={(e) => onChangeSummaryChange(e.target.value)}
          placeholder="Ex. : Mise à jour des horaires d'accès et de l'article 16."
          className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 bg-white text-slate-900 text-base"
        />
      </div>
    </>
  );
}
