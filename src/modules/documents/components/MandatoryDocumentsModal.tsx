'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, FileText, Loader2, LogOut, ShieldAlert } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useSimulation } from '@/modules/admin/contexts/SimulationContext';
import { getPublishedDocumentBySlug, getPublishedDocuments } from '../actions/document-read-actions';
import { acceptOfficialDocument } from '../actions/document-accept-actions';
import { incrementDocModalView } from '../actions/doc-modal-view-action';

const SESSION_COUNTED_KEY = 'sbc_doc_modal_counted_v1';

interface MandatoryDocumentsModalProps {
  previewMode?: boolean;
  onClosePreview?: () => void;
}

interface ModalDocEntry {
  id: string;
  slug: 'roi' | 'charte_bienveillance';
  title: string;
  version: number;
  changeSummary: string | null;
}

export default function MandatoryDocumentsModal({
  previewMode = false,
  onClosePreview,
}: MandatoryDocumentsModalProps = {}) {
  const { user, loading, pendingDocuments, refresh, signOut } = useAuth();
  const { simulatedProfile } = useSimulation();

  const [previewDocs, setPreviewDocs] = useState<ModalDocEntry[]>([]);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!previewMode) return;
    let active = true;
    setPreviewLoading(true);
    getPublishedDocuments().then((docs) => {
      if (!active) return;
      setPreviewDocs(
        docs.map((d) => ({
          id: d.id,
          slug: d.slug,
          title: d.title,
          version: d.current_version,
          changeSummary: d.change_summary,
        }))
      );
      setPreviewLoading(false);
    });
    return () => {
      active = false;
    };
  }, [previewMode]);

  const activeDocs: ModalDocEntry[] = previewMode ? previewDocs : pendingDocuments;
  const shouldShow = previewMode
    ? true
    : Boolean(!loading && user && !simulatedProfile && pendingDocuments.length > 0);
  const [activeSlug, setActiveSlug] = useState<'roi' | 'charte_bienveillance' | null>(null);
  const [contentBySlug, setContentBySlug] = useState<Record<string, string>>({});
  const [loadingSlug, setLoadingSlug] = useState<string | null>(null);
  const [checkedByDocId, setCheckedByDocId] = useState<Record<string, boolean>>({});
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const countedRef = useRef(false);

  // Sélectionner le premier document manquant
  useEffect(() => {
    if (!shouldShow || activeDocs.length === 0) {
      setActiveSlug(null);
      return;
    }
    if (!activeSlug || !activeDocs.some((d) => d.slug === activeSlug)) {
      setActiveSlug(activeDocs[0].slug);
    }
  }, [shouldShow, activeDocs, activeSlug]);

  // Bloquer la touche Échap tant que la modale est affichée (sauf en aperçu admin)
  useEffect(() => {
    if (!shouldShow) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (previewMode && onClosePreview) {
          onClosePreview();
          return;
        }
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      document.body.style.overflow = '';
    };
  }, [shouldShow, previewMode, onClosePreview]);

  // Incrémenter 1× par session d'onglet (sessionStorage) + protection StrictMode (useRef)
  useEffect(() => {
    if (previewMode || !shouldShow || !user) return;
    if (countedRef.current) return;
    try {
      const storageKey = `${SESSION_COUNTED_KEY}:${user.id}`;
      if (window.sessionStorage.getItem(storageKey)) {
        countedRef.current = true;
        return;
      }
      countedRef.current = true;
      window.sessionStorage.setItem(storageKey, '1');
    } catch {
      countedRef.current = true;
    }
    void incrementDocModalView();
  }, [shouldShow, user]);

  // Charger le texte complet du document actif
  useEffect(() => {
    if (!shouldShow || !activeSlug) return;
    if (contentBySlug[activeSlug]) return;

    let active = true;
    setLoadingSlug(activeSlug);
    getPublishedDocumentBySlug(activeSlug).then((res) => {
      if (!active) return;
      setContentBySlug((prev) => ({
        ...prev,
        [activeSlug]: res.resolvedContent || res.document?.content || 'Contenu indisponible.',
      }));
      setLoadingSlug(null);
    });
    return () => {
      active = false;
    };
  }, [shouldShow, activeSlug, contentBySlug]);

  if (!mounted || !shouldShow) return null;

  if (previewMode && previewLoading) {
    return createPortal(
      <div className="fixed inset-0 z-[9999] bg-black/85 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
        <div className="my-auto px-6 py-4 rounded-xl bg-slate-900 border border-primary/50 flex items-center gap-2 text-xs font-mono text-white shadow-2xl">
          <Loader2 className="w-4 h-4 animate-spin text-primary" />
          <span>Chargement de l&apos;aperçu...</span>
        </div>
      </div>,
      document.body
    );
  }

  if (activeDocs.length === 0) {
    if (!previewMode) return null;
    return createPortal(
      <div className="fixed inset-0 z-[9999] bg-black/85 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
        <div className="my-auto p-6 rounded-xl bg-slate-900 border border-[#353535] space-y-3 text-xs font-mono text-center max-w-sm shadow-2xl">
          <p className="text-foreground/80">Aucun document officiel publié pour le moment.</p>
          <button
            type="button"
            onClick={onClosePreview}
            className="px-4 py-2 rounded-lg bg-primary text-black font-bold uppercase cursor-pointer"
          >
            Fermer l&apos;aperçu
          </button>
        </div>
      </div>,
      document.body
    );
  }

  const activeDoc =
    activeDocs.find((d) => d.slug === activeSlug) || activeDocs[0];
  const isChecked = Boolean(checkedByDocId[activeDoc.id]);
  const isSubmitting = submittingId === activeDoc.id;

  const handleValidate = async () => {
    if (!isChecked) return;
    if (previewMode) {
      setErrorMsg('Mode aperçu admin : aucune validation enregistrée ni compteur incrémenté.');
      return;
    }
    setSubmittingId(activeDoc.id);
    setErrorMsg(null);

    const res = await acceptOfficialDocument({
      document_id: activeDoc.id,
      version: activeDoc.version,
    });

    setSubmittingId(null);
    if (!res.success) {
      setErrorMsg(res.error || 'Erreur lors de la validation.');
      return;
    }

    await refresh();
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Validation obligatoire des documents officiels"
      className="fixed inset-0 z-[9999] bg-black/85 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="my-auto w-full max-w-3xl max-h-[90vh] bg-slate-900 border-2 border-primary/60 rounded-2xl shadow-[0_0_60px_rgba(0,0,0,0.95)] flex flex-col overflow-hidden">
        {/* En-tête */}
        <div className="p-4 sm:p-5 border-b border-[#292929] bg-surface-dim flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <ShieldAlert className="w-5 h-5 text-primary shrink-0 mt-0.5" />
            <div className="min-w-0">
              <h2 className="font-anybody font-black text-base sm:text-lg uppercase tracking-tight text-white sport-skew">
                {previewMode
                  ? 'Aperçu — Validation obligatoire ROI / Charte'
                  : 'Validation obligatoire pour accéder à SBC App'}
              </h2>
              <p className="text-[11px] font-mono text-foreground/65 mt-0.5">
                {previewMode
                  ? 'Mode aperçu administrateur : aucun compteur incrémenté, aucune validation enregistrée.'
                  : activeDocs.length > 1
                  ? `${activeDocs.length} documents officiels à lire et valider avant de continuer.`
                  : '1 document officiel à lire et valider avant de continuer.'}
              </p>
            </div>
          </div>
          {previewMode && (
            <button
              type="button"
              onClick={onClosePreview}
              className="px-3 py-1.5 rounded-lg bg-surface hover:bg-surface-high border border-[#353535] text-[11px] font-mono text-white cursor-pointer shrink-0"
            >
              Fermer l&apos;aperçu
            </button>
          )}
        </div>

        {/* Onglets si plusieurs documents manquants */}
        {activeDocs.length > 1 && (
          <div className="px-4 sm:px-5 pt-3 flex flex-wrap gap-2 border-b border-[#292929] pb-3 bg-background/50">
            {activeDocs.map((doc) => {
              const isActive = doc.id === activeDoc.id;
              return (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setActiveSlug(doc.slug);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold uppercase tracking-wider border flex items-center gap-1.5 cursor-pointer transition-colors ${
                    isActive
                      ? 'bg-primary text-black border-primary'
                      : 'bg-surface border-[#353535] text-foreground/75 hover:text-white'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {doc.slug === 'roi' ? 'ROI' : 'Charte'} (v{doc.version})
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Contenu complet du document */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-3 font-sans text-xs sm:text-sm text-foreground/85 leading-relaxed">
          <div className="font-anybody font-bold text-white uppercase text-sm sm:text-base">
            {activeDoc.title} (version {activeDoc.version})
          </div>

          {activeDoc.changeSummary && (
            <div className="p-3 rounded-lg bg-primary/10 border border-primary/30 text-xs font-mono text-primary/95">
              <strong>Résumé :</strong> {activeDoc.changeSummary}
            </div>
          )}

          {loadingSlug === activeDoc.slug ? (
            <div className="py-12 flex items-center justify-center gap-2 text-xs font-mono text-foreground/55">
              <Loader2 className="w-4 h-4 animate-spin text-primary" />
              <span>Chargement du document...</span>
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-background border border-[#353535] whitespace-pre-wrap text-xs sm:text-[13px] text-zinc-200 max-h-[42vh] overflow-y-auto">
              {contentBySlug[activeDoc.slug] || ''}
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-lg bg-secondary/15 border border-secondary/40 text-secondary text-xs font-mono">
              {errorMsg}
            </div>
          )}
        </div>

        {/* Pied : case à cocher + validation + déconnexion */}
        <div className="p-4 sm:p-5 border-t border-[#292929] bg-surface-dim space-y-3">
          <label className="flex items-start gap-2.5 text-xs font-mono text-white cursor-pointer">
            <input
              type="checkbox"
              checked={isChecked}
              onChange={(e) =>
                setCheckedByDocId((prev) => ({
                  ...prev,
                  [activeDoc.id]: e.target.checked,
                }))
              }
              className="mt-0.5 accent-primary w-4 h-4 shrink-0"
            />
            <span>
              J&apos;ai lu et j&apos;accepte le document{' '}
              <strong>
                {activeDoc.title} (v{activeDoc.version})
              </strong>
              .
            </span>
          </label>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            {previewMode ? (
              <button
                type="button"
                onClick={onClosePreview}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-surface hover:bg-surface-high border border-[#353535] text-[11px] font-mono text-white cursor-pointer"
              >
                <span>Fermer l&apos;aperçu</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void signOut()}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-surface hover:bg-surface-high border border-[#353535] text-[11px] font-mono text-foreground/65 hover:text-white cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Se déconnecter</span>
              </button>
            )}

            <button
              type="button"
              disabled={!isChecked || isSubmitting}
              onClick={handleValidate}
              className="premium-btn min-h-[42px] px-5 py-2 text-xs inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45"
            >
              {isSubmitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              <span className="transform skew-x-8">
                {isSubmitting ? 'Validation...' : `Valider (${activeDoc.slug === 'roi' ? 'ROI' : 'Charte'})`}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
