'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { ShieldCheck, Users, CheckCircle2, AlertCircle, Send, Mail, RefreshCw, Eye, Edit3 } from 'lucide-react';
import { EmailCategory, EmailLogItem, MemberProfile } from '@/types/models';
import {
  EmailAudienceStats,
  EmailAudienceTarget,
  getEmailLogs,
  resolveAudienceStats,
  sendAdminEmail,
} from '../actions';
import EmailHtmlPreview from './EmailHtmlPreview';

interface BulkEmailAndLogsViewProps {
  members: MemberProfile[];
}

export default function BulkEmailAndLogsView({ members }: BulkEmailAndLogsViewProps) {
  const [audience, setAudience] = useState<EmailAudienceTarget>('members');
  const [category, setCategory] = useState<EmailCategory>('CLUB_NEWS');
  const [memberId, setMemberId] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [mode, setMode] = useState<'edit' | 'preview'>('edit');
  const [stats, setStats] = useState<EmailAudienceStats | null>(null);
  const [logs, setLogs] = useState<EmailLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    const [audRes, logsRes] = await Promise.all([
      resolveAudienceStats({ audience, category, memberId: audience === 'single' && memberId ? memberId : null }),
      getEmailLogs(),
    ]);
    setStats(audRes);
    if (logsRes.data) setLogs(logsRes.data);
    setLoading(false);
  }, [audience, category, memberId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetCount = stats?.count || 0;
    if (targetCount === 0 || !subject.trim() || !body.trim()) return;
    if (!confirm(`Confirmez-vous l'envoi sécurisé en CCI à ${targetCount} destinataire(s) ?`)) return;

    setSending(true);
    setMsg(null);
    const res = await sendAdminEmail({
      audience,
      category,
      memberId: audience === 'single' && memberId ? memberId : null,
      subject,
      body,
    });
    setSending(false);

    if (!res.success) {
      setMsg({ type: 'err', text: res.error || 'Erreur lors de l’envoi.' });
      return;
    }
    const modeNote = res.dryRun ? ' (mode dry-run, RESEND_API_KEY absente)' : '';
    const bccNote = res.usedBcc ? ' en CCI' : '';
    setMsg({ type: 'ok', text: `Envoi traité pour ${res.sentCount} destinataire(s)${bccNote}${modeNote} et consigné dans email_logs.` });
    setSubject('');
    setBody('');
    loadData();
  };

  return (
    <div className="space-y-5">
      <div className="p-4 rounded-xl bg-surface border border-primary/40 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-primary/15 text-primary border border-primary/30 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <strong className="font-anybody font-black text-sm uppercase text-white block sport-skew">
              Envoi protégé Resend CCI &amp; Filtre Blacklist
            </strong>
            <p className="text-[11px] text-foreground/60">
              Les adresses ne sont jamais visibles entre elles (CCI). La table blacklist est exclue dans tous les cas, et les mentions légales ASBL sont injectées automatiquement.
            </p>
          </div>
        </div>
        <button type="button" onClick={loadData} disabled={loading} className="p-2 rounded-lg bg-background border border-[#353535] text-foreground/70 hover:text-white cursor-pointer" title="Actualiser">
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {msg && (
        <div className={`p-3 rounded-xl border flex items-center justify-between ${msg.type === 'ok' ? 'bg-primary/10 border-primary/30 text-primary' : 'bg-secondary/15 border-secondary/40 text-secondary'}`}>
          <div className="flex items-center gap-2">
            {msg.type === 'ok' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
            <span>{msg.text}</span>
          </div>
          <button type="button" onClick={() => setMsg(null)} className="text-foreground/50 hover:text-white cursor-pointer">x</button>
        </div>
      )}

      <form onSubmit={handleSend} className="p-5 rounded-2xl bg-surface border border-[#353535] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#353535] pb-3">
          <div className="flex items-center gap-2">
            <Mail className="w-4 h-4 text-primary" />
            <h3 className="font-anybody font-black text-sm uppercase text-white">Composer une communication</h3>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span className="inline-flex items-center gap-1.5 bg-background border border-[#353535] px-2.5 py-1 rounded-lg text-white font-bold">
              <Users className="w-3.5 h-3.5 text-primary" />
              {loading ? '...' : `${stats?.count || 0} ciblé(s)`}
            </span>
            <span className="bg-background border border-[#353535] px-2 py-1 rounded-lg text-foreground/60">
              {stats?.excludedOptOut || 0} opt-out exclu(s)
            </span>
            <span className="bg-secondary/10 border border-secondary/30 px-2 py-1 rounded-lg text-secondary">
              {stats?.excludedBlacklist || 0} blacklisté(s) exclu(s)
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <label className="space-y-1">
            <span className="text-[10px] uppercase text-foreground/60 block">Catégorie RGPD *</span>
            <select value={category} onChange={(e) => setCategory(e.target.value as EmailCategory)} className="w-full bg-background border border-[#353535] rounded-xl px-3 py-2 text-white">
              <option value="CLUB_NEWS">Infos club / Newsletter (opt-in)</option>
              <option value="EVENTS">Courses &amp; événements (opt-in)</option>
              <option value="URGENT_INFO">Info urgente / obligatoire ASBL</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-[10px] uppercase text-foreground/60 block">Audience *</span>
            <select value={audience} onChange={(e) => setAudience(e.target.value as EmailAudienceTarget)} className="w-full bg-background border border-[#353535] rounded-xl px-3 py-2 text-white">
              <option value="members">Membres (member, referent, admin)</option>
              <option value="all">Tous les inscrits</option>
              <option value="single">1 pilote précis</option>
            </select>
          </label>
          {audience === 'single' && (
            <label className="space-y-1">
              <span className="text-[10px] uppercase text-foreground/60 block">Pilote *</span>
              <select value={memberId} onChange={(e) => setMemberId(e.target.value)} className="w-full bg-background border border-[#353535] rounded-xl px-3 py-2 text-white">
                <option value="">Choisir pilote...</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>{m.last_name?.toUpperCase()} {m.first_name}</option>
                ))}
              </select>
            </label>
          )}
        </div>

        <label className="block space-y-1">
          <span className="text-[10px] uppercase text-foreground/60">Objet *</span>
          <input spellCheck={true} lang="fr" type="text" value={subject} onChange={(e) => setSubject(e.target.value)} required placeholder="Ex: Convocation AG 2026" className="w-full bg-background border border-[#353535] rounded-xl px-3 py-2 text-white font-sans" />
        </label>

        {mode === 'edit' ? (
          <label className="block space-y-1">
            <span className="text-[10px] uppercase text-foreground/60">Message *</span>
            <textarea spellCheck={true} lang="fr" rows={6} value={body} onChange={(e) => setBody(e.target.value)} required placeholder="Bonjour chers pilotes," className="w-full bg-background border border-[#353535] rounded-xl p-3 text-white font-sans text-xs" />
          </label>
        ) : (
          <EmailHtmlPreview subject={subject} body={body} category={category} heightClassName="h-[460px]" />
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setMode(mode === 'preview' ? 'edit' : 'preview')}
            className="px-3.5 py-2 rounded-lg bg-surface-high border border-[#353535] hover:border-primary text-white font-bold flex items-center gap-1.5 cursor-pointer"
          >
            {mode === 'preview' ? (
              <><Edit3 className="w-3.5 h-3.5" /> Édition</>
            ) : (
              <><Eye className="w-3.5 h-3.5" /> Aperçu HTML</>
            )}
          </button>
          <button type="submit" disabled={sending || (stats?.count || 0) === 0} className="premium-btn text-xs px-6 py-2.5 flex items-center gap-2 cursor-pointer disabled:opacity-50">
            <Send className="w-4 h-4" />
            <span className="transform skew-x-8">{sending ? 'Envoi en cours...' : `Envoyer à ${stats?.count || 0} destinataire(s)`}</span>
          </button>
        </div>
      </form>

      <div className="p-5 rounded-2xl bg-surface border border-[#353535] space-y-3">
        <div className="flex items-center justify-between border-b border-[#353535] pb-2">
          <h4 className="font-anybody font-bold text-xs uppercase text-white">Historique des 20 derniers envois</h4>
          <span className="text-[10px] text-foreground/40">{logs.length} entrée(s)</span>
        </div>
        {logs.length === 0 ? (
          <p className="text-foreground/40 py-4 text-center">Aucun envoi journalisé pour le moment.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#353535] text-[10px] text-foreground/50 uppercase">
                  <th className="py-2">Date</th>
                  <th className="py-2">Objet</th>
                  <th className="py-2">Catégorie</th>
                  <th className="py-2 text-right">Destinataires</th>
                  <th className="py-2 text-right">Expéditeur</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#353535]/40">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-surface-high/30">
                    <td className="py-2 text-foreground/80 whitespace-nowrap">{new Date(log.sent_at).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</td>
                    <td className="py-2 text-white font-bold font-sans">{log.subject}</td>
                    <td className="py-2 text-foreground/60 text-[10px] uppercase">{log.category}</td>
                    <td className="py-2 text-right font-bold text-primary">{log.recipients_count}</td>
                    <td className="py-2 text-right text-foreground/60">{log.sender ? `${log.sender.first_name} ${log.sender.last_name}` : 'Admin'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
