import { z } from 'zod';
import { CLUB_CONFIG } from '@/config/club';

const IBAN_REGEX = /^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/;

export function normalizeIban(raw: string): string {
  return raw.replace(/\s+/g, '').toUpperCase();
}

export function formatIban(raw: string): string {
  const clean = normalizeIban(raw);
  return clean.replace(/(.{4})/g, '$1 ').trim();
}

export const clubSettingsSchema = z.object({
  club_name: z.string().trim().min(2, 'Le nom du club est requis.').max(120),
  club_subtitle: z.string().trim().min(2, 'La ligne sous le nom est requise.').max(200),
  affiliation_text: z.string().trim().min(2, 'La mention d\'affiliation est requise.').max(250),
  bce_number: z.string().trim().min(4, 'Le numero BCE / TVA est requis.').max(40),
  rpm_text: z.string().trim().min(2, 'Le RPM est requis.').max(60),
  address_full: z.string().trim().min(5, 'Le siege social est requis.').max(250),
  phone: z.string().trim().min(6, 'Le telephone est requis.').max(40),
  email: z.string().trim().email('Adresse e-mail invalide.').max(120),
  bank_name: z.string().trim().min(2, 'Le nom de la banque est requis.').max(100),
  bank_iban: z
    .string()
    .trim()
    .min(1, 'Le numero IBAN est requis.')
    .transform((v) => formatIban(v))
    .refine((v) => IBAN_REGEX.test(normalizeIban(v)), {
      message: 'Format IBAN invalide (ex: BE00 0000 0000 0000).',
    }),
});

export type ClubSettingsInput = z.infer<typeof clubSettingsSchema>;

export interface ClubSettings extends ClubSettingsInput {
  id: number;
  updated_at: string | null;
}

/**
 * Valeurs par defaut non bancaires uniquement (utilisees si la base ne repond pas).
 * Aucun IBAN ni nom de banque n'est code en dur par securite.
 */
export const DEFAULT_PUBLIC_IDENTITY: ClubSettings = {
  id: 1,
  club_name: CLUB_CONFIG.name.toUpperCase(),
  club_subtitle: `${CLUB_CONFIG.legalForm} • Fondée en ${CLUB_CONFIG.foundationYear}`,
  affiliation_text: `Club officiel affilié à la ${CLUB_CONFIG.affiliation.name}.`,
  bce_number: CLUB_CONFIG.bce,
  rpm_text: CLUB_CONFIG.rpm,
  address_full: CLUB_CONFIG.address.full,
  phone: CLUB_CONFIG.contact.phone,
  email: CLUB_CONFIG.contact.email,
  bank_name: '',
  bank_iban: '',
  updated_at: null,
};

export function hasValidBankDetails(settings: Pick<ClubSettings, 'bank_iban' | 'bank_name'> | null | undefined): boolean {
  if (!settings) return false;
  return Boolean(settings.bank_iban && IBAN_REGEX.test(normalizeIban(settings.bank_iban)));
}
