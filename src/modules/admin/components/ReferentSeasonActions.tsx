'use client';

import React, { useState } from 'react';
import { Check, Mail, ShieldAlert, UserMinus } from 'lucide-react';
import { MemberProfile } from '@/types/models';
import { getEmailTemplateByKey } from '@/modules/emails/template-actions';
import { renderEmailTemplate } from '@/lib/email/resend';
import EmailPreviewModal from '@/modules/emails/components/EmailPreviewModal';
import { confirmReferentForSeason, revokeReferentToVisitor } from '../season-actions';

interface ReferentSeasonActionsProps {
  member: MemberProfile;
  seasonYear: number;
  canEdit: boolean;
  onSuccess: (message: string) => void;
  onError: (message: string) => void;
}

export default function ReferentSeasonActions({
  member,
  seasonYear,
  canEdit,
  onSuccess,
  onError,
}: ReferentSeasonActionsProps) {
  const [loading, setLoading] = useState<'confirm' | 'revoke' | 'email' | null>(null);
  const [emailModal, setEmailModal] = useState<{ subject: string; body: string } | null>(null);

  if (!canEdit) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase border bg-cyan-500/10 text-cyan-300 border-cyan-500/35">
        <ShieldAlert className="w-2.5 h-2.5 shrink-0" />
        <span>Tampon — Confirmation référent {seasonYear} requise</span>
      </span>
    );
  }

  const fullName = `${member.first_name || ''} ${member.last_name || ''}`.trim() || member.email || 'Référent';

  const handleConfirm = async () => {
    setLoading('confirm');
    const res = await confirmReferentForSeason(member.id, seasonYear);
    setLoading(null);
    if (!res.success) {
      onError(res.error || 'Erreur lors de la confirmation du référent.');
      return;
    }
    onSuccess(`${fullName} maintenu(e) comme référent pour ${seasonYear}.`);
  };

  const handleRevoke = async () => {
    const ok = window.confirm(
      `Retirer le rôle référent à ${fullName} et le/la passer en Visiteur ?\nSon accès buvette et son solde éventuel resteront intacts. Pensez à organiser la restitution des clés et accès.`
    );
    if (!ok) return;

    setLoading('revoke');
    const res = await revokeReferentToVisitor(member.id, seasonYear);
    setLoading(null);
    if (!res.success) {
      onError(res.error || 'Erreur lors du retrait du rôle référent.');
      return;
    }
    onSuccess(`${fullName} repassé(e) en Visiteur (buvette et solde inchangés).`);
  };

  const handleOpenEmail = async () => {
    setLoading('email');
    const vars = {
      prenom: member.first_name || '',
      nom: member.last_name || '',
      saison: String(seasonYear),
    };
    const tpl = await getEmailTemplateByKey('referent_season_confirmation');
    const fallbackSubject = `SBC ASBL — Renouvellement de votre rôle de référent ${seasonYear}`;
    const fallbackBody =
      `Bonjour ${vars.prenom} ${vars.nom},\n\n` +
      `La nouvelle saison ${seasonYear} débute et nous faisons le point avec l'ensemble des référents du Seraing Buggy Club.\n\n` +
      `Souhaitez-vous conserver votre rôle de référent pour la saison ${seasonYear} ?\n\n` +
      `Si vous ne souhaitez pas reconduire cet engagement, merci de nous en informer afin que nous puissions convenir ensemble de la restitution des clés et de la clôture des accès liés à ce rôle.\n` +
      `Votre compte buvette ainsi que votre solde éventuel resteront bien entendu intacts.\n\n` +
      `Dans l'attente de votre retour,\nLe Comité — Seraing Buggy Club ASBL`;

    setEmailModal({
      subject: tpl ? renderEmailTemplate(tpl.subject, vars) : fallbackSubject,
      body: tpl ? renderEmailTemplate(tpl.body, vars) : fallbackBody,
    });
    setLoading(null);
  };

  return (
    <>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase border bg-cyan-500/10 text-cyan-300 border-cyan-500/35">
          <ShieldAlert className="w-2.5 h-2.5 shrink-0" />
          <span>Tampon — Confirmation référent {seasonYear} requise</span>
        </span>
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            disabled={loading !== null}
            onClick={handleConfirm}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 text-[10px] font-bold uppercase cursor-pointer disabled:opacity-50"
            title={`Reconduire ${fullName} comme référent pour ${seasonYear}`}
          >
            <Check className="w-2.5 h-2.5" />
            <span>{loading === 'confirm' ? '...' : 'Maintenir'}</span>
          </button>
          <button
            type="button"
            disabled={loading !== null}
            onClick={handleRevoke}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-secondary/15 hover:bg-secondary/25 border border-secondary/35 text-secondary text-[10px] font-bold uppercase cursor-pointer disabled:opacity-50"
            title="Retirer le rôle référent et passer en Visiteur (buvette intacte)"
          >
            <UserMinus className="w-2.5 h-2.5" />
            <span>{loading === 'revoke' ? '...' : 'Retirer'}</span>
          </button>
          <button
            type="button"
            disabled={loading !== null}
            onClick={handleOpenEmail}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-surface hover:bg-surface-high border border-[#353535] text-foreground/80 hover:text-cyan-300 text-[10px] font-bold uppercase cursor-pointer disabled:opacity-50"
            title="Envoyer un e-mail demandant s'il souhaite rester référent"
          >
            <Mail className="w-2.5 h-2.5" />
            <span>{loading === 'email' ? '...' : 'Email'}</span>
          </button>
        </div>
      </div>

      {emailModal && (
        <EmailPreviewModal
          isOpen={true}
          onClose={() => setEmailModal(null)}
          title={`Confirmation référent ${seasonYear}`}
          initialSubject={emailModal.subject}
          initialBody={emailModal.body}
          audience="single"
          category="URGENT_INFO"
          memberId={member.id}
        />
      )}
    </>
  );
}
