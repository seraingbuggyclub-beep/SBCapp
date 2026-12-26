'use server';

import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { assertAdmin } from '@/lib/auth/assert-role';

export type ClubTariffCategory = 'COURSE' | 'OPTION' | 'DIVERS';

export interface ClubTariffItem {
  id: string;
  category: ClubTariffCategory;
  label: string;
  description: string | null;
  amount: number;
  is_active: boolean;
  display_order: number;
  updated_at: string;
}

const upsertTariffSchema = z.object({
  id: z.string().uuid().optional(),
  category: z.enum(['COURSE', 'OPTION', 'DIVERS']),
  label: z.string().trim().min(1, 'Libellé requis.').max(120),
  description: z.string().trim().max(300).nullable().optional(),
  amount: z.number().finite().min(0, 'Montant invalide.').max(10000),
  is_active: z.boolean().default(true),
  display_order: z.number().int().min(0).max(999).default(0),
});

const toggleTariffSchema = z.object({
  id: z.string().uuid('Identifiant tarif invalide.'),
  is_active: z.boolean(),
});

// Client non typé pour la nouvelle table avant régénération des types Supabase
type AnyTableClient = {
  from: (table: string) => {
    select: (cols: string) => {
      order: (col: string, opts: { ascending: boolean }) => {
        order: (col: string, opts: { ascending: boolean }) => Promise<{ data: ClubTariffItem[] | null; error: { message: string } | null }>;
      };
    };
    insert: (payload: Record<string, unknown>) => Promise<{ error: { message: string } | null }>;
    update: (payload: Record<string, unknown>) => {
      eq: (col: string, val: string) => Promise<{ error: { message: string } | null }>;
    };
  };
};

export async function getClubTariffs(): Promise<{ data: ClubTariffItem[]; error: string | null }> {
  try {
    const supabase = (await createClient()) as unknown as AnyTableClient;
    const { data, error } = await supabase
      .from('club_tariffs')
      .select('*')
      .order('category', { ascending: true })
      .order('display_order', { ascending: true });

    if (error) return { data: [], error: error.message };
    return {
      data: (data || []).map((t) => ({ ...t, amount: Number(t.amount || 0) })),
      error: null,
    };
  } catch (err: unknown) {
    return { data: [], error: err instanceof Error ? err.message : 'Erreur chargement tarifs' };
  }
}

export async function upsertClubTariff(
  input: z.infer<typeof upsertTariffSchema>
): Promise<{ success: boolean; error: string | null }> {
  try {
    const parsed = upsertTariffSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, error: parsed.error.issues[0]?.message || 'Données tarifaires invalides.' };
    }

    const rawClient = await createClient();
    const auth = await assertAdmin(rawClient);
    if (!auth.authorized) return { success: false, error: auth.error || 'Accès refusé.' };

    const supabase = rawClient as unknown as AnyTableClient;
    const payload = {
      category: parsed.data.category,
      label: parsed.data.label,
      description: parsed.data.description || null,
      amount: parsed.data.amount,
      is_active: parsed.data.is_active,
      display_order: parsed.data.display_order,
      updated_at: new Date().toISOString(),
    };

    const { error } = parsed.data.id
      ? await supabase.from('club_tariffs').update(payload).eq('id', parsed.data.id)
      : await supabase.from('club_tariffs').insert(payload);

    if (error) return { success: false, error: error.message };
    revalidatePath('/admin');
    return { success: true, error: null };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'Erreur sauvegarde tarif' };
  }
}

export async function toggleClubTariffActive(
  id: string,
  is_active: boolean
): Promise<{ success: boolean; error: string | null }> {
  try {
    const parsed = toggleTariffSchema.safeParse({ id, is_active });
    if (!parsed.success) {
      return { success: false, error: parsed.error.issues[0]?.message || 'Paramètres invalides.' };
    }

    const rawClient = await createClient();
    const auth = await assertAdmin(rawClient);
    if (!auth.authorized) return { success: false, error: auth.error || 'Accès refusé.' };

    const supabase = rawClient as unknown as AnyTableClient;
    const { error } = await supabase
      .from('club_tariffs')
      .update({ is_active: parsed.data.is_active, updated_at: new Date().toISOString() })
      .eq('id', parsed.data.id);

    if (error) return { success: false, error: error.message };
    revalidatePath('/admin');
    return { success: true, error: null };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'Erreur mise à jour tarif' };
  }
}
