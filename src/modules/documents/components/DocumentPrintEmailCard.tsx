'use client';

import React, { useEffect, useState } from 'react';
import { Loader2, Mail, Printer, Save, Send } from 'lucide-react';
import { AdminOfficialDocument, DocumentSlug } from '../schemas/document.schema';
import {
  getPrintShopEmail,
  savePrintShopEmail,
  sendPublishedDocumentsForPrint,
} from '../actions/document-print-email-actions';

interface DocumentPrintEmailCardProps {
  docs: AdminOfficialDocument[];
}

export default function DocumentPrintEmailCard({ docs }: DocumentPrintEmailCardProps) {
  const roiDoc = docs.find((d) => d.slug === 'roi') || null;
  const charteDoc = docs.find((d) => d.slug === 'charte_bienveillance') || null;
  const roiPublished = Boolean(roiDoc && roiDoc.status === 'publie');
  const chartePublished = Boolean(charteDoc && charteDoc.status === 'publie');

  const [email, setEmail] = useState('');
  const [selected, setSelected] = useState<Record<DocumentSlug, boolean>>({
    roi: roiPublished,
    charte_bienveillance: chartePublished,
  });
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [savingEmail, setSavingEmail] = useState(false);
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    getPrintShopEmail().then((res) => {
      if (res.email) setEmail(res.email);
    });
  }, []);

  useEffect(() => {
    setSelected({ roi: roiPublished, charte_bienveillance: chartePublished });
  }, [roiPublished, chartePublished]);

  const chosenSlugs = (Object.entries(selected) as Array<[DocumentSlug, boolean]>)
    .filter(([, checked]) => checked)
    .map(([slug]) => slug);

  const versionSummary = chosenSlugs
    .map((slug) => {
      const doc = slug === 'roi' ? roiDoc : charteDoc;
      if (!doc) return null;
      return `${slug === 'roi' ? 'ROI' : 'Charte'} v${doc.current_version}`;
    })
    .filter(Boolean)
    .join(', ');

  const handleSaveEmail = async () => {
    setSavingEmail(true);
    setFeedback(null);
    const res = await savePrintShopEmail({ email });
    setSavingEmail(false);
    setFeedback(
      res.success
        ? { type: 'ok', text: 'Adresse d’impression enregistrée (partagée entre admins).' }
        : { type: 'err', text: res.error || 'Erreur sauvegarde adresse.' }
    );
  };

  const handleSend = async () => {
    setSending(true);
    setFeedback(null);
    const res = await sendPublishedDocumentsForPrint({ email, slugs: chosenSlugs });
    setSending(false);
    setConfirmOpen(false);
    if (!res.success) {
      setFeedback({ type: 'err', text: res.error || 'Erreur envoi email.' });
      return;
    }
    const modeNote = res.dryRun ? ' (mode dry-run)' : '';
    setFeedback({
      type: 'ok',
      text: `Envoyé à ${email.trim()} : ${(res.sentFiles || []).join(', ')}${modeNote}.`,
    });
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-800">
        <Printer className="w-4 h-4 text-primary" />
        <span>Envoyer pour impression (PDF)</span>
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="copy@copy.be"
            className="w-full min-h-[44px] pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-primary"
          />
        </div>
        <button
          type="button"
          onClick={handleSaveEmail}
          disabled={savingEmail || sending}
          className="min-h-[44px] px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold uppercase tracking-wider text-slate-900 inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
        >
          {savingEmail ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          <span>Enregistrer</span>
        </button>
      </div>

      <div className="flex flex-wrap gap-4 text-xs">
        <label className={`inline-flex items-center gap-2 ${roiPublished ? 'cursor-pointer text-slate-800' : 'opacity-50 cursor-not-allowed text-slate-500'}`}>
          <input
            type="checkbox"
            checked={selected.roi}
            disabled={!roiPublished}
            onChange={(e) => setSelected((prev) => ({ ...prev, roi: e.target.checked }))}
            className="w-4 h-4 accent-primary"
          />
          <span>
            ROI {roiDoc ? `(v${roiDoc.current_version} ${roiPublished ? `${roiDoc.paper_format} ${roiDoc.orientation === 'portrait' ? 'Portrait' : 'Paysage'}` : 'brouillon'})` : ''}
          </span>
        </label>

        <label className={`inline-flex items-center gap-2 ${chartePublished ? 'cursor-pointer text-slate-800' : 'opacity-50 cursor-not-allowed text-slate-500'}`}>
          <input
            type="checkbox"
            checked={selected.charte_bienveillance}
            disabled={!chartePublished}
            onChange={(e) => setSelected((prev) => ({ ...prev, charte_bienveillance: e.target.checked }))}
            className="w-4 h-4 accent-primary"
          />
          <span>
            Charte de Bienveillance {charteDoc ? `(v${charteDoc.current_version} ${chartePublished ? `${charteDoc.paper_format} ${charteDoc.orientation === 'portrait' ? 'Portrait' : 'Paysage'}` : 'brouillon'})` : ''}
          </span>
        </label>
      </div>

      <p className="text-[11px] text-slate-600">
        {versionSummary
          ? `Version publiée envoyée : ${versionSummary} (les brouillons ne sont jamais envoyés).`
          : 'Sélectionnez au moins un document publié à envoyer.'}
      </p>

      {feedback && (
        <div
          className={`p-3 rounded-lg border text-xs font-medium ${
            feedback.type === 'ok'
              ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
              : 'border-red-300 bg-red-50 text-red-800'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {!confirmOpen ? (
        <button
          type="button"
          onClick={() => setConfirmOpen(true)}
          disabled={sending || chosenSlugs.length === 0 || !email.trim()}
          className="min-h-[44px] px-4 py-2 rounded-lg bg-slate-900 text-white hover:bg-slate-800 text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
        >
          <Send className="w-4 h-4" />
          <span>Envoyer pour impression</span>
        </button>
      ) : (
        <div className="p-3 rounded-lg border border-primary/40 bg-primary/10 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-slate-900 font-medium">
            Confirmer l&apos;envoi de <strong>{versionSummary}</strong> à <strong>{email.trim()}</strong> ?
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSend}
              disabled={sending}
              className="min-h-[38px] px-3 py-1.5 rounded bg-primary text-black font-bold uppercase cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-60"
            >
              {sending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Confirmer</span>
            </button>
            <button
              type="button"
              onClick={() => setConfirmOpen(false)}
              disabled={sending}
              className="min-h-[38px] px-3 py-1.5 rounded border border-slate-300 bg-white text-slate-800 font-bold uppercase cursor-pointer"
            >
              Annuler
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
