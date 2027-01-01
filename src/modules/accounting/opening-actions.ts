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

export interface ResolvedOpeningBalances {
  cashOpening: number;
  bankOpening: number;
  cashCarriedOver: boolean;
  bankCarriedOver: boolean;
}

/**
 * Calcule automatiquement le report à nouveau (espèces & banque) d'un exercice Y.
 * Si `cash_book_openings` n'a pas de ligne pour Y, reprend le solde de clôture de Y-1.
 */
export async function getResolvedOpeningBalances(
  year: number
): Promise<ResolvedOpeningBalances> {
  const empty: ResolvedOpeningBalances = {
    cashOpening: 0,
    bankOpening: 0,
    cashCarriedOver: false,
    bankCarriedOver: false,
  };

  try {
    const raw = await createClient();
    const auth = await assertAdmin(raw);
    if (!auth.authorized) return empty;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const sb = raw as unknown as { from: (t: string) => any };
    const [{ data: openingsRows }, { data: txRows }] = await Promise.all([
      sb.from('cash_book_openings').select('year, opening_balance, bank_opening_balance'),
      raw
        .from('accounting_transactions')
        .select('date, type, payment_method, amount')
        .lt('date', `${year}-01-01`),
    ]);

    const openingsByYear = new Map<number, { cash: number; bank: number }>();
    for (const row of (openingsRows || []) as Array<{
      year: number;
      opening_balance?: number;
      bank_opening_balance?: number;
    }>) {
      openingsByYear.set(Number(row.year), {
        cash: Number(row.opening_balance || 0),
        bank: Number(row.bank_opening_balance || 0),
      });
    }

    const explicitCurrent = openingsByYear.get(year);

    const netByYear = new Map<number, { cash: number; bank: number }>();
    let minTxYear = year;
    for (const t of (txRows || []) as Array<{
      date: string;
      type: string;
      payment_method: string;
      amount: number;
    }>) {
      const y = Number(String(t.date || '').slice(0, 4));
      if (!Number.isInteger(y) || y >= year) continue;
      if (y < minTxYear) minTxYear = y;
      const cur = netByYear.get(y) || { cash: 0, bank: 0 };
      const signed = t.type === 'RECETTE' ? Number(t.amount || 0) : -Number(t.amount || 0);
      if (t.payment_method === 'ESPECES') cur.cash += signed;
      else cur.bank += signed;
      netByYear.set(y, cur);
    }

    let startYear = minTxYear;
    for (const y of openingsByYear.keys()) {
      if (y < startYear) startYear = y;
    }

    let runningCash = 0;
    let runningBank = 0;
    for (let y = startYear; y < year; y += 1) {
      const ov = openingsByYear.get(y);
      if (ov) {
        runningCash = ov.cash;
        runningBank = ov.bank;
      }
      const delta = netByYear.get(y);
      if (delta) {
        runningCash += delta.cash;
        runningBank += delta.bank;
      }
    }

    return {
      cashOpening: Number((explicitCurrent ? explicitCurrent.cash : runningCash).toFixed(2)),
      bankOpening: Number((explicitCurrent ? explicitCurrent.bank : runningBank).toFixed(2)),
      cashCarriedOver: !explicitCurrent,
      bankCarriedOver: !explicitCurrent,
    };
  } catch {
    return empty;
  }
}
