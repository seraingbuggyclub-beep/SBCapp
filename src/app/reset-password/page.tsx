'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { z } from 'zod';
import { KeyRound, Eye, EyeOff, CheckCircle2, AlertCircle, ArrowLeft, Loader2 } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { strongPasswordSchema, isStrongPassword } from '@/modules/members/schemas/password.schema';
import PasswordStrengthIndicator from '@/modules/members/components/PasswordStrengthIndicator';

const resetPasswordSchema = z
  .object({
    password: strongPasswordSchema,
    confirmPassword: z.string().min(1, 'Veuillez confirmer le nouveau mot de passe.'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Les deux mots de passe ne correspondent pas.',
  });

export default function ResetPasswordPage() {
  const router = useRouter();
  const [supabase] = useState(() => createClient());

  const [checking, setChecking] = useState(true);
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    let active = true;

    const { data: listener } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY' && active) {
        setReady(true);
        setChecking(false);
      }
    });

    async function verifyRecovery() {
      try {
        const params = new URLSearchParams(window.location.search);
        const tokenHash = params.get('token_hash');
        const type = params.get('type');
        const code = params.get('code');

        if (tokenHash && type === 'recovery') {
          const { error } = await supabase.auth.verifyOtp({
            token_hash: tokenHash,
            type: 'recovery',
          });
          if (!active) return;
          if (error) {
            setErrorMsg('Ce lien de réinitialisation est invalide ou expiré.');
            setReady(false);
          } else {
            setReady(true);
          }
          setChecking(false);
          return;
        }

        if (code) {
          const { error } = await supabase.auth.exchangeCodeForSession(code);
          if (!active) return;
          if (error) {
            setErrorMsg('Ce lien de réinitialisation est invalide ou expiré.');
            setReady(false);
          } else {
            setReady(true);
          }
          setChecking(false);
          return;
        }

        const { data: { session } } = await supabase.auth.getSession();
        if (!active) return;
        if (session) {
          setReady(true);
        } else {
          setErrorMsg('Aucun jeton de réinitialisation valide détecté. Veuillez refaire une demande.');
        }
      } catch {
        if (active) {
          setErrorMsg('Impossible de valider le lien de réinitialisation.');
        }
      } finally {
        if (active) setChecking(false);
      }
    }

    verifyRecovery();
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [supabase]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const parsed = resetPasswordSchema.safeParse({ password, confirmPassword });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message || 'Mot de passe invalide.');
      return;
    }

    setSubmitting(true);
    const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
    setSubmitting(false);

    if (error) {
      setErrorMsg(error.message || 'Erreur lors de la mise à jour du mot de passe.');
      return;
    }

    setSuccessMsg('Votre mot de passe a été mis à jour avec succès. Redirection en cours...');
    setTimeout(() => {
      router.push('/dashboard');
    }, 1800);
  };

  const passwordsMatch = isStrongPassword(password) && password === confirmPassword;

  return (
    <div className="min-h-[75vh] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md premium-card p-6 md:p-8 rounded-xl space-y-6">
        <div className="space-y-1.5">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-mono text-foreground/60 hover:text-primary transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Retour à la connexion</span>
          </Link>
          <h1 className="font-anybody font-black text-2xl uppercase tracking-tight text-white sport-skew">
            Nouveau <span className="text-primary">mot de passe</span>
          </h1>
          <p className="text-xs font-mono text-foreground/60">
            Choisissez un nouveau mot de passe d&apos;au moins 8 caractères et confirmez-le.
          </p>
        </div>

        {checking && (
          <div className="py-8 flex flex-col items-center gap-2 text-xs font-mono text-foreground/60">
            <Loader2 className="w-5 h-5 animate-spin text-primary" />
            <span>Validation du lien sécurisé...</span>
          </div>
        )}

        {!checking && errorMsg && (
          <div className="p-3 rounded-lg bg-secondary/15 border border-secondary/40 text-secondary text-xs font-mono flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-mono flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{successMsg}</span>
          </div>
        )}

        {!checking && ready && !successMsg && (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-[10px] font-mono uppercase tracking-wider text-foreground/50 mb-1">
                Nouveau mot de passe *
              </label>
              <div className="relative">
                <KeyRound className="absolute left-3 top-2.5 w-4 h-4 text-foreground/35 pointer-events-none" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-background border border-[#353535] rounded pl-10 pr-10 py-2 text-sm text-white focus:outline-none focus:border-primary font-sans"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-foreground/40 hover:text-white cursor-pointer"
                  aria-label={showPassword ? 'Masquer' : 'Afficher'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <PasswordStrengthIndicator password={password} />
            </div>

            <div>
              <label className="block text-[10px] font-mono uppercase tracking-wider text-foreground/50 mb-1">
                Confirmer le mot de passe *
              </label>
              <div className="relative">
                <KeyRound className="absolute left-3 top-2.5 w-4 h-4 text-foreground/35 pointer-events-none" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full bg-background border border-[#353535] rounded pl-10 pr-3 py-2 text-sm text-white focus:outline-none focus:border-primary font-sans"
                />
              </div>
              {confirmPassword.length > 0 && password !== confirmPassword && (
                <p className="text-[11px] font-mono text-secondary mt-1">
                  Les mots de passe ne correspondent pas.
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting || !passwordsMatch}
              className="w-full premium-btn py-2.5 text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <span className="transform skew-x-8">
                {submitting ? 'Mise à jour...' : 'Enregistrer le nouveau mot de passe'}
              </span>
            </button>
          </form>
        )}

        {!checking && !ready && (
          <Link
            href="/forgot-password"
            className="w-full inline-flex items-center justify-center py-2.5 rounded border border-[#353535] hover:border-primary text-xs font-mono text-white transition-colors"
          >
            Demander un nouveau lien
          </Link>
        )}
      </div>
    </div>
  );
}
