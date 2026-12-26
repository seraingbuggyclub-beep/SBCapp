'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { z } from 'zod';
import { KeyRound, Eye, EyeOff, CheckCircle2, AlertCircle } from 'lucide-react';
import { type SupabaseClient } from '@supabase/supabase-js';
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

interface ResetPasswordFormProps {
  supabase: SupabaseClient;
}

export default function ResetPasswordForm({ supabase }: ResetPasswordFormProps) {
  const router = useRouter();
  const redirectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current) {
        clearTimeout(redirectTimerRef.current);
      }
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const parsed = resetPasswordSchema.safeParse({ password, confirmPassword });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message || 'Mot de passe invalide.');
      return;
    }

    setSubmitting(true);
    try {
      const { data, error } = await supabase.auth.updateUser({
        password: parsed.data.password,
      });

      if (error || !data?.user) {
        setErrorMsg(
          error?.message || 'Erreur lors de la mise à jour du mot de passe. Veuillez recommencer.'
        );
        return;
      }

      await supabase.auth.signOut();
      setSuccessMsg(
        'Votre mot de passe a été mis à jour avec succès. Veuillez vous reconnecter avec votre nouveau mot de passe.'
      );
      router.refresh();
      redirectTimerRef.current = setTimeout(() => {
        router.push('/dashboard');
        router.refresh();
      }, 2200);
    } catch {
      setErrorMsg('Impossible de mettre à jour le mot de passe. Veuillez réessayer.');
    } finally {
      setSubmitting(false);
    }
  };

  const passwordsMatch = isStrongPassword(password) && password === confirmPassword;

  if (successMsg) {
    return (
      <div className="space-y-4">
        <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-mono flex items-start gap-2.5 leading-relaxed">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{successMsg}</span>
        </div>
        <Link
          href="/dashboard"
          className="w-full premium-btn py-2.5 text-xs flex items-center justify-center gap-2"
        >
          <span className="transform skew-x-8">Aller à la connexion</span>
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {errorMsg && (
        <div className="p-3 rounded-lg bg-secondary/15 border border-secondary/40 text-secondary text-xs font-mono flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div>
        <label className="block text-[10px] font-mono uppercase tracking-wider text-foreground/50 mb-1">
          Nouveau mot de passe *
        </label>
        <div className="relative">
          <KeyRound className="absolute left-3 top-2.5 w-4 h-4 text-foreground/35 pointer-events-none" />
          <input spellCheck={false}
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
          <input spellCheck={false}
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
  );
}
