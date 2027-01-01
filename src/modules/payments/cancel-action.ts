'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';

const cancelYearSchema = z.number().int().min(2020).max(2100);

/**
 * Permet à un utilisateur connecté d'annuler SA propre demande d'adhésion `pending`
 * pour l'année indiquée, sans jamais toucher à buvette_status ni aux soldes buvette.
 */
export async function cancelMyPendingMembershipPayment(
  year: number
): Promise<{ success: boolean; error: string | null }> {
  const parsed = cancelYearSchema.safeParse(year);
  if (!parsed.success) {
    return { success: false, error: 'Année de saison invalide.' };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { success: false, error: 'Vous devez être connecté.' };
    }

    const rpcClient = supabase as unknown as {
      rpc: (
        fn: string,
        args: Record<string, unknown>
      ) => Promise<{ data: unknown; error: { message: string } | null }>;
    };

    const { error } = await rpcClient.rpc('cancel_my_pending_membership', {
      p_year: parsed.data,
    });

    if (error) {
      return { success: false, error: error.message };
    }

    revalidatePath('/');
    revalidatePath('/dashboard');
    revalidatePath('/admin');
    return { success: true, error: null };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Erreur lors de l\'annulation.',
    };
  }
}
