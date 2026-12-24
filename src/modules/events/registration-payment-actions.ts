'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { assertReferentOrAdmin } from '@/lib/auth/assert-role';
import {
  validateEventRegistrationSchema,
  cancelEventRegistrationSchema,
} from './schemas/registration.schema';

export async function validateEventRegistrationPayment(
  registrationId: string,
  paymentMethod: 'bank_transfer' | 'cash' | 'free' | 'virement' | 'autre'
): Promise<{ success: boolean; error: string | null }> {
  try {
    const parsed = validateEventRegistrationSchema.safeParse({ registrationId, paymentMethod });
    if (!parsed.success) {
      return { success: false, error: parsed.error.issues[0]?.message || 'Paramètres invalides.' };
    }

    const supabase = await createClient();
    const auth = await assertReferentOrAdmin(supabase, null, 'can_manage_event_registrations');
    if (!auth.authorized || !auth.user) {
      return { success: false, error: auth.error || 'Action réservée aux administrateurs ou référents courses.' };
    }

    const { error: rpcErr } = await supabase.rpc('validate_event_registration_atomic', {
      p_registration_id: parsed.data.registrationId,
      p_payment_method: parsed.data.paymentMethod,
    });

    if (rpcErr) {
      return { success: false, error: rpcErr.message };
    }

    revalidatePath('/admin/events');
    revalidatePath('/admin/comptabilite');
    revalidatePath('/events');
    revalidatePath('/dashboard');
    return { success: true, error: null };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'Erreur validation course' };
  }
}

export async function cancelEventRegistrationAdmin(
  registrationId: string
): Promise<{ success: boolean; error: string | null }> {
  try {
    const parsed = cancelEventRegistrationSchema.safeParse({ registrationId });
    if (!parsed.success) {
      return { success: false, error: parsed.error.issues[0]?.message || 'Inscription invalide.' };
    }

    const supabase = await createClient();
    const auth = await assertReferentOrAdmin(supabase, null, 'can_manage_event_registrations');
    if (!auth.authorized) {
      return { success: false, error: auth.error || 'Action refusée.' };
    }

    const { error } = await supabase
      .from('sbc_event_registrations')
      .update({ payment_status: 'cancelled' })
      .eq('id', parsed.data.registrationId);

    if (error) return { success: false, error: error.message };

    revalidatePath('/admin/events');
    revalidatePath('/events');
    return { success: true, error: null };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'Erreur annulation' };
  }
}
