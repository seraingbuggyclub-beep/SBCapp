'use client';

import React, { useState } from 'react';
import { CheckCircle2, Loader2, Plus, Trash2, Users } from 'lucide-react';
import { useClubSettings } from '@/hooks/useClubSettings';
import {
  createTeamRegistration,
  CreatedTeamSummary,
} from '../actions/team-registration-actions';
import type { TeamMemberInput, TeamPaymentMode } from '../schemas/team-registration.schema';
import TeamQrPaymentCard from './TeamQrPaymentCard';

interface TeamRegistrationFormProps {
  eventId: string;
  categories: string[];
  members?: Array<{ id: string; full_name: string }>;
  onSuccess?: (summary: CreatedTeamSummary) => void;
}

export default function TeamRegistrationForm({
  eventId,
  categories,
  members = [],
  onSuccess,
}: TeamRegistrationFormProps) {
  const { settings } = useClubSettings();
  const [categoryName, setCategoryName] = useState(categories[0] || '');
  const [teamName, setTeamName] = useState('');
  const [paymentMode, setPaymentMode] = useState<TeamPaymentMode>('global');
  const [pilots, setPilots] = useState<TeamMemberInput[]>([
    { display_name: '', member_id: null, license_number: null },
    { display_name: '', member_id: null, license_number: null },
  ]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<CreatedTeamSummary | null>(null);

  const addPilot = () => {
    setPilots((prev) => [...prev, { display_name: '', member_id: null, license_number: null }]);
  };

  const removePilot = (idx: number) => {
    if (pilots.length <= 2) return;
    setPilots((prev) => prev.filter((_, i) => i !== idx));
  };

  const updatePilot = (idx: number, patch: Partial<TeamMemberInput>) => {
    setPilots((prev) => prev.map((p, i) => (i === idx ? { ...p, ...patch } : p)));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    const res = await createTeamRegistration({
      event_id: eventId,
      category_name: categoryName,
      team_name: teamName,
      payment_mode: paymentMode,
      members: pilots,
    });
    setSubmitting(false);
    if (!res.success || !res.summary) {
      setError(res.error || 'Impossible d’enregistrer l’équipe.');
      return;
    }
    setSummary(res.summary);
    onSuccess?.(res.summary);
  };

  if (summary) {
    return (
      <div className="p-4 sm:p-5 rounded-xl bg-surface border border-emerald-500/40 space-y-4">
        <div className="flex items-start gap-2.5 text-emerald-200 text-xs">
          <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold uppercase text-sm text-white">
              Équipe {summary.team_name} enregistrée
            </p>
            <p className="text-foreground/75 mt-0.5">
              Catégorie : {summary.category_name} | Mode :{' '}
              {summary.payment_mode === 'global' ? 'paiement global' : 'paiement par pilote'}.
            </p>
          </div>
        </div>

        <div className="space-y-3">
          {summary.payments.map((p) => (
            <TeamQrPaymentCard
              key={p.id}
              label={p.label}
              amount={p.amount}
              communication={p.communication}
              beneficiaryName={settings.club_name}
              iban={settings.bank_iban}
            />
          ))}
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="p-4 sm:p-5 rounded-xl bg-surface border border-[#353535] space-y-4 text-xs">
      <div className="flex items-center gap-2 text-sm font-bold uppercase text-white">
        <Users className="w-4 h-4 text-primary" />
        <span>Inscription équipe (Endurance)</span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="space-y-1">
          <span className="text-[10px] font-mono uppercase text-foreground/60 block">Nom de l&apos;équipe *</span>
          <input
            required
            value={teamName}
            onChange={(e) => setTeamName(e.target.value)}
            placeholder="Ex: Seraing Racing Team"
            className="w-full bg-background border border-[#353535] rounded px-3 py-2 text-white"
          />
        </label>

        <label className="space-y-1">
          <span className="text-[10px] font-mono uppercase text-foreground/60 block">Catégorie *</span>
          <select
            required
            value={categoryName}
            onChange={(e) => setCategoryName(e.target.value)}
            className="w-full bg-background border border-[#353535] rounded px-3 py-2 text-white"
          >
            {categories.map((cat) => (
              <option key={cat} value={cat}>{cat}</option>
            ))}
          </select>
        </label>
      </div>

      <div className="space-y-2">
        <span className="text-[10px] font-mono uppercase text-foreground/60 block">
          Pilotes de l&apos;équipe (2 minimum)
        </span>
        {pilots.map((pilot, idx) => (
          <div key={`p-${idx}`} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-background p-2 rounded border border-[#2d2d2d]">
            <input
              required
              value={pilot.display_name}
              onChange={(e) => updatePilot(idx, { display_name: e.target.value })}
              placeholder={`Nom Prénom pilote ${idx + 1}`}
              className="sm:col-span-6 bg-surface border border-[#353535] rounded px-2.5 py-1.5 text-white"
            />
            {members.length > 0 && (
              <select
                value={pilot.member_id || ''}
                onChange={(e) => {
                  const mid = e.target.value || null;
                  const match = members.find((m) => m.id === mid);
                  updatePilot(idx, {
                    member_id: mid,
                    display_name: pilot.display_name.trim() || match?.full_name || '',
                  });
                }}
                className="sm:col-span-5 bg-surface border border-[#353535] rounded px-2 py-1.5 text-foreground/80"
              >
                <option value="">Pilote externe</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>{m.full_name}</option>
                ))}
              </select>
            )}
            <div className="sm:col-span-1 flex justify-end">
              <button
                type="button"
                disabled={pilots.length <= 2}
                onClick={() => removePilot(idx)}
                className="p-1.5 rounded bg-secondary/15 text-secondary disabled:opacity-30 cursor-pointer"
                title="Retirer le pilote"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
        <button
          type="button"
          onClick={addPilot}
          className="text-xs font-mono text-primary hover:underline inline-flex items-center gap-1 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Ajouter un pilote</span>
        </button>
      </div>

      <div className="space-y-1.5">
        <span className="text-[10px] font-mono uppercase text-foreground/60 block">Mode de paiement</span>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <label className={`p-2.5 rounded border cursor-pointer flex items-center gap-2 ${paymentMode === 'global' ? 'border-primary bg-primary/10 text-white' : 'border-[#353535] text-foreground/75'}`}>
            <input type="radio" checked={paymentMode === 'global'} onChange={() => setPaymentMode('global')} className="accent-primary" />
            <span>Paiement global (responsable)</span>
          </label>
          <label className={`p-2.5 rounded border cursor-pointer flex items-center gap-2 ${paymentMode === 'individual' ? 'border-primary bg-primary/10 text-white' : 'border-[#353535] text-foreground/75'}`}>
            <input type="radio" checked={paymentMode === 'individual'} onChange={() => setPaymentMode('individual')} className="accent-primary" />
            <span>Paiement individuel par pilote</span>
          </label>
        </div>
      </div>

      {error && (
        <div className="p-2.5 rounded border border-red-500/40 bg-red-500/10 text-red-200">
          {error}
        </div>
      )}

      <button
        type="submit"
        disabled={submitting}
        className="min-h-[44px] w-full px-4 py-2 rounded-lg bg-primary text-black hover:bg-primary/90 text-xs font-bold uppercase inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
      >
        {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
        <span>Valider l&apos;équipe et générer les QR codes</span>
      </button>
    </form>
  );
}
