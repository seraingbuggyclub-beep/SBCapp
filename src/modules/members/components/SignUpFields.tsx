'use client';

import React from 'react';
import { Phone, MapPin, Calendar, Hash } from 'lucide-react';
import MinorGuardianSection from './MinorGuardianSection';
import { SignUpRole } from '../schemas/auth.schema';

export interface SignUpFieldsState {
  phone: string;
  streetNumber: string;
  zipCode: string;
  city: string;
  birthDate: string;
  transponderNumber: string;
  guardianName: string;
  guardianEmail: string;
  guardianConsent: boolean;
  roiAccepted: boolean;
  insuranceAck: boolean;
  consentEmailClubNews: boolean;
  consentEmailEvents: boolean;
  consentImageRights: boolean;
}

interface SignUpFieldsProps {
  role: SignUpRole;
  state: SignUpFieldsState;
  onChange: <K extends keyof SignUpFieldsState>(key: K, value: SignUpFieldsState[K]) => void;
}

export default function SignUpFields({ role, state, onChange }: SignUpFieldsProps) {
  const isPilot = role === 'member' || role === 'daily_member';

  return (
    <>
      {isPilot && (
        <div className="space-y-4 pt-2 border-t border-[#353535]/30">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] font-mono uppercase tracking-wider text-foreground/50 mb-1">
                Téléphone *
              </label>
              <div className="relative">
                <Phone className="absolute left-3 top-2.5 w-4 h-4 text-foreground/35 pointer-events-none" />
                <input spellCheck={false}
                  type="tel"
                  required
                  autoComplete="tel"
                  inputMode="tel"
                  value={state.phone}
                  onChange={(e) => onChange('phone', e.target.value)}
                  className="w-full bg-background border border-[#353535] rounded pl-10 pr-3 py-2 text-sm text-white focus:outline-none focus:border-primary font-mono"
                  placeholder="+32 470 00 00 00"
                />
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-mono uppercase tracking-wider text-foreground/50 mb-1">
                Date de naissance {role === 'member' ? '*' : '(Facultatif)'}
              </label>
              <div className="relative">
                <Calendar className="absolute left-3 top-2.5 w-4 h-4 text-foreground/35 pointer-events-none" />
                <input
                  type="date"
                  required={role === 'member'}
                  autoComplete="bday"
                  value={state.birthDate}
                  onChange={(e) => onChange('birthDate', e.target.value)}
                  className="w-full bg-background border border-[#353535] rounded pl-10 pr-3 py-2 text-sm text-white focus:outline-none focus:border-primary font-mono"
                />
              </div>
            </div>
          </div>

          {role === 'member' && (
            <>
              <div>
                <label className="block text-[10px] font-mono uppercase tracking-wider text-foreground/50 mb-1">
                  Rue et numéro *
                </label>
                <div className="relative">
                  <MapPin className="absolute left-3 top-2.5 w-4 h-4 text-foreground/35 pointer-events-none" />
                  <input spellCheck={false}
                    type="text"
                    required
                    autoComplete="street-address"
                    value={state.streetNumber}
                    onChange={(e) => onChange('streetNumber', e.target.value)}
                    className="w-full bg-background border border-[#353535] rounded pl-10 pr-3 py-2 text-sm text-white focus:outline-none focus:border-primary font-sans"
                    placeholder="Rue du Circuit, 42"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-mono uppercase tracking-wider text-foreground/50 mb-1">
                    Code postal *
                  </label>
                  <input spellCheck={false}
                    type="text"
                    required
                    autoComplete="postal-code"
                    value={state.zipCode}
                    onChange={(e) => onChange('zipCode', e.target.value)}
                    className="w-full bg-background border border-[#353535] rounded px-3 py-2 text-sm text-white focus:outline-none focus:border-primary font-mono"
                    placeholder="4100"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono uppercase tracking-wider text-foreground/50 mb-1">
                    Ville *
                  </label>
                  <input spellCheck={false}
                    type="text"
                    required
                    autoComplete="address-level2"
                    value={state.city}
                    onChange={(e) => onChange('city', e.target.value)}
                    className="w-full bg-background border border-[#353535] rounded px-3 py-2 text-sm text-white focus:outline-none focus:border-primary font-sans"
                    placeholder="Seraing"
                  />
                </div>
              </div>
            </>
          )}

          <div>
            <label className="block text-[10px] font-mono uppercase tracking-wider text-foreground/50 mb-1">
              N° Transpondeur (Facultatif)
            </label>
            <div className="relative">
              <Hash className="absolute left-3 top-2.5 w-4 h-4 text-foreground/35 pointer-events-none" />
              <input spellCheck={false}
                type="text"
                value={state.transponderNumber}
                onChange={(e) => onChange('transponderNumber', e.target.value)}
                className="w-full bg-background border border-[#353535] rounded pl-10 pr-3 py-2 text-sm text-white focus:outline-none focus:border-primary font-mono"
                placeholder="Ex: 1234567"
              />
            </div>
          </div>

          <MinorGuardianSection
            birthDate={state.birthDate}
            guardianName={state.guardianName}
            guardianEmail={state.guardianEmail}
            guardianConsent={state.guardianConsent}
            onGuardianNameChange={(v) => onChange('guardianName', v)}
            onGuardianEmailChange={(v) => onChange('guardianEmail', v)}
            onGuardianConsentChange={(v) => onChange('guardianConsent', v)}
          />
        </div>
      )}

      <div className="space-y-3 mt-4">
        {isPilot && (
          <>
            <div className="flex items-start gap-2.5 pt-1">
              <input
                id="roi"
                type="checkbox"
                required
                checked={state.roiAccepted}
                onChange={(e) => onChange('roiAccepted', e.target.checked)}
                className="mt-1 w-4 h-4 bg-background border border-[#353535] rounded checked:bg-primary accent-primary text-black cursor-pointer"
              />
              <label htmlFor="roi" className="text-xs text-foreground/75 leading-tight font-sans select-none">
                J&apos;accepte le{' '}
                <a
                  href="/documents/roi"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary underline hover:text-primary/80"
                >
                  Règlement d&apos;Ordre Intérieur (ROI)
                </a>{' '}
                du club. <span className="text-secondary font-bold">*</span>
              </label>
            </div>

            <div className="p-3.5 rounded bg-secondary/10 border border-secondary/25 flex items-start gap-2.5">
              <input
                id="fba-insurance-ack"
                type="checkbox"
                required
                checked={state.insuranceAck}
                onChange={(e) => onChange('insuranceAck', e.target.checked)}
                className="mt-0.5 w-4 h-4 bg-background border border-[#353535] rounded checked:bg-secondary accent-secondary text-white cursor-pointer shrink-0"
              />
              <label htmlFor="fba-insurance-ack" className="text-xs text-foreground/90 leading-relaxed font-sans select-none">
                Je reconnais que je dois obligatoirement m&apos;enregistrer dans le registre de présence à mon arrivée sur la piste pour être couvert par l&apos;assurance FBA. <span className="text-secondary font-bold">*</span>
              </label>
            </div>
          </>
        )}

        <div className="p-3 rounded bg-surface-dim border border-[#353535] space-y-2">
          <p className="text-[10px] font-mono uppercase tracking-wider text-foreground/50">
            Préférences RGPD (Facultatif)
          </p>
          <label className="flex items-start gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={state.consentEmailClubNews}
              onChange={(e) => onChange('consentEmailClubNews', e.target.checked)}
              className="mt-0.5 w-4 h-4 bg-background border border-[#353535] rounded accent-primary cursor-pointer shrink-0"
            />
            <span className="text-[11px] font-sans text-foreground/80">
              Recevoir les actualités et infos travaux du club par email.
            </span>
          </label>
          <label className="flex items-start gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={state.consentEmailEvents}
              onChange={(e) => onChange('consentEmailEvents', e.target.checked)}
              className="mt-0.5 w-4 h-4 bg-background border border-[#353535] rounded accent-primary cursor-pointer shrink-0"
            />
            <span className="text-[11px] font-sans text-foreground/80">
              Recevoir les invitations aux courses et événements par email.
            </span>
          </label>
          <label className="flex items-start gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={state.consentImageRights}
              onChange={(e) => onChange('consentImageRights', e.target.checked)}
              className="mt-0.5 w-4 h-4 bg-background border border-[#353535] rounded accent-primary cursor-pointer shrink-0"
            />
            <span className="text-[11px] font-sans text-foreground/80">
              Autoriser la publication de photos/vidéos prises lors des activités du club.
            </span>
          </label>
        </div>
      </div>
    </>
  );
}
