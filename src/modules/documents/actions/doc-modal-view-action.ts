'use server';

import { createClient } from '@/lib/supabase/server';

/**
 * Incrémente le compteur `doc_modal_views_without_accept` pour l'utilisateur connecté uniquement
 * via la RPC SECURITY DEFINER `increment_doc_modal_view()`.
 */
export async function incrementDocModalView(): Promise<void> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const rpcClient = supabase as unknown as {
      rpc: (fn: string) => Promise<{ error: { message: string } | null }>;
    };
    await rpcClient.rpc('increment_doc_modal_view');
  } catch {
    // Non bloquant si la migration SQL n'est pas encore appliquée
  }
}
