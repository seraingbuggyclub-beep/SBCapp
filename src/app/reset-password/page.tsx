'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertCircle, ArrowLeft, Loader2 } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import ResetPasswordForm from '@/modules/auth/components/ResetPasswordForm';

function cleanUrlParams() {
  window.history.replaceState({}, document.title, window.location.pathname);
}

export default function ResetPasswordPage() {
  const [supabase] = useState(() => createClient());
  const [checking, setChecking] = useState(true);
  const [ready, setReady] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let active = true;

    const { data: listener } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY' && active) {
        setErrorMsg('');
        setReady(true);
        setChecking(false);
      }
    });

    async function verifyRecovery() {
      try {
        const params = new URLSearchParams(window.location.search);
        const recoveryParam = params.get('recovery');
        const errorParam = params.get('error');
        const tokenHash = params.get('token_hash');
        const type = params.get('type');
        const code = params.get('code');

        if (errorParam) {
          cleanUrlParams();
          if (active) {
            setErrorMsg('Ce lien de réinitialisation est invalide ou expiré.');
            setReady(false);
            setChecking(false);
          }
          return;
        }

        if (recoveryParam === '1') {
          const { data: { user }, error } = await supabase.auth.getUser();
          cleanUrlParams();
          if (!active) return;
          if (error || !user) {
            setErrorMsg('Session de réinitialisation introuvable ou expirée. Veuillez refaire une demande.');
            setReady(false);
          } else {
            setReady(true);
          }
          setChecking(false);
          return;
        }

        // Compatibilité temporaire avec les anciens liens directs contenant token_hash ou code
        if (tokenHash && type === 'recovery') {
          const { error } = await supabase.auth.verifyOtp({
            token_hash: tokenHash,
            type: 'recovery',
          });
          cleanUrlParams();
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
          cleanUrlParams();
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

        if (active) {
          setErrorMsg('Aucun lien de réinitialisation valide détecté. Veuillez refaire une demande.');
          setReady(false);
        }
      } catch {
        if (active) {
          setErrorMsg('Impossible de valider le lien de réinitialisation.');
          setReady(false);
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

  return (
    <div className="min-h-[75vh] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md premium-card p-6 md:p-8 rounded-xl space-y-6">
        <div className="space-y-1.5">
          <Link
            href="/dashboard"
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

        {!checking && ready && <ResetPasswordForm supabase={supabase} />}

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
