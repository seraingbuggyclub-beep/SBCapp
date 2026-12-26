'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Mail, ArrowLeft, CheckCircle2, AlertCircle, Send } from 'lucide-react';
import { requestPasswordReset } from '@/modules/auth/password-reset-actions';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [sentMessage, setSentMessage] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg('');
    setSentMessage('');

    const res = await requestPasswordReset(email);
    setLoading(false);

    if (!res.success) {
      setErrorMsg(res.error || 'Veuillez vérifier votre adresse email.');
      return;
    }
    setSentMessage(res.message);
  };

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
            Mot de passe <span className="text-primary">oublié</span>
          </h1>
          <p className="text-xs font-mono text-foreground/60">
            Saisissez votre adresse email pour recevoir un lien de réinitialisation sécurisé.
          </p>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-lg bg-secondary/15 border border-secondary/40 text-secondary text-xs font-mono flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {sentMessage ? (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-mono flex items-start gap-2.5 leading-relaxed">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{sentMessage}</span>
            </div>
            <Link
              href="/"
              className="w-full premium-btn py-2.5 text-xs flex items-center justify-center gap-2"
            >
              <span className="transform skew-x-8">Retour à la connexion</span>
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-[10px] font-mono uppercase tracking-wider text-foreground/50 mb-1">
                Adresse email *
              </label>
              <div className="relative">
                <Mail className="absolute left-3 top-2.5 w-4 h-4 text-foreground/35 pointer-events-none" />
                <input spellCheck={false}
                  type="email"
                  required
                  autoComplete="email"
                  inputMode="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="pilote@gmail.com"
                  className="w-full bg-background border border-[#353535] rounded pl-10 pr-3 py-2 text-sm text-white focus:outline-none focus:border-primary font-sans"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full premium-btn py-2.5 text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span className="transform skew-x-8">
                {loading ? 'Envoi en cours...' : 'Recevoir le lien'}
              </span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
