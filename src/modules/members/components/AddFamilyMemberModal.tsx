'use client';

import React, { useState } from 'react';
import { X, UserPlus, CheckCircle2, AlertCircle } from 'lucide-react';
import ModalPortal from '@/components/ui/ModalPortal';
import { MemberProfile } from '@/types/models';
import { isMinorAge } from '../utils/age';
import { createFamilyMemberAccount } from '../family-actions';

interface AddFamilyMemberModalProps {
  parent: MemberProfile;
  isOpen: boolean;
  onClose: () => void;
  onCreated?: () => void;
}

export default function AddFamilyMemberModal({
  parent,
  isOpen,
  onClose,
  onCreated,
}: AddFamilyMemberModalProps) {
  const parentFullName = `${parent.first_name || ''} ${parent.last_name || ''}`.trim();
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState(parent.last_name || '');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [phone, setPhone] = useState(parent.phone || '');
  const [transponder, setTransponder] = useState('');
  const [guardianName, setGuardianName] = useState(parentFullName);
  const [guardianEmail, setGuardianEmail] = useState(parent.email || '');
  const [guardianConsent, setGuardianConsent] = useState(false);
  const [roiAccepted, setRoiAccepted] = useState(false);
  const [insuranceAck, setInsuranceAck] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  if (!isOpen) return null;
  const minor = Boolean(birthDate && isMinorAge(birthDate));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setSubmitting(true);

    const res = await createFamilyMemberAccount({
      first_name: firstName,
      last_name: lastName,
      email,
      password,
      birth_date: birthDate,
      phone,
      transponder_number: transponder,
      roi_accepted: roiAccepted,
      insurance_ack: insuranceAck,
      guardian_name: minor ? guardianName : '',
      guardian_email: minor ? guardianEmail : '',
      guardian_consent: minor ? guardianConsent : false,
    });
    setSubmitting(false);

    if (!res.success) {
      setErrorMsg(res.error || 'Erreur lors de la création du compte.');
      return;
    }

    setSuccessMsg('Compte famille créé et rattaché à votre profil. Vous restez connecté.');
    if (onCreated) onCreated();
  };

  return (
    <ModalPortal onClose={onClose}>
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto premium-card p-6 rounded-2xl border border-[#353535] relative space-y-4">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 rounded hover:bg-surface text-foreground/50 hover:text-white cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2 border-b border-[#353535] pb-3">
          <UserPlus className="w-5 h-5 text-primary" />
          <div>
            <h3 className="font-anybody font-black text-lg uppercase text-white sport-skew">
              Ajouter un enfant / membre famille
            </h3>
            <p className="text-[11px] font-mono text-foreground/55">
              Rattaché au compte principal : {parentFullName}
            </p>
          </div>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-lg bg-secondary/15 border border-secondary/40 text-secondary text-xs font-mono flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
        {successMsg && (
          <div className="p-3 rounded-lg bg-primary/15 border border-primary/40 text-primary text-xs font-mono flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3 font-mono text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[10px] uppercase text-foreground/50 block mb-1">Prénom *</label>
              <input spellCheck={false} type="text" required value={firstName} onChange={(e) => setFirstName(e.target.value)} className="w-full bg-background border border-[#353535] rounded px-3 py-2 text-white focus:outline-none focus:border-primary" />
            </div>
            <div>
              <label className="text-[10px] uppercase text-foreground/50 block mb-1">Nom *</label>
              <input spellCheck={false} type="text" required value={lastName} onChange={(e) => setLastName(e.target.value)} className="w-full bg-background border border-[#353535] rounded px-3 py-2 text-white focus:outline-none focus:border-primary" />
            </div>
          </div>

          <div>
            <label className="text-[10px] uppercase text-foreground/50 block mb-1">Email du compte secondaire *</label>
            <input spellCheck={false} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="prenom+enfant@gmail.com" className="w-full bg-background border border-[#353535] rounded px-3 py-2 text-white focus:outline-none focus:border-primary" />
            <p className="text-[10px] text-foreground/50 mt-1">
              Une adresse email distincte est requise (ex: alias prenom+enfant@gmail.com).
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[10px] uppercase text-foreground/50 block mb-1">Mot de passe *</label>
              <input spellCheck={false} type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} className="w-full bg-background border border-[#353535] rounded px-3 py-2 text-white focus:outline-none focus:border-primary" />
            </div>
            <div>
              <label className="text-[10px] uppercase text-foreground/50 block mb-1">Date de naissance *</label>
              <input type="date" required value={birthDate} onChange={(e) => setBirthDate(e.target.value)} className="w-full bg-background border border-[#353535] rounded px-3 py-2 text-white focus:outline-none focus:border-primary" />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[10px] uppercase text-foreground/50 block mb-1">Téléphone</label>
              <input spellCheck={false} type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full bg-background border border-[#353535] rounded px-3 py-2 text-white focus:outline-none focus:border-primary" />
            </div>
            <div>
              <label className="text-[10px] uppercase text-foreground/50 block mb-1">Transpondeur</label>
              <input spellCheck={false} type="text" value={transponder} onChange={(e) => setTransponder(e.target.value)} className="w-full bg-background border border-[#353535] rounded px-3 py-2 text-white focus:outline-none focus:border-primary" />
            </div>
          </div>

          {minor && (
            <div className="p-3 rounded-lg bg-primary/10 border border-primary/30 space-y-2">
              <p className="text-[10px] uppercase text-primary font-bold">Représentant légal (pré-rempli)</p>
              <div className="grid grid-cols-2 gap-2">
                <input spellCheck={false} type="text" required value={guardianName} onChange={(e) => setGuardianName(e.target.value)} placeholder="Nom complet" className="bg-background border border-[#353535] rounded px-2.5 py-1.5 text-white" />
                <input spellCheck={false} type="email" required value={guardianEmail} onChange={(e) => setGuardianEmail(e.target.value)} placeholder="Email parent" className="bg-background border border-[#353535] rounded px-2.5 py-1.5 text-white" />
              </div>
              <label className="flex items-start gap-2 cursor-pointer text-[11px] text-foreground/85">
                <input type="checkbox" required checked={guardianConsent} onChange={(e) => setGuardianConsent(e.target.checked)} className="mt-0.5 accent-primary" />
                <span>J&apos;autorise l&apos;inscription du mineur au Seraing Buggy Club ASBL.</span>
              </label>
            </div>
          )}

          <label className="flex items-start gap-2 cursor-pointer text-[11px] text-foreground/80">
            <input type="checkbox" required checked={roiAccepted} onChange={(e) => setRoiAccepted(e.target.checked)} className="mt-0.5 accent-primary" />
            <span>Acceptation du Règlement d&apos;Ordre Intérieur (ROI).</span>
          </label>
          <label className="flex items-start gap-2 cursor-pointer text-[11px] text-foreground/80">
            <input type="checkbox" required checked={insuranceAck} onChange={(e) => setInsuranceAck(e.target.checked)} className="mt-0.5 accent-secondary" />
            <span>Engagement de pointage de présence pour la couverture FBA.</span>
          </label>

          <button type="submit" disabled={submitting} className="w-full premium-btn text-xs py-2.5 cursor-pointer disabled:opacity-50">
            <span className="transform skew-x-8">{submitting ? 'Création...' : 'Créer le compte rattaché'}</span>
          </button>
        </form>
      </div>
    </ModalPortal>
  );
}
