'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { assertAdmin } from '@/lib/auth/assert-role';

const bankOpeningSchema = z.object({
  year: z.number().int().min(2020).max(2100),
  amount: z.number().finite().min(-100000).max(1000000),
});

type CashBookOpeningClient = {
  from: (table: string) => {
    select: (cols: string) => {
      eq: (col: string, val: number) => {
        maybeSingle: () => Promise<{
          data: { opening_balance?: number; bank_opening_balance?: number } | null;
          error: { message: string } | null;
        }>;
      };
    };
    upsert: (
      payload: Record<string, unknown>,
      opts: { onConflict: string }
    ) => Promise<{ error: { message: string } | null }>;
  };
};

/**
 * Lit le solde bancaire initial (report a nouveau) d'un exercice.
 */
export async function getBankOpeningBalance(
  year: number
): Promise<{ bankOpeningBalance: number; error: string | null }> {
  const parsed = z.number().int().min(2020).max(2100).safeParse(year);
  if (!parsed.success) {
    return { bankOpeningBalance: 0, error: 'Exercice invalide.' };
  }

  try {
    const raw = await createClient();
    const auth = await assertAdmin(raw);
    if (!auth.authorized) {
      return { bankOpeningBalance: 0, error: auth.error || 'Acces refuse.' };
    }

    const sb = raw as unknown as CashBookOpeningClient;
    const { data, error } = await sb
      .from('cash_book_openings')
      .select('bank_opening_balance')
      .eq('year', parsed.data)
      .maybeSingle();

    if (error) {
      return { bankOpeningBalance: 0, error: error.message };
    }
    return { bankOpeningBalance: Number(data?.bank_opening_balance || 0), error: null };
  } catch (err: unknown) {
    return {
      bankOpeningBalance: 0,
      error: err instanceof Error ? err.message : 'Erreur lecture report bancaire.',
    };
  }
}

/**
 * Enregistre le solde bancaire initial (report a nouveau) d'un exercice
 * sans ecraser le solde d'ouverture especes (opening_balance).
 */
export async function upsertBankOpeningBalance(
  year: number,
  amount: number
): Promise<{ success: boolean; error: string | null }> {
  const parsed = bankOpeningSchema.safeParse({ year, amount });
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || 'Montant invalide.',
    };
  }

  try {
    const raw = await createClient();
    const auth = await assertAdmin(raw);
    if (!auth.authorized) {
      return { success: false, error: auth.error || 'Acces refuse.' };
    }

    const sb = raw as unknown as CashBookOpeningClient;
    const { data: existing } = await sb
      .from('cash_book_openings')
      .select('opening_balance')
      .eq('year', parsed.data.year)
      .maybeSingle();

    const { error } = await sb
      .from('cash_book_openings')
      .upsert(
        {
          year: parsed.data.year,
          opening_balance: Number(existing?.opening_balance || 0),
          bank_opening_balance: parsed.data.amount,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'year' }
      );

    if (error) {
      return { success: false, error: error.message };
    }

    revalidatePath('/admin/comptabilite');
    return { success: true, error: null };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Erreur sauvegarde report bancaire.',
    };
  }
}
