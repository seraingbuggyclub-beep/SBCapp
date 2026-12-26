'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { createMemberProfileSchema, SignUpRole } from '../schemas/auth.schema';
import { strongPasswordSchema, isStrongPassword } from '../schemas/password.schema';
import PasswordStrengthIndicator from './PasswordStrengthIndicator';
import { checkBlacklistStatus } from '@/modules/admin/blacklist-actions';
import { getActivePublicMembershipPricing } from '@/modules/payments/actions';
import { isMinorAge } from '../utils/age';
import SignUpFields, { SignUpFieldsState } from './SignUpFields';
import { KeyRound, Mail, UserPlus, LogIn, CheckCircle2, AlertTriangle, Eye, EyeOff } from 'lucide-react';
import { useRouter } from 'next/navigation';

const INITIAL_SIGNUP_STATE: SignUpFieldsState = {
  phone: '',
  streetNumber: '',
  zipCode: '',
  city: '',
  birthDate: '',
  transponderNumber: '',
  guardianName: '',
  guardianEmail: '',
  guardianConsent: false,
  roiAccepted: false,
  insuranceAck: false,
  consentEmailClubNews: false,
  consentEmailEvents: false,
  consentImageRights: false,
};

const ROLE_TABS: Array<{ id: SignUpRole; label: string; hint: string }> = [
  { id: 'member', label: 'Membre Annuel', hint: 'Cotisation annuelle, piste, courses et buvette' },
  { id: 'daily_member', label: 'One Day', hint: 'Pilote course ponctuelle et buvette' },
  { id: 'visitor', label: 'Visiteur', hint: 'Accompagnant et buvette uniquement' },
];

export default function AuthForm() {
  const [isSignUp, setIsSignUp] = useState(false);
  const [annualOpen, setAnnualOpen] = useState(true);
  const [regRole, setRegRole] = useState<SignUpRole>('member');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [fields, setFields] = useState<SignUpFieldsState>(INITIAL_SIGNUP_STATE);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [loading, setLoading] = useState(false);

  const supabase = createClient();
  const router = useRouter();

  useEffect(() => {
    let active = true;
    const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    if (params?.get('mode') === 'signup') setIsSignUp(true);
    const typeParam = params?.get('type');

    getActivePublicMembershipPricing().then((res) => {
      if (!active) return;
      const isOpen = res.data?.annual_registrations_open !== false;
      setAnnualOpen(isOpen);

      if (typeParam === 'daily_member' || typeParam === 'visitor') {
        setRegRole(typeParam);
      } else if (typeParam === 'member' && isOpen) {
        setRegRole('member');
      } else if (!isOpen) {
        setRegRole('visitor');
      } else {
        setRegRole('member');
      }
    });

    return () => {
      active = false;
    };
  }, []);

  const updateField = <K extends keyof SignUpFieldsState>(key: K, value: SignUpFieldsState[K]) => {
    setFields((prev) => ({ ...prev, [key]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg('');
    setSuccessMsg('');

    try {
      if (!isSignUp) {
        const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
        if (signInError) throw signInError;
        router.push('/dashboard');
        router.refresh();
        return;
      }

      const blacklistCheck = await checkBlacklistStatus(email, firstName, lastName);
      if (blacklistCheck.isBlacklisted) {
        throw new Error(blacklistCheck.message || "Demande d'inscription non retenue par le club.");
      }

      const effectiveRole: SignUpRole = !annualOpen && regRole === 'member' ? 'visitor' : regRole;
      const nowIso = new Date().toISOString();
      const minor = Boolean(fields.birthDate && isMinorAge(fields.birthDate));
      const isPilot = effectiveRole === 'member' || effectiveRole === 'daily_member';

      const preValidation = createMemberProfileSchema.safeParse({
        id: '00000000-0000-0000-0000-000000000000',
        email,
        first_name: firstName,
        last_name: lastName,
        role: effectiveRole,
        phone: fields.phone || null,
        street_number: fields.streetNumber || null,
        zip_code: fields.zipCode || null,
        city: fields.city || null,
        birth_date: fields.birthDate || null,
        transponder_number: fields.transponderNumber || null,
        roi_accepted: isPilot ? fields.roiAccepted : false,
        insurance_ack: isPilot ? fields.insuranceAck : false,
        guardian_name: minor ? fields.guardianName : null,
        guardian_email: minor ? fields.guardianEmail : null,
        guardian_consent_at: minor && fields.guardianConsent ? nowIso : null,
        consent_email_club_news: fields.consentEmailClubNews,
        consent_email_events: fields.consentEmailEvents,
        consent_image_rights: fields.consentImageRights,
      });

      if (!preValidation.success) {
        throw new Error(preValidation.error.issues[0]?.message || 'Veuillez vérifier les champs saisis.');
      }

      const pwdCheck = strongPasswordSchema.safeParse(password);
      if (!pwdCheck.success) {
        throw new Error(pwdCheck.error.issues[0]?.message || 'Mot de passe trop faible.');
      }

      const { data: authData, error: authError } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            first_name: firstName.trim(),
            last_name: lastName.trim(),
            // Le trigger SQL force toujours 'visitor' tant que la cotisation n'est pas validee
            role: effectiveRole === 'daily_member' ? 'daily_member' : 'visitor',
            membership_choice:
              effectiveRole === 'member' && annualOpen ? 'annual' : effectiveRole === 'daily_member' ? 'daily_member' : 'visitor',
            phone: fields.phone.trim() || null,
            street_number: fields.streetNumber.trim() || null,
            zip_code: fields.zipCode.trim() || null,
            city: fields.city.trim() || null,
            birth_date: fields.birthDate.trim() || null,
            transponder_number: fields.transponderNumber.trim() || null,
            roi_accepted: isPilot ? fields.roiAccepted : false,
            insurance_ack: isPilot ? fields.insuranceAck : false,
            guardian_name: minor ? fields.guardianName.trim() || null : null,
            guardian_email: minor ? fields.guardianEmail.trim() || null : null,
            guardian_consent: minor ? fields.guardianConsent : false,
            consent_email_club_news: fields.consentEmailClubNews,
            consent_email_events: fields.consentEmailEvents,
            consent_image_rights: fields.consentImageRights,
          },
        },
      });
      if (authError) throw authError;

      // Le profil sbc_members et les logs RGPD sont créés atomiquement par le trigger
      // PostgreSQL on_auth_user_created (AFTER INSERT ON auth.users).
      if (authData.session) {
        setSuccessMsg('Inscription enregistrée (en attente de validation). Vous pouvez accéder à votre espace.');
      } else {
        setSuccessMsg('Inscription enregistrée (en attente de validation). Vérifiez votre boîte mail pour confirmer votre compte avant de vous connecter.');
      }
      setIsSignUp(false);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Une erreur est survenue lors de l'authentification.");
    } finally {
      setLoading(false);
    }
  };

  const visibleTabs = annualOpen ? ROLE_TABS : ROLE_TABS.filter((t) => t.id !== 'member');
  const activeHint = visibleTabs.find((t) => t.id === regRole)?.hint;

  return (
    <div className="w-full max-w-lg mx-auto premium-card p-6 md:p-8 rounded-lg">
      <div className="text-center mb-6">
        <h2 className="font-anybody font-black text-2xl uppercase tracking-tight sport-skew text-white">
          {isSignUp ? 'Créer un compte' : 'Se connecter'}
        </h2>
        <p className="text-xs text-foreground/60 mt-1 font-mono">
          {isSignUp ? 'Rejoignez le Seraing Buggy Club' : 'Accédez à votre espace SBC'}
        </p>
      </div>

      {isSignUp && (
        <div className="mb-6 space-y-2">
          <div className={`grid gap-1.5 p-1 bg-background/50 border border-[#353535] rounded ${annualOpen ? 'grid-cols-3' : 'grid-cols-2'}`}>
            {visibleTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => { setRegRole(tab.id); setErrorMsg(''); }}
                className={`py-2 px-1 text-[11px] font-mono font-bold uppercase tracking-wider rounded transition-all cursor-pointer ${
                  regRole === tab.id ? 'bg-primary text-black' : 'text-foreground/60 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          {!annualOpen && (
            <p className="text-[11px] font-mono text-amber-300 text-center">
              Les inscriptions Membre Annuel sont actuellement fermées.
            </p>
          )}
          {activeHint && <p className="text-[11px] font-mono text-foreground/60 text-center">{activeHint}</p>}
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 mb-5 rounded bg-secondary/10 border border-secondary/20 text-secondary text-xs font-mono flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="p-3.5 mb-5 rounded bg-success/10 border border-success/20 text-success text-xs font-mono flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {isSignUp && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] font-mono uppercase tracking-wider text-foreground/50 mb-1">Prénom *</label>
              <input spellCheck={false}
                type="text"
                required
                autoComplete="given-name"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className="w-full bg-background border border-[#353535] rounded px-3 py-2 text-sm text-white focus:outline-none focus:border-primary font-sans"
              />
            </div>
            <div>
              <label className="block text-[10px] font-mono uppercase tracking-wider text-foreground/50 mb-1">Nom *</label>
              <input spellCheck={false}
                type="text"
                required
                autoComplete="family-name"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className="w-full bg-background border border-[#353535] rounded px-3 py-2 text-sm text-white focus:outline-none focus:border-primary font-sans"
              />
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="block text-[10px] font-mono uppercase tracking-wider text-foreground/50 mb-1">Adresse Email *</label>
            <div className="relative">
              <Mail className="absolute left-3 top-2.5 w-4 h-4 text-foreground/35 pointer-events-none" />
              <input spellCheck={false}
                type="email"
                required
                autoComplete="email"
                inputMode="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-background border border-[#353535] rounded pl-10 pr-3 py-2 text-sm text-white focus:outline-none focus:border-primary font-sans"
                placeholder="pilote@gmail.com"
              />
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-mono uppercase tracking-wider text-foreground/50 mb-1">Mot de passe *</label>
            <div className="relative">
              <KeyRound className="absolute left-3 top-2.5 w-4 h-4 text-foreground/35 pointer-events-none" />
              <input spellCheck={false}
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete={isSignUp ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-background border border-[#353535] rounded pl-10 pr-10 py-2 text-sm text-white focus:outline-none focus:border-primary font-sans"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-foreground/40 hover:text-white transition-colors cursor-pointer"
                aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {!isSignUp ? (
              <div className="flex justify-end mt-1.5">
                <Link
                  href="/forgot-password"
                  className="text-[11px] font-mono text-foreground/55 hover:text-primary transition-colors"
                >
                  Mot de passe oublié ?
                </Link>
              </div>
            ) : (
              <PasswordStrengthIndicator password={password} />
            )}
          </div>
        </div>

        {isSignUp && <SignUpFields role={regRole} state={fields} onChange={updateField} />}

        <button type="submit" disabled={loading || (isSignUp && !isStrongPassword(password))} className="w-full premium-btn text-sm flex items-center justify-center gap-2 mt-5 cursor-pointer disabled:opacity-50">
          <span className="transform skew-x-8 flex items-center gap-2">
            {isSignUp ? <UserPlus className="w-4 h-4" /> : <LogIn className="w-4 h-4" />}
            {loading ? 'Chargement...' : isSignUp ? "S'inscrire" : 'Se connecter'}
          </span>
        </button>
      </form>

      <div className="mt-6 pt-4 border-t border-[#353535]/50 text-center space-y-2">
        <button
          onClick={() => { setIsSignUp(!isSignUp); setErrorMsg(''); }}
          className="text-xs text-primary hover:text-secondary hover:underline transition-colors font-mono cursor-pointer"
        >
          {isSignUp ? 'Vous avez déjà un compte ? Se connecter' : 'Nouveau ? Créer un compte'}
        </button>
        <p className="text-[11px] text-foreground/65 font-sans">
          En utilisant ce service, vous acceptez notre{' '}
          <Link href="/confidentialite" className="text-foreground/80 underline hover:text-primary transition-colors">
            politique de confidentialité
          </Link>
          .
        </p>
      </div>
    </div>
  );
}
