'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { assertAdmin } from '@/lib/auth/assert-role';
import {
  clubSettingsSchema,
  type ClubSettings,
  type ClubSettingsInput,
  DEFAULT_PUBLIC_IDENTITY,
} from './settings-schema';

type ClubSettingsTableClient = {
  from: (table: string) => {
    select: (cols: string) => {
      eq: (col: string, val: number) => {
        maybeSingle: () => Promise<{ data: Record<string, unknown> | null; error: { message: string } | null }>;
      };
    };
    upsert: (
      payload: Record<string, unknown>,
      opts: { onConflict: string }
    ) => {
      select: (cols: string) => {
        single: () => Promise<{ data: Record<string, unknown> | null; error: { message: string } | null }>;
      };
    };
  };
};

function mapRow(row: Record<string, unknown>): ClubSettings {
  return {
    id: Number(row.id || 1),
    club_name: String(row.club_name || DEFAULT_PUBLIC_IDENTITY.club_name),
    club_subtitle: String(row.club_subtitle || DEFAULT_PUBLIC_IDENTITY.club_subtitle),
    affiliation_text: String(row.affiliation_text || DEFAULT_PUBLIC_IDENTITY.affiliation_text),
    bce_number: String(row.bce_number || DEFAULT_PUBLIC_IDENTITY.bce_number),
    rpm_text: String(row.rpm_text || DEFAULT_PUBLIC_IDENTITY.rpm_text),
    address_full: String(row.address_full || DEFAULT_PUBLIC_IDENTITY.address_full),
    phone: String(row.phone || DEFAULT_PUBLIC_IDENTITY.phone),
    email: String(row.email || DEFAULT_PUBLIC_IDENTITY.email),
    bank_name: String(row.bank_name || ''),
    bank_iban: String(row.bank_iban || ''),
    updated_at: row.updated_at ? String(row.updated_at) : null,
  };
}

/**
 * Lecture publique des parametres legaux et bancaires du club (sans donnees sensibles).
 * Retourne bank_iban='' si la base est indisponible afin de ne jamais exposer d'IBAN fige en dur.
 */
export async function getClubSettings(): Promise<{
  data: ClubSettings | null;
  error: string | null;
}> {
  try {
    const raw = await createClient();
    const sb = raw as unknown as ClubSettingsTableClient;
    const { data, error } = await sb
      .from('sbc_club_settings')
      .select('id, club_name, club_subtitle, affiliation_text, bce_number, rpm_text, address_full, phone, email, bank_name, bank_iban, updated_at')
      .eq('id', 1)
      .maybeSingle();

    if (error) {
      return { data: null, error: error.message };
    }
    if (!data) {
      return { data: null, error: 'Parametres du club introuvables en base.' };
    }
    return { data: mapRow(data), error: null };
  } catch (err: unknown) {
    return {
      data: null,
      error: err instanceof Error ? err.message : 'Erreur lecture parametres du club.',
    };
  }
}

/**
 * Mise a jour des parametres legaux et bancaires (reservee aux admins).
 */
export async function updateClubSettings(
  input: ClubSettingsInput
): Promise<{ success: boolean; data: ClubSettings | null; error: string | null }> {
  const parsed = clubSettingsSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      data: null,
      error: parsed.error.issues[0]?.message || 'Donnees invalides.',
    };
  }

  try {
    const raw = await createClient();
    const auth = await assertAdmin(raw);
    if (!auth.authorized || !auth.user) {
      return { success: false, data: null, error: auth.error || 'Acces refuse.' };
    }

    const sb = raw as unknown as ClubSettingsTableClient;
    const payload = {
      id: 1,
      ...parsed.data,
      updated_at: new Date().toISOString(),
      updated_by: auth.user.id,
    };

    const { data, error } = await sb
      .from('sbc_club_settings')
      .upsert(payload, { onConflict: 'id' })
      .select('id, club_name, club_subtitle, affiliation_text, bce_number, rpm_text, address_full, phone, email, bank_name, bank_iban, updated_at')
      .single();

    if (error || !data) {
      return { success: false, data: null, error: error?.message || 'Erreur sauvegarde.' };
    }

    revalidatePath('/', 'layout');
    revalidatePath('/admin');
    revalidatePath('/admin/comptabilite');
    revalidatePath('/admin/asbl');
    revalidatePath('/mentions-legales');
    revalidatePath('/confidentialite');

    return { success: true, data: mapRow(data), error: null };
  } catch (err: unknown) {
    return {
      success: false,
      data: null,
      error: err instanceof Error ? err.message : 'Erreur sauvegarde parametres.',
    };
  }
}
