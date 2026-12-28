'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { assertAdmin } from '@/lib/auth/assert-role';

const reorderSchema = z.object({
  table: z.enum(['sbc_race_categories', 'sbc_meal_options', 'sbc_event_titles']),
  orderedIds: z.array(z.string().uuid('Identifiant invalide.')).min(1),
});

type LooseDb = {
  from: (table: string) => any; // eslint-disable-line @typescript-eslint/no-explicit-any
};

/**
 * Reindexe proprement display_order (1..N) pour les parametres Courses & Evenements.
 * Admin uniquement, valide par Zod.
 */
export async function reorderEventParamRows(
  table: 'sbc_race_categories' | 'sbc_meal_options' | 'sbc_event_titles',
  orderedIds: string[]
): Promise<{ success: boolean; error: string | null }> {
  const parsed = reorderSchema.safeParse({ table, orderedIds });
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || 'Données de tri invalides.' };
  }

  try {
    const supabase = await createClient();
    const auth = await assertAdmin(supabase);
    if (!auth.authorized) return { success: false, error: auth.error };

    const db = supabase as unknown as LooseDb;
    const now = new Date().toISOString();

    await Promise.all(
      parsed.data.orderedIds.map((id, idx) =>
        db
          .from(parsed.data.table)
          .update({ display_order: idx + 1, updated_at: now })
          .eq('id', id)
      )
    );

    revalidatePath('/admin');
    revalidatePath('/admin/events');
    return { success: true, error: null };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Erreur réorganisation.',
    };
  }
}
