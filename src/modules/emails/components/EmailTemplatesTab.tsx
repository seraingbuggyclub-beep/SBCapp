'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { Mail, Save, Eye, Edit3, Send, CheckCircle2, AlertCircle } from 'lucide-react';
import { MemberProfile } from '@/types/models';
import {
  EmailAudienceTarget,
  EmailTemplateItem,
  getEmailTemplates,
  upsertEmailTemplate,
} from '../actions';
import { renderEmailTemplate } from '@/lib/email/resend';
import EmailPreviewModal from './EmailPreviewModal';

interface EmailTemplatesTabProps {
  members: MemberProfile[];
  canEdit: boolean;
}

const SAMPLE_VARS = {
  prenom: 'Philippe',
  nom: 'Servais',
  saison: String(new Date().getFullYear() + 1),
  montant: '85.00',
  date_fin: `31-12-${new Date().getFullYear() + 1}`,
  titre: 'Reprise des roulages',
  contenu: 'La piste est ouverte ce samedi dès 10h00.',
};

export default function EmailTemplatesTab({ members, canEdit }: EmailTemplatesTabProps) {
  const [templates, setTemplates] = useState<EmailTemplateItem[]>([]);
  const [selectedKey, setSelectedKey] = useState<string>('payment_validated');
  const [editorMode, setEditorMode] = useState<'preview' | 'edit'>('edit');
  const [name, setName] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [variables, setVariables] = useState<string[]>([]);
  const [audience, setAudience] = useState<EmailAudienceTarget>('members');
  const [selectedMemberId, setSelectedMemberId] = useState<string>('');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ text: string; type: 'ok' | 'err' } | null>(null);

  const loadTemplates = useCallback(async () => {
    setLoading(true);
    const res = await getEmailTemplates();
    if (res.error) setMsg({ text: res.error, type: 'err' });
    else {
      setTemplates(res.data);
      const current = res.data.find((t) => t.template_key === selectedKey) || res.data[0];
      if (current) {
        setSelectedKey(current.template_key);
        setName(current.name);
        setSubject(current.subject);
        setBody(current.body);
        setVariables(current.available_variables || []);
      }
    }
    setLoading(false);
  }, [selectedKey]);

  useEffect(() => {
    loadTemplates();
  }, [loadTemplates]);

  const handleSelectTemplate = (key: string) => {
    setSelectedKey(key);
    const found = templates.find((t) => t.template_key === key);
    if (found) {
      setName(found.name);
      setSubject(found.subject);
      setBody(found.body);
      setVariables(found.available_variables || []);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    setSaving(true);
    const res = await upsertEmailTemplate({
      template_key: selectedKey,
      name,
      subject,
      body,
      available_variables: variables,
      is_active: true,
    });
    setSaving(false);
    if (!res.success) setMsg({ text: res.error || 'Erreur sauvegarde.', type: 'err' });
    else {
      setMsg({ text: 'Modèle enregistré.', type: 'ok' });
      loadTemplates();
      setTimeout(() => setMsg(null), 3500);
    }
  };

  const previewSubject = renderEmailTemplate(subject, SAMPLE_VARS);
  const previewBody = renderEmailTemplate(body, SAMPLE_VARS);

  return (
    <div className="space-y-6 font-mono text-xs">
      <div className="bg-surface border border-[#353535] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Mail className="w-5 h-5 text-primary" />
          <div>
            <h2 className="font-anybody font-black text-lg uppercase text-white sport-skew">
              Mails &amp; Documents modèles
            </h2>
            <p className="text-foreground/60">
              Édition des modèles transactionnels et envois groupés strictement en CCI (RGPD).
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setEditorMode('preview')}
            className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 cursor-pointer ${
              editorMode === 'preview' ? 'bg-primary text-black font-bold' : 'bg-surface-high border border-[#353535] text-foreground/70'
            }`}
          >
            <Eye className="w-3.5 h-3.5" /> Affichage
          </button>
          <button
            type="button"
            onClick={() => setEditorMode('edit')}
            className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 cursor-pointer ${
              editorMode === 'edit' ? 'bg-primary text-black font-bold' : 'bg-surface-high border border-[#353535] text-foreground/70'
            }`}
          >
            <Edit3 className="w-3.5 h-3.5" /> Édition
          </button>
        </div>
      </div>

      {msg && (
        <div className={`p-3 rounded-xl border flex items-center gap-2 ${msg.type === 'ok' ? 'bg-primary/10 border-primary/30 text-primary' : 'bg-secondary/15 border-secondary/40 text-secondary'}`}>
          {msg.type === 'ok' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
          <span>{msg.text}</span>
        </div>
      )}

      {loading ? (
        <p className="text-foreground/50 py-8 text-center">Chargement des modèles...</p>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-4 space-y-2">
            {templates.map((t) => (
              <button
                key={t.template_key}
                type="button"
                onClick={() => handleSelectTemplate(t.template_key)}
                className={`w-full text-left p-3 rounded-xl border transition-all cursor-pointer ${
                  selectedKey === t.template_key
                    ? 'bg-primary/10 border-primary/50 text-white'
                    : 'bg-surface border-[#353535] text-foreground/70 hover:text-white'
                }`}
              >
                <div className="font-sans font-bold text-xs">{t.name}</div>
                <div className="text-[10px] text-foreground/45 mt-0.5">{t.template_key}</div>
              </button>
            ))}
          </div>

          <form onSubmit={handleSave} className="lg:col-span-8 p-5 rounded-2xl bg-surface border border-[#353535] space-y-4">
            {editorMode === 'edit' ? (
              <>
                <label className="block space-y-1">
                  <span className="text-[10px] uppercase text-foreground/60">Nom du modèle</span>
                  <input type="text" value={name} onChange={(e) => setName(e.target.value)} required className="w-full bg-background border border-[#353535] rounded-lg px-3 py-2 text-white" />
                </label>
                <label className="block space-y-1">
                  <span className="text-[10px] uppercase text-foreground/60">Objet</span>
                  <input type="text" value={subject} onChange={(e) => setSubject(e.target.value)} required className="w-full bg-background border border-[#353535] rounded-lg px-3 py-2 text-white" />
                </label>
                <label className="block space-y-1">
                  <span className="text-[10px] uppercase text-foreground/60">Corps du mail</span>
                  <textarea rows={9} value={body} onChange={(e) => setBody(e.target.value)} required className="w-full bg-background border border-[#353535] rounded-lg px-3 py-2 text-white" />
                </label>
                {variables.length > 0 && (
                  <p className="text-[10px] text-foreground/50">
                    Variables disponibles : {variables.map((v) => `{${v}}`).join(', ')}
                  </p>
                )}
              </>
            ) : (
              <div className="space-y-3">
                <div className="p-3 rounded-lg bg-background border border-[#353535]">
                  <span className="text-[10px] uppercase text-foreground/50 block">Aperçu objet</span>
                  <p className="text-white font-sans font-bold text-sm mt-0.5">{previewSubject}</p>
                </div>
                <div className="p-4 rounded-lg bg-white text-black font-sans text-sm whitespace-pre-wrap leading-relaxed border border-zinc-300">
                  {previewBody}
                </div>
              </div>
            )}

            <div className="pt-3 border-t border-[#353535] flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <select value={audience} onChange={(e) => setAudience(e.target.value as EmailAudienceTarget)} className="bg-background border border-[#353535] rounded-lg px-2.5 py-1.5 text-white">
                  <option value="members">Membres</option>
                  <option value="all">Tous les inscrits</option>
                  <option value="single">1 pilote précis</option>
                </select>
                {audience === 'single' && (
                  <select value={selectedMemberId} onChange={(e) => setSelectedMemberId(e.target.value)} className="bg-background border border-[#353535] rounded-lg px-2.5 py-1.5 text-white max-w-[200px]">
                    <option value="">Choisir pilote...</option>
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>{m.last_name?.toUpperCase()} {m.first_name}</option>
                    ))}
                  </select>
                )}
              </div>

              <div className="flex items-center gap-2">
                {canEdit && (
                  <button type="submit" disabled={saving} className="px-3.5 py-2 rounded-lg bg-surface-high border border-[#353535] hover:border-primary text-white font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50">
                    <Save className="w-3.5 h-3.5" /> {saving ? '...' : 'Sauvegarder'}
                  </button>
                )}
                <button type="button" onClick={() => setPreviewOpen(true)} className="premium-btn text-xs px-4 py-2 flex items-center gap-1.5 cursor-pointer">
                  <Send className="w-3.5 h-3.5" />
                  <span className="transform skew-x-8">Aperçu &amp; Envoyer</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      <EmailPreviewModal
        isOpen={previewOpen}
        onClose={() => setPreviewOpen(false)}
        title="Envoi libre / groupé"
        initialSubject={subject}
        initialBody={body}
        audience={audience}
        memberId={audience === 'single' ? selectedMemberId : null}
        onSent={(text) => setMsg({ text, type: 'ok' })}
      />
    </div>
  );
}
