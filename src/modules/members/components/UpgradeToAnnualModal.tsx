'use client';

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, ArrowUpCircle, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { MemberProfile } from '@/types/models';
import { submitUpgradeToAnnual } from '../actions';
import { upgradeToAnnualSchema } from '../schemas/auth.schema';
import { isMinorAge } from '../utils/age';
import MinorGuardianSection from './MinorGuardianSection';

interface UpgradeToAnnualModalProps {
  member: MemberProfile | null;
  isOpen: boolean;
  onClose: () => void;
  onReadyForPayment: () => void;
}

export default function UpgradeToAnnualModal({
  member,
  isOpen,
  onClose,
  onReadyForPayment,
}: UpgradeToAnnualModalProps) {
  const [mounted, setMounted] = useState(false);
  const [phone, setPhone] = useState('');
  const [streetNumber, setStreetNumber] = useState('');
  const [zipCode, setZipCode] = useState('');
  const [city, setCity] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [transponderNumber, setTransponderNumber] = useState('');
  const [roiAccepted, setRoiAccepted] = useState(false);
  const [insuranceAck, setInsuranceAck] = useState(false);
  const [guardianName, setGuardianName] = useState('');
  const [guardianEmail, setGuardianEmail] = useState('');
  const [guardianConsent, setGuardianConsent] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => { setMounted(true); }, []);

  useEffect(() => {
    if (!isOpen || !member) return;
    setPhone(member.phone || '');
    setStreetNumber(member.street_number || '');
    setZipCode(member.zip_code || '');
    setCity(member.city || '');
    setBirthDate(member.birth_date || '');
    setTransponderNumber(member.transponder_number || '');
    setRoiAccepted(Boolean(member.roi_accepted));
    setInsuranceAck(Boolean(member.insurance_ack));
    setGuardianName(member.guardian_name || '');
    setGuardianEmail(member.guardian_email || '');
    setGuardianConsent(Boolean(member.guardian_consent_at));
    setErrorMsg(null);
  }, [isOpen, member]);

  if (!isOpen || !member || !mounted) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const payload = {
      id: member.id,
      phone,
      street_number: streetNumber,
      zip_code: zipCode,
      city,
      birth_date: birthDate,
      transponder_number: transponderNumber || null,
      roi_accepted: roiAccepted as true,
      insurance_ack: insuranceAck as true,
      guardian_name: isMinorAge(birthDate) ? guardianName : null,
      guardian_email: isMinorAge(birthDate) ? guardianEmail : null,
      guardian_consent: isMinorAge(birthDate) ? guardianConsent : false,
    };

    const parsed = upgradeToAnnualSchema.safeParse(payload);
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message || 'Veuillez compléter tous les champs obligatoires.');
      return;
    }

    setSaving(true);
    const res = await submitUpgradeToAnnual(parsed.data);
    setSaving(false);

    if (!res.success) {
      setErrorMsg(res.error || "Erreur lors de l'enregistrement.");
      return;
    }

    onClose();
    onReadyForPayment();
  };

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto bg-black/85 backdrop-blur-md">
      <div className="fixed inset-0" onClick={onClose} />
      <div className="relative z-10 w-full max-w-lg bg-[#0f0f0f] border border-[#353535] rounded-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="p-5 border-b border-[#292929] flex items-center justify-between bg-surface-dim">
          <div className="flex items-center gap-2.5">
            <ArrowUpCircle className="w-5 h-5 text-primary" />
            <div>
              <h2 className="font-anybody font-black text-lg uppercase text-white sport-skew">
                Devenir Membre <span className="text-primary">Annuel</span>
              </h2>
              <p className="text-[11px] font-mono text-foreground/50">
                Complétez votre dossier avant le paiement de la cotisation
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 text-foreground/50 hover:text-white cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-4">
          {errorMsg && (
            <div className="p-3 rounded bg-secondary/10 border border-secondary/30 text-secondary text-xs font-mono flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] font-mono uppercase text-foreground/50 mb-1">Téléphone *</label>
              <input spellCheck={false} type="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full bg-background border border-[#353535] rounded px-3 py-2 text-sm text-white font-mono" />
            </div>
            <div>
              <label className="block text-[10px] font-mono uppercase text-foreground/50 mb-1">Date de naissance *</label>
              <input type="date" required value={birthDate} onChange={(e) => setBirthDate(e.target.value)} className="w-full bg-background border border-[#353535] rounded px-3 py-2 text-sm text-white font-mono" />
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-mono uppercase text-foreground/50 mb-1">Rue et numéro *</label>
            <input spellCheck={false} type="text" required value={streetNumber} onChange={(e) => setStreetNumber(e.target.value)} className="w-full bg-background border border-[#353535] rounded px-3 py-2 text-sm text-white" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] font-mono uppercase text-foreground/50 mb-1">Code postal *</label>
              <input spellCheck={false} type="text" required value={zipCode} onChange={(e) => setZipCode(e.target.value)} className="w-full bg-background border border-[#353535] rounded px-3 py-2 text-sm text-white font-mono" />
            </div>
            <div>
              <label className="block text-[10px] font-mono uppercase text-foreground/50 mb-1">Ville *</label>
              <input spellCheck={false} type="text" required value={city} onChange={(e) => setCity(e.target.value)} className="w-full bg-background border border-[#353535] rounded px-3 py-2 text-sm text-white" />
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-mono uppercase text-foreground/50 mb-1">N° Transpondeur (Facultatif)</label>
            <input spellCheck={false} type="text" value={transponderNumber} onChange={(e) => setTransponderNumber(e.target.value)} className="w-full bg-background border border-[#353535] rounded px-3 py-2 text-sm text-white font-mono" />
          </div>

          <MinorGuardianSection
            birthDate={birthDate}
            guardianName={guardianName}
            guardianEmail={guardianEmail}
            guardianConsent={guardianConsent}
            onGuardianNameChange={setGuardianName}
            onGuardianEmailChange={setGuardianEmail}
            onGuardianConsentChange={setGuardianConsent}
          />

          <label className="flex items-start gap-2 text-xs text-foreground/80 cursor-pointer">
            <input type="checkbox" checked={roiAccepted} onChange={(e) => setRoiAccepted(e.target.checked)} className="mt-0.5 w-4 h-4 accent-primary" />
            <span>J&apos;accepte le Règlement d&apos;Ordre Intérieur (ROI) du club. *</span>
          </label>

          <label className="flex items-start gap-2 text-xs text-foreground/80 cursor-pointer p-3 rounded bg-secondary/10 border border-secondary/25">
            <input type="checkbox" checked={insuranceAck} onChange={(e) => setInsuranceAck(e.target.checked)} className="mt-0.5 w-4 h-4 accent-secondary" />
            <span>Je reconnais devoir pointer ma présence à l&apos;arrivée sur la piste pour être couvert par l&apos;assurance FBA. *</span>
          </label>

          <p className="text-[11px] font-mono text-foreground/50">
            Votre compte basculera au statut Membre Annuel dès validation de votre paiement par un administrateur.
          </p>

          <button type="submit" disabled={saving} className="w-full premium-btn text-xs py-3 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50">
            <span className="transform skew-x-8 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4" />
              {saving ? 'Enregistrement...' : 'Continuer vers la cotisation'}
            </span>
          </button>
        </form>
      </div>
    </div>,
    document.body
  );
}
