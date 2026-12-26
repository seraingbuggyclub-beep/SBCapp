'use client';

import React from 'react';
import { Lock, AlertTriangle } from 'lucide-react';

interface AdminUnlockGateProps {
  adminPass: string;
  passError: string;
  onPassChange: (value: string) => void;
  onSubmit: (e: React.FormEvent) => void;
}

export default function AdminUnlockGate({
  adminPass,
  passError,
  onPassChange,
  onSubmit,
}: AdminUnlockGateProps) {
  return (
    <div className="max-w-md mx-auto py-12 space-y-6">
      <div className="premium-card p-8 rounded-lg border border-[#353535] text-center space-y-4">
        <div className="w-16 h-16 rounded-full bg-secondary/15 border-2 border-secondary text-secondary flex items-center justify-center mx-auto">
          <Lock className="w-8 h-8" />
        </div>
        <div>
          <h2 className="font-anybody font-black text-2xl uppercase tracking-tight sport-skew text-white">
            Espace Administrateur
          </h2>
          <p className="text-xs text-foreground/50 font-mono mt-1">
            Veuillez confirmer votre mot de passe pour accéder au panneau de gestion.
          </p>
        </div>

        {passError && (
          <div className="p-3 bg-secondary/20 border border-secondary/40 text-secondary rounded text-xs font-mono flex items-center gap-2 text-left">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{passError}</span>
          </div>
        )}

        <form onSubmit={onSubmit} className="space-y-4 pt-2">
          <input
            spellCheck={false}
            type="password"
            value={adminPass}
            onChange={(e) => onPassChange(e.target.value)}
            placeholder="Mot de passe de session..."
            className="w-full bg-background border border-[#353535] rounded px-3 py-2 text-sm text-white focus:outline-none focus:border-primary font-mono"
          />
          <button type="submit" className="w-full premium-btn text-xs">
            <span className="transform skew-x-8">Déverrouiller l&apos;administration</span>
          </button>
        </form>
      </div>
    </div>
  );
}
