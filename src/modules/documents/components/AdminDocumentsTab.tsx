'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { FileText, Loader2, Printer, Save, Send, ShieldCheck } from 'lucide-react';
import AdminReferentEngagementEditor from '@/modules/admin/components/AdminReferentEngagementEditor';
import {
  getAdminOfficialDocuments,
  getDocumentVersionHistory,
  publishDocumentAndNotify,
  resolveDocumentAudience,
  saveDocumentDraft,
  DocumentAudienceStats,
} from '../actions/document-admin-actions';
import {
  AdminOfficialDocument,
  DocumentVersionItem,
  PaperFormat,
  PaperOrientation,
} from '../schemas/document.schema';
import DocumentHistoryPanel from './DocumentHistoryPanel';
import DocumentEditorFields from './DocumentEditorFields';
import PublishConfirmBox from './PublishConfirmBox';

export default function AdminDocumentsTab() {
  const [docs, setDocs] = useState<AdminOfficialDocument[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState<'documents' | 'referent'>('documents');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [paperFormat, setPaperFormat] = useState<PaperFormat>('A3');
  const [orientation, setOrientation] = useState<PaperOrientation>('portrait');
  const [changeSummary, setChangeSummary] = useState('');
  const [versions, setVersions] = useState<DocumentVersionItem[]>([]);
  const [audience, setAudience] = useState<DocumentAudienceStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const applyDocToForm = (doc: AdminOfficialDocument) => {
    setSelectedId(doc.id);
    setTitle(doc.draft_title || doc.title);
    setContent(doc.draft_content || doc.content);
    setPaperFormat(doc.draft_paper_format || doc.paper_format);
    setOrientation(doc.draft_orientation || doc.orientation);
    setChangeSummary(doc.draft_change_summary || '');
  };

  const loadHistory = useCallback(async (docId: string) => {
    setLoadingHistory(true);
    const res = await getDocumentVersionHistory(docId);
    setVersions(res.data || []);
    setLoadingHistory(false);
  }, []);

  const loadDocs = useCallback(async () => {
    setLoading(true);
    const [docsRes, audRes] = await Promise.all([
      getAdminOfficialDocuments(),
      resolveDocumentAudience(),
    ]);
    if (docsRes.error) {
      setFeedback({ type: 'err', text: docsRes.error });
    } else {
      setDocs(docsRes.data);
      const current = docsRes.data.find((d) => d.id === selectedId) || docsRes.data[0];
      if (current) {
        applyDocToForm(current);
        loadHistory(current.id);
      }
    }
    setAudience(audRes);
    setLoading(false);
  }, [selectedId, loadHistory]);

  useEffect(() => {
    loadDocs();
  }, [loadDocs]);

  const selectedDoc = docs.find((d) => d.id === selectedId) || null;

  const handleSelectDoc = (doc: AdminOfficialDocument) => {
    setFeedback(null);
    setConfirmOpen(false);
    applyDocToForm(doc);
    loadHistory(doc.id);
  };

  const handleSaveDraft = async () => {
    if (!selectedDoc) return;
    setBusy(true);
    setFeedback(null);
    const res = await saveDocumentDraft({
      id: selectedDoc.id,
      title,
      content,
      paper_format: paperFormat,
      orientation,
      change_summary: changeSummary,
    });
    setBusy(false);
    if (!res.success) {
      setFeedback({ type: 'err', text: res.error || 'Erreur sauvegarde brouillon.' });
      return;
    }
    setFeedback({ type: 'ok', text: 'Brouillon enregistré. Aucune notification envoyée.' });
    loadDocs();
  };

  const handlePublish = async () => {
    if (!selectedDoc) return;
    setBusy(true);
    setFeedback(null);
    const saveRes = await saveDocumentDraft({
      id: selectedDoc.id,
      title,
      content,
      paper_format: paperFormat,
      orientation,
      change_summary: changeSummary,
    });
    if (!saveRes.success) {
      setBusy(false);
      setFeedback({ type: 'err', text: saveRes.error || 'Erreur sauvegarde avant publication.' });
      return;
    }
    const pubRes = await publishDocumentAndNotify({
      id: selectedDoc.id,
      change_summary: changeSummary,
    });
    setBusy(false);
    setConfirmOpen(false);
    if (!pubRes.success) {
      setFeedback({ type: 'err', text: pubRes.error || 'Erreur publication.' });
      return;
    }
    const modeNote = pubRes.dryRun ? ' (mode dry-run email)' : '';
    setFeedback({
      type: 'ok',
      text: `Version ${pubRes.version} publiée. ${pubRes.sentCount || 0} destinataire(s) notifié(s)${modeNote}.`,
    });
    loadDocs();
  };

  if (loading) {
    return (
      <div className="p-6 rounded-xl border border-slate-200 bg-white text-sm text-slate-600 flex items-center gap-2">
        <Loader2 className="w-4 h-4 animate-spin" />
        <span>Chargement des documents officiels...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6 text-slate-900">
      <div className="flex flex-wrap gap-2">
        {docs.map((doc) => (
          <button
            key={doc.id}
            type="button"
            onClick={() => {
              setActiveSection('documents');
              handleSelectDoc(doc);
            }}
            className={`min-h-[44px] px-4 py-2 rounded-lg border text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer transition-colors ${
              activeSection === 'documents' && doc.id === selectedDoc?.id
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
          onClick={() => setActiveSection('referent')}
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

      {activeSection === 'referent' ? (
        <AdminReferentEngagementEditor />
      ) : (
        <>
          {feedback && (
        <div
          className={`p-3.5 rounded-lg border text-xs font-medium ${
            feedback.type === 'ok'
              ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
              : 'border-red-300 bg-red-50 text-red-800'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {selectedDoc && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6 space-y-4">
          <DocumentEditorFields
            isRoi={selectedDoc.slug === 'roi'}
            title={title}
            content={content}
            paperFormat={paperFormat}
            orientation={orientation}
            changeSummary={changeSummary}
            onTitleChange={setTitle}
            onContentChange={setContent}
            onPaperFormatChange={setPaperFormat}
            onOrientationChange={setOrientation}
            onChangeSummaryChange={setChangeSummary}
          />

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={handleSaveDraft}
              disabled={busy}
              className="min-h-[44px] px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              <span>Enregistrer le brouillon</span>
            </button>

            <button
              type="button"
              onClick={() => setConfirmOpen((v) => !v)}
              disabled={busy}
              className="min-h-[44px] px-4 py-2 rounded-lg bg-primary text-black hover:bg-primary/90 text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <Send className="w-4 h-4" />
              <span>Publier et notifier</span>
            </button>

            <Link
              href={`/documents/${selectedDoc.slug}/print?mode=draft&from=admin`}
              className="min-h-[44px] px-4 py-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-900 text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2"
            >
              <Printer className="w-4 h-4" />
              <span>Aperçu / Export PDF</span>
            </Link>
          </div>

          {confirmOpen && (
            <PublishConfirmBox
              audience={audience}
              busy={busy}
              onConfirm={handlePublish}
              onCancel={() => setConfirmOpen(false)}
            />
          )}
        </div>
      )}

          <DocumentHistoryPanel versions={versions} loading={loadingHistory} />
        </>
      )}
    </div>
  );
}
