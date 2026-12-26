'use client';

import React from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Eye,
  Heading2,
  Heading3,
  Italic,
  List,
  Pencil,
  Table2,
  Underline,
  Users,
} from 'lucide-react';
import { REFERENTS_PLACEHOLDER } from '../schemas/document.schema';

interface DocumentEditorToolbarProps {
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  content: string;
  isRoi: boolean;
  showPreview: boolean;
  onContentChange: (value: string) => void;
  onTogglePreview: () => void;
}

export default function DocumentEditorToolbar({
  textareaRef,
  content,
  isRoi,
  showPreview,
  onContentChange,
  onTogglePreview,
}: DocumentEditorToolbarProps) {
  const applyEdit = (updater: (before: string, selected: string, after: string) => {
    text: string;
    selectStart: number;
    selectEnd: number;
  }) => {
    const el = textareaRef.current;
    if (!el || showPreview) return;

    const start = el.selectionStart ?? content.length;
    const end = el.selectionEnd ?? content.length;
    const next = updater(content.slice(0, start), content.slice(start, end), content.slice(end));

    onContentChange(next.text);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(next.selectStart, next.selectEnd);
    });
  };

  const wrapSelection = (marker: string, fallback: string) => {
    applyEdit((before, selected, after) => {
      const inner = selected || fallback;
      const inserted = `${marker}${inner}${marker}`;
      return {
        text: `${before}${inserted}${after}`,
        selectStart: before.length + marker.length,
        selectEnd: before.length + marker.length + inner.length,
      };
    });
  };

  const prefixLine = (prefix: string, fallback: string) => {
    applyEdit((before, selected, after) => {
      const needNewline = before.length > 0 && !before.endsWith('\n') ? '\n' : '';
      const inner = selected || fallback;
      const startPos = before.length + needNewline.length + prefix.length;
      return {
        text: `${before}${needNewline}${prefix}${inner}${after}`,
        selectStart: startPos,
        selectEnd: startPos + inner.length,
      };
    });
  };

  const applyAlignment = (align: 'left' | 'center' | 'right') => {
    applyEdit((before, selected, after) => {
      const stripped = selected.replace(/^\[(left|center|right)\]([\s\S]*)\[\/\1\]$/, '$2');
      if (align === 'left') {
        const inner = stripped || 'Texte aligné à gauche';
        return {
          text: `${before}${inner}${after}`,
          selectStart: before.length,
          selectEnd: before.length + inner.length,
        };
      }
      const inner = stripped || (align === 'center' ? 'Texte centré' : 'Texte aligné à droite');
      const open = `[${align}]`;
      const close = `[/${align}]`;
      return {
        text: `${before}${open}${inner}${close}${after}`,
        selectStart: before.length + open.length,
        selectEnd: before.length + open.length + inner.length,
      };
    });
  };

  const insertBlock = (snippet: string) => {
    applyEdit((before, _selected, after) => {
      const lead = before.length === 0 ? '' : before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n';
      const trail = after.startsWith('\n') ? '' : '\n';
      const inserted = `${lead}${snippet}${trail}`;
      const caret = before.length + inserted.length;
      return { text: `${before}${inserted}${after}`, selectStart: caret, selectEnd: caret };
    });
  };

  const btnClass =
    'min-h-[44px] min-w-[44px] px-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-900 inline-flex items-center justify-center gap-1.5 text-xs font-bold transition-colors cursor-pointer disabled:opacity-40';

  return (
    <div className="flex flex-wrap items-center gap-1.5 p-2 rounded-lg border border-slate-200 bg-slate-50">
      <button type="button" onClick={() => prefixLine('## ', 'Titre de section')} disabled={showPreview} title="Titre H2" aria-label="Titre H2" className={btnClass}>
        <Heading2 className="w-4 h-4 shrink-0" />
      </button>
      <button type="button" onClick={() => prefixLine('### ', 'Sous-titre')} disabled={showPreview} title="Titre H3" aria-label="Titre H3" className={btnClass}>
        <Heading3 className="w-4 h-4 shrink-0" />
      </button>
      <button type="button" onClick={() => wrapSelection('**', 'texte en gras')} disabled={showPreview} title="Gras" aria-label="Gras" className={btnClass}>
        <Bold className="w-4 h-4 shrink-0" />
      </button>
      <button type="button" onClick={() => wrapSelection('*', 'texte en italique')} disabled={showPreview} title="Italique" aria-label="Italique" className={btnClass}>
        <Italic className="w-4 h-4 shrink-0" />
      </button>
      <button type="button" onClick={() => wrapSelection('__', 'texte souligné')} disabled={showPreview} title="Souligné" aria-label="Souligné" className={btnClass}>
        <Underline className="w-4 h-4 shrink-0" />
      </button>
      <button type="button" onClick={() => applyAlignment('left')} disabled={showPreview} title="Aligner à gauche" aria-label="Aligner à gauche" className={btnClass}>
        <AlignLeft className="w-4 h-4 shrink-0" />
      </button>
      <button type="button" onClick={() => applyAlignment('center')} disabled={showPreview} title="Centrer" aria-label="Centrer" className={btnClass}>
        <AlignCenter className="w-4 h-4 shrink-0" />
      </button>
      <button type="button" onClick={() => applyAlignment('right')} disabled={showPreview} title="Aligner à droite" aria-label="Aligner à droite" className={btnClass}>
        <AlignRight className="w-4 h-4 shrink-0" />
      </button>
      <button type="button" onClick={() => prefixLine('- ', 'Élément de liste')} disabled={showPreview} title="Liste à puces" aria-label="Liste à puces" className={btnClass}>
        <List className="w-4 h-4 shrink-0" />
      </button>
      <button
        type="button"
        onClick={() => insertBlock('| Colonne 1 | Colonne 2 |\n| --- | --- |\n| Valeur 1 | Valeur 2 |')}
        disabled={showPreview}
        title="Insérer un tableau"
        className={btnClass}
      >
        <Table2 className="w-4 h-4 shrink-0" />
        <span className="hidden sm:inline">Tableau</span>
      </button>

      {isRoi && (
        <button
          type="button"
          onClick={() => insertBlock(REFERENTS_PLACEHOLDER)}
          disabled={showPreview}
          title="Insérer la liste dynamique des référents"
          className="min-h-[44px] px-3 rounded-lg border border-primary/50 bg-primary/15 hover:bg-primary/25 text-slate-900 inline-flex items-center justify-center gap-1.5 text-xs font-bold transition-colors cursor-pointer disabled:opacity-40"
        >
          <Users className="w-4 h-4 shrink-0" />
          <span>Référents</span>
        </button>
      )}

      <button
        type="button"
        onClick={onTogglePreview}
        title={showPreview ? 'Revenir à l’éditeur' : 'Aperçu rapide'}
        className={`min-h-[44px] px-3 rounded-lg border inline-flex items-center justify-center gap-1.5 text-xs font-bold transition-colors cursor-pointer ml-auto ${
          showPreview
            ? 'border-slate-900 bg-slate-900 text-white hover:bg-slate-800'
            : 'border-slate-300 bg-white text-slate-900 hover:bg-slate-100'
        }`}
      >
        {showPreview ? (
          <>
            <Pencil className="w-4 h-4 shrink-0" />
            <span>Éditer</span>
          </>
        ) : (
          <>
            <Eye className="w-4 h-4 shrink-0" />
            <span>Aperçu rapide</span>
          </>
        )}
      </button>
    </div>
  );
}
