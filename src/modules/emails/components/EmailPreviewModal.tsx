'use client';

import React, { useEffect, useState } from 'react';
import { X, Send, Eye, Edit3, Users, AlertCircle, CheckCircle2, ShieldCheck } from 'lucide-react';
import ModalPortal from '@/components/ui/ModalPortal';
import { EmailAudienceTarget, resolveAudienceEmails, sendAdminEmail } from '../actions';

interface EmailPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  initialSubject: string;
  initialBody: string;
  audience: EmailAudienceTarget;
  memberId?: string | null;
  onSent?: (msg: string) => void;
}

export default function EmailPreviewModal({
  isOpen,
  onClose,
  title = 'Aperçu avant envoi',
  initialSubject,
  initialBody,
  audience,
  memberId,
  onSent,
}: EmailPreviewModalProps) {
  const [mode, setMode] = useState<'preview' | 'edit'>('preview');
  const [subject, setSubject] = useState(initialSubject);
  const [body, setBody] = useState(initialBody);
  const [recipientCount, setRecipientCount] = useState<number>(0);
  const [loadingCount, setLoadingCount] = useState<boolean>(false);
  const [sending, setSending] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [successMsg, setSuccessMsg] = useState<string>('');

  useEffect(() => {
    if (!isOpen) return;
    setMode('preview');
    setSubject(initialSubject);
    setBody(initialBody);
    setErrorMsg('');
    setSuccessMsg('');
    setLoadingCount(true);
    resolveAudienceEmails(audience, memberId).then((res) => {
      setRecipientCount(res.emails.length);
      if (res.error) setErrorMsg(res.error);
      setLoadingCount(false);
    });
  }, [isOpen, initialSubject, initialBody, audience, memberId]);

  const handleSend = async () => {
    setSending(true);
    setErrorMsg('');
    const res = await sendAdminEmail({ audience, memberId, subject, body });
    setSending(false);
    if (!res.success) {
      setErrorMsg(res.error || 'Échec de l’envoi.');
      return;
    }
    const modeNote = res.dryRun ? ' (mode dry-run — RESEND_API_KEY absente)' : '';
    const bccNote = res.usedBcc ? ' en CCI' : '';
    const msg = `Email traité pour ${res.sentCount} destinataire(s)${bccNote}${modeNote}.`;
    setSuccessMsg(msg);
    if (onSent) onSent(msg);
  };

  if (!isOpen) return null;

  return (
    <ModalPortal isOpen={isOpen} onClose={onClose} overlayClassName="bg-black/85 backdrop-blur-md">
      <div className="w-full max-w-xl bg-[#0f0f0f] border border-[#353535] rounded-2xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
        <div className="p-4 border-b border-[#292929] flex items-center justify-between bg-surface-dim">
          <div>
            <h3 className="font-anybody font-black text-base uppercase text-white sport-skew">{title}</h3>
            <p className="text-[11px] font-mono text-foreground/60 flex items-center gap-1.5 mt-0.5">
              <Users className="w-3 h-3 text-primary" />
              {loadingCount ? 'Calcul destinataires...' : `${recipientCount} destinataire(s)`}
              {recipientCount > 1 && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 text-[10px] font-bold">
                  <ShieldCheck className="w-2.5 h-2.5" /> CCI (RGPD)
                </span>
              )}
            </p>
          </div>
          <button onClick={onClose} className="p-1 text-foreground/50 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 pt-3 flex items-center gap-2 border-b border-[#292929] pb-3 font-mono text-xs">
          <button
            type="button"
            onClick={() => setMode('preview')}
            className={`px-3 py-1 rounded-lg flex items-center gap-1.5 cursor-pointer ${
              mode === 'preview' ? 'bg-primary text-black font-bold' : 'bg-surface border border-[#353535] text-foreground/70'
            }`}
          >
            <Eye className="w-3.5 h-3.5" /> Affichage
          </button>
          <button
            type="button"
            onClick={() => setMode('edit')}
            className={`px-3 py-1 rounded-lg flex items-center gap-1.5 cursor-pointer ${
              mode === 'edit' ? 'bg-primary text-black font-bold' : 'bg-surface border border-[#353535] text-foreground/70'
            }`}
          >
            <Edit3 className="w-3.5 h-3.5" /> Édition
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-3 font-mono text-xs flex-1">
          {errorMsg && (
            <div className="p-2.5 rounded-lg bg-secondary/15 border border-secondary/40 text-secondary flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
          {successMsg && (
            <div className="p-2.5 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-400 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {mode === 'preview' ? (
            <div className="space-y-3">
              <div className="p-3 rounded-lg bg-surface border border-[#353535]">
                <span className="text-[10px] uppercase text-foreground/50 block">Objet</span>
                <p className="text-white font-bold font-sans text-sm mt-0.5">{subject}</p>
              </div>
              <div className="p-4 rounded-lg bg-white text-black font-sans text-sm whitespace-pre-wrap leading-relaxed border border-zinc-300">
                {body}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <label className="block space-y-1">
                <span className="text-[10px] uppercase text-foreground/60">Objet</span>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full bg-background border border-[#353535] rounded-lg px-3 py-2 text-white"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[10px] uppercase text-foreground/60">Contenu</span>
                <textarea
                  rows={10}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  className="w-full bg-background border border-[#353535] rounded-lg px-3 py-2 text-white"
                />
              </label>
            </div>
          )}
        </div>

        <div className="p-4 border-t border-[#292929] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg border border-[#353535] text-foreground/70 hover:text-white text-xs font-mono cursor-pointer"
          >
            {successMsg ? 'Fermer' : 'Annuler'}
          </button>
          {!successMsg && (
            <button
              type="button"
              disabled={sending || recipientCount === 0}
              onClick={handleSend}
              className="premium-btn text-xs px-4 py-2 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span className="transform skew-x-8">{sending ? 'Envoi...' : 'Envoyer'}</span>
            </button>
          )}
        </div>
      </div>
    </ModalPortal>
  );
}
