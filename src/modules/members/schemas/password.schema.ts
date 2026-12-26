import { z } from 'zod';

export const strongPasswordSchema = z
  .string()
  .min(8, 'Au moins 8 caractères requis.')
  .regex(/[A-Z]/, 'Au moins 1 lettre majuscule requise.')
  .regex(/[0-9]/, 'Au moins 1 chiffre requis.')
  .regex(/[^A-Za-z0-9]/, 'Au moins 1 caractère spécial requis.');

export interface PasswordCheckItem {
  id: 'length' | 'uppercase' | 'number' | 'special';
  label: string;
  met: boolean;
}

export function getPasswordChecks(password: string): PasswordCheckItem[] {
  return [
    { id: 'length', label: '8 caractères min.', met: password.length >= 8 },
    { id: 'uppercase', label: '1 majuscule', met: /[A-Z]/.test(password) },
    { id: 'number', label: '1 chiffre', met: /[0-9]/.test(password) },
    { id: 'special', label: '1 caractère spécial', met: /[^A-Za-z0-9]/.test(password) },
  ];
}

export function isStrongPassword(password: string): boolean {
  return strongPasswordSchema.safeParse(password).success;
}
