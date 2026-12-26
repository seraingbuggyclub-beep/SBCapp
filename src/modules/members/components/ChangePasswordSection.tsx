'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { z } from 'zod';
import { Lock, KeyRound, Eye, EyeOff, CheckCircle2, AlertCircle } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Veuillez saisir votre mot de passe actuel.'),
    newPassword: z.string().min(8, 'Le nouveau mot de passe doit contenir au moins 8 caractères.'),
    confirmPassword: z.string().min(8, 'La confirmation doit contenir au moins 8 caractères.'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Les deux nouveaux mots de passe ne correspondent pas.',
  });

interface ChangePasswordSectionProps {
  email: string;
}

export default function ChangePasswordSection({ email }: ChangePasswordSectionProps) {
  const [supabase] = useState(() => createClient());
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const canSubmit =
    currentPassword.length > 0 &&
    newPassword.length >= 8 &&
    newPassword === confirmPassword &&
    !submitting;

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    const parsed = changePasswordSchema.safeParse({
      currentPassword,
      newPassword,
      confirmPassword,
    });
    if (!parsed.success) {
      setFeedback({
        type: 'error',
        text: parsed.error.issues[0]?.message || 'Données invalides.',
      });
      return;
    }

    setSubmitting(true);
    try {
      const { error: verifyErr } = await supabase.auth.signInWithPassword({
        email,
        password: parsed.data.currentPassword,
      });

      if (verifyErr) {
        setFeedback({
          type: 'error',
          text: 'Mot de passe actuel incorrect.',
        });
        setSubmitting(false);
        return;
      }

      const { error: updateErr } = await supabase.auth.updateUser({
        password: parsed.data.newPassword,
      });

      if (updateErr) {
        setFeedback({
          type: 'error',
          text: updateErr.message || 'Impossible de mettre à jour le mot de passe.',
        });
        setSubmitting(false);
        return;
      }

      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setFeedback({
        type: 'success',
        text: 'Mot de passe mis à jour avec succès.',
      });
    } catch {
      setFeedback({
        type: 'error',
        text: 'Une erreur inattendue est survenue.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mt-8 pt-6 border-t border-[#353535] space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-primary">
          <Lock className="w-4 h-4" />
          <h4 className="font-anybody font-bold text-sm uppercase tracking-wider text-white">
            4. Sécurité &amp; mot de passe
          </h4>
        </div>
        <button
          type="button"
          onClick={() => setShowPasswords((v) => !v)}
          className="text-[11px] font-mono text-foreground/50 hover:text-white flex items-center gap-1 cursor-pointer"
        >
          {showPasswords ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          <span>{showPasswords ? 'Masquer' : 'Afficher'}</span>
        </button>
      </div>

      {feedback && (
        <div
          className={`p-3 rounded font-mono text-xs flex items-center gap-2 border ${
            feedback.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
              : 'bg-secondary/15 border-secondary/40 text-secondary'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      <form onSubmit={handleChangePassword} className="space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-[10px] font-mono uppercase tracking-wider text-foreground/50 mb-1">
              Mot de passe actuel *
            </label>
            <div className="relative">
              <KeyRound className="w-3.5 h-3.5 text-foreground/40 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type={showPasswords ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full bg-background border border-[#353535] rounded pl-8 pr-3 py-2 text-xs text-white focus:outline-none focus:border-primary font-sans"
              />
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-mono uppercase tracking-wider text-foreground/50 mb-1">
              Nouveau mot de passe *
            </label>
            <div className="relative">
              <KeyRound className="w-3.5 h-3.5 text-foreground/40 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type={showPasswords ? 'text' : 'password'}
                required
                minLength={8}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Min. 8 caractères"
                className="w-full bg-background border border-[#353535] rounded pl-8 pr-3 py-2 text-xs text-white focus:outline-none focus:border-primary font-sans"
              />
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-mono uppercase tracking-wider text-foreground/50 mb-1">
              Confirmer le nouveau *
            </label>
            <div className="relative">
              <KeyRound className="w-3.5 h-3.5 text-foreground/40 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type={showPasswords ? 'text' : 'password'}
                required
                minLength={8}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full bg-background border border-[#353535] rounded pl-8 pr-3 py-2 text-xs text-white focus:outline-none focus:border-primary font-sans"
              />
            </div>
          </div>
        </div>

        {confirmPassword.length > 0 && newPassword !== confirmPassword && (
          <p className="text-[11px] font-mono text-secondary">
            Les deux nouveaux mots de passe ne correspondent pas.
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <Link
            href="/forgot-password"
            className="text-[11px] font-mono text-foreground/50 hover:text-primary transition-colors"
          >
            Mot de passe oublié ?
          </Link>

          <button
            type="submit"
            disabled={!canSubmit}
            className="premium-btn text-xs px-5 py-2 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Lock className="w-3.5 h-3.5" />
            <span className="transform skew-x-8">
              {submitting ? 'Mise à jour...' : 'Mettre à jour le mot de passe'}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
}
