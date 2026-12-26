'use client';

import React from 'react';
import { Check, Circle } from 'lucide-react';
import { getPasswordChecks } from '../schemas/password.schema';

interface PasswordStrengthIndicatorProps {
  password: string;
}

export default function PasswordStrengthIndicator({ password }: PasswordStrengthIndicatorProps) {
  const checks = getPasswordChecks(password);

  return (
    <ul className="grid grid-cols-2 gap-x-3 gap-y-1 mt-1.5 font-mono text-[10px]">
      {checks.map((c) => (
        <li
          key={c.id}
          className={`flex items-center gap-1 transition-colors ${
            c.met ? 'text-emerald-400' : 'text-foreground/40'
          }`}
        >
          {c.met ? (
            <Check className="w-3 h-3 shrink-0" />
          ) : (
            <Circle className="w-2.5 h-2.5 shrink-0" />
          )}
          <span>{c.label}</span>
        </li>
      ))}
    </ul>
  );
}
