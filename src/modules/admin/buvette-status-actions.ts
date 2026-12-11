'use server';

import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { hasPermission } from './permissions';
import { BuvetteStatus, ModulePermissionsMap } from '@/types/models';

const updateBuvetteStatusSchema = z.object({
  memberId: z.string().uuid('Identifiant membre invalide.'),
  buvetteStatus: z.enum(['pending', 'active', 'suspended']),
});

export async function updateMemberBuvetteStatus(
  memberId: string,
  buvetteStatus: BuvetteStatus
): Promise<{ success: boolean; error: string | null }> {
  try {
    const parsed = updateBuvetteStatusSchema.safeParse({ memberId, buvetteStatus });
    if (!parsed.success) {
      return { success: false, error: parsed.error.issues[0]?.message || 'Paramètres invalides.' };
    }

    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { success: false, error: 'Non authentifié.' };

    const { data: callerProfile } = await supabase
      .from('sbc_members')
      .select('role, permissions, email')
      .eq('id', user.id)
      .single();

    const isAuthorized = hasPermission(
      callerProfile?.role,
      callerProfile?.permissions as ModulePermissionsMap,
      'members',
      'edit',
      callerProfile?.email
    );

    if (!isAuthorized) {
      return { success: false, error: "Accès refusé. Vous n'avez pas la permission de modifier les membres." };
    }

    const { error } = await supabase
      .from('sbc_members')
      .update({
        buvette_status: parsed.data.buvetteStatus,
        updated_at: new Date().toISOString(),
      })
      .eq('id', parsed.data.memberId);

    if (error) return { success: false, error: error.message };

    revalidatePath('/admin');
    revalidatePath('/dashboard');
    revalidatePath('/buvette/self-service');
    return { success: true, error: null };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'Erreur mise à jour buvette' };
  }
}
