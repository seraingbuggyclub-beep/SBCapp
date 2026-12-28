'use client';

import React, { useEffect, useState } from 'react';
import { Settings, Save, CheckCircle2, AlertCircle, Building2, Landmark } from 'lucide-react';
import { getClubSettings, updateClubSettings } from '@/modules/admin/settings-actions';
import {
  DEFAULT_PUBLIC_IDENTITY,
  formatIban,
  type ClubSettingsInput,
} from '@/modules/admin/settings-schema';

interface ClubSettingsTabProps {
  canEdit: boolean;
  isSimulated: boolean;
}

export default function ClubSettingsTab({ canEdit, isSimulated }: ClubSettingsTabProps) {
  const [form, setForm] = useState<ClubSettingsInput>({
    club_name: DEFAULT_PUBLIC_IDENTITY.club_name,
    club_subtitle: DEFAULT_PUBLIC_IDENTITY.club_subtitle,
    affiliation_text: DEFAULT_PUBLIC_IDENTITY.affiliation_text,
    bce_number: DEFAULT_PUBLIC_IDENTITY.bce_number,
    rpm_text: DEFAULT_PUBLIC_IDENTITY.rpm_text,
    address_full: DEFAULT_PUBLIC_IDENTITY.address_full,
    phone: DEFAULT_PUBLIC_IDENTITY.phone,
    email: DEFAULT_PUBLIC_IDENTITY.email,
    bank_name: '',
    bank_iban: '',
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    getClubSettings().then(({ data, error }) => {
      if (!active) return;
      if (data) {
        setForm({
          club_name: data.club_name,
          club_subtitle: data.club_subtitle,
          affiliation_text: data.affiliation_text,
          bce_number: data.bce_number,
          rpm_text: data.rpm_text,
          address_full: data.address_full,
          phone: data.phone,
          email: data.email,
          bank_name: data.bank_name,
          bank_iban: data.bank_iban,
        });
      } else if (error) {
        setFeedback({ type: 'err', text: `Chargement impossible : ${error}` });
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleChange = (field: keyof ClubSettingsInput, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    if (isSimulated) {
      setFeedback({ type: 'err', text: 'Simulation active : modification des parametres bloquee.' });
      return;
    }

    setSaving(true);
    setFeedback(null);
    const res = await updateClubSettings(form);
    setSaving(false);

    if (!res.success || !res.data) {
      setFeedback({ type: 'err', text: res.error || 'Erreur lors de la sauvegarde.' });
      return;
    }

    setForm((prev) => ({ ...prev, bank_iban: formatIban(res.data!.bank_iban) }));
    setFeedback({ type: 'ok', text: 'Parametres du club enregistres et diffuses sur la plateforme.' });
    setTimeout(() => setFeedback(null), 4000);
  };

  const inputClass =
    'w-full bg-background border border-[#353535] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-primary disabled:opacity-50';
  const labelClass = 'block text-[10px] font-mono uppercase tracking-wider text-foreground/60 mb-1';

  return (
    <div className="space-y-5 font-mono text-xs">
      <div className="flex items-start gap-3 border-b border-[#353535] pb-3">
        <div className="w-8 h-8 rounded-lg bg-primary/15 border border-primary/30 flex items-center justify-center text-primary shrink-0">
          <Settings className="w-4 h-4" />
        </div>
        <div>
          <h2 className="font-anybody font-black text-lg uppercase text-white sport-skew">
            Parametres du <span className="text-primary">Club</span>
          </h2>
          <p className="text-[11px] text-foreground/55">
            Source unique pour le footer global, les documents legaux, la comptabilite et les QR codes SEPA.
          </p>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-lg border flex items-center gap-2 ${
            feedback.type === 'ok'
              ? 'bg-primary/10 border-primary/30 text-primary'
              : 'bg-secondary/15 border-secondary/40 text-secondary'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {loading ? (
        <div className="p-8 text-center text-foreground/50">Chargement des parametres...</div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Identite & mentions legales */}
          <div className="p-5 rounded-xl bg-surface border border-[#353535] space-y-4 shadow-[3px_3px_0px_#000]">
            <div className="flex items-center gap-2 text-primary font-bold uppercase text-[11px]">
              <Landmark className="w-4 h-4" />
              <span>Identite & Mentions Legales</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>Nom du club</label>
                <input
                  type="text"
                  value={form.club_name}
                  onChange={(e) => handleChange('club_name', e.target.value)}
                  disabled={!canEdit || saving}
                  className={inputClass}
                  required
                />
              </div>
              <div>
                <label className={labelClass}>Ligne sous le nom</label>
                <input
                  type="text"
                  value={form.club_subtitle}
                  onChange={(e) => handleChange('club_subtitle', e.target.value)}
                  disabled={!canEdit || saving}
                  className={inputClass}
                  required
                />
              </div>
              <div className="md:col-span-2">
                <label className={labelClass}>Mention d&apos;affiliation</label>
                <input
                  type="text"
                  value={form.affiliation_text}
                  onChange={(e) => handleChange('affiliation_text', e.target.value)}
                  disabled={!canEdit || saving}
                  className={inputClass}
                  required
                />
              </div>
              <div>
                <label className={labelClass}>Numero BCE / TVA</label>
                <input
                  type="text"
                  value={form.bce_number}
                  onChange={(e) => handleChange('bce_number', e.target.value)}
                  disabled={!canEdit || saving}
                  className={inputClass}
                  required
                />
              </div>
              <div>
                <label className={labelClass}>RPM</label>
                <input
                  type="text"
                  value={form.rpm_text}
                  onChange={(e) => handleChange('rpm_text', e.target.value)}
                  disabled={!canEdit || saving}
                  className={inputClass}
                  required
                />
              </div>
              <div className="md:col-span-2">
                <label className={labelClass}>Siege social</label>
                <input
                  type="text"
                  value={form.address_full}
                  onChange={(e) => handleChange('address_full', e.target.value)}
                  disabled={!canEdit || saving}
                  className={inputClass}
                  required
                />
              </div>
              <div>
                <label className={labelClass}>Telephone</label>
                <input
                  type="text"
                  value={form.phone}
                  onChange={(e) => handleChange('phone', e.target.value)}
                  disabled={!canEdit || saving}
                  className={inputClass}
                  required
                />
              </div>
              <div>
                <label className={labelClass}>E-mail de contact</label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => handleChange('email', e.target.value)}
                  disabled={!canEdit || saving}
                  className={inputClass}
                  required
                />
              </div>
            </div>
          </div>

          {/* Coordonnees bancaires */}
          <div className="p-5 rounded-xl bg-surface border border-blue-500/30 space-y-4 shadow-[3px_3px_0px_#000]">
            <div className="flex items-center gap-2 text-blue-400 font-bold uppercase text-[11px]">
              <Building2 className="w-4 h-4" />
              <span>Compte Bancaire Officiel (Virements & QR SEPA)</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>Nom de la banque</label>
                <input
                  type="text"
                  value={form.bank_name}
                  onChange={(e) => handleChange('bank_name', e.target.value)}
                  disabled={!canEdit || saving}
                  placeholder="BNP Paribas Fortis"
                  className={inputClass}
                  required
                />
              </div>
              <div>
                <label className={labelClass}>Numero de compte IBAN</label>
                <input
                  type="text"
                  value={form.bank_iban}
                  onChange={(e) => handleChange('bank_iban', e.target.value)}
                  onBlur={() => handleChange('bank_iban', formatIban(form.bank_iban))}
                  disabled={!canEdit || saving}
                  placeholder="BE00 0000 0000 0000"
                  className={`${inputClass} tracking-wider font-bold text-primary`}
                  required
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={!canEdit || saving}
              className="premium-btn px-5 py-2.5 text-xs flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span className="transform skew-x-8">{saving ? 'Enregistrement...' : 'Enregistrer les parametres'}</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
