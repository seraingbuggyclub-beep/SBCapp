'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { assertReferentOrAdmin } from '@/lib/auth/assert-role';
import {
  validateEventRegistrationSchema,
  cancelEventRegistrationSchema,
} from './schemas/registration.schema';

function mapPaymentMethodToDb(method: 'bank_transfer' | 'cash' | 'free' | 'virement' | 'autre'): 'virement' | 'cash' | 'autre' {
  if (method === 'bank_transfer' || method === 'virement') return 'virement';
  if (method === 'cash') return 'cash';
  return 'autre';
}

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

    const { data: reg, error: fetchErr } = await supabase
      .from('sbc_event_registrations')
      .select(`
        id,
        member_id,
        amount_due,
        total_paid,
        payment_status,
        sbc_events ( title ),
        sbc_members ( first_name, last_name, buvette_status )
      `)
      .eq('id', parsed.data.registrationId)
      .single();

    if (fetchErr || !reg) {
      return { success: false, error: 'Inscription introuvable.' };
    }

    if (reg.payment_status === 'paid') {
      return { success: false, error: 'Cette inscription est déjà validée.' };
    }

    if (reg.payment_status === 'cancelled') {
      return { success: false, error: 'Impossible de valider une inscription annulée.' };
    }

    const now = new Date().toISOString();
    const dbMethod = mapPaymentMethodToDb(parsed.data.paymentMethod);
    const amountDue = Number(reg.amount_due || reg.total_paid || 0);
    const effectivePaid = parsed.data.paymentMethod === 'free' ? 0 : amountDue;

    // Garde atomique : empêche une double validation concurrente
    const { data: updatedReg, error: updateErr } = await supabase
      .from('sbc_event_registrations')
      .update({
        payment_status: 'paid',
        payment_method: dbMethod,
        total_paid: effectivePaid,
        validated_by: auth.user.id,
        validated_at: now,
      })
      .eq('id', parsed.data.registrationId)
      .eq('payment_status', 'pending')
      .select('id')
      .maybeSingle();

    if (updateErr) {
      return { success: false, error: updateErr.message };
    }
    if (!updatedReg) {
      return { success: false, error: 'Cette inscription a déjà été traitée.' };
    }

    // Écriture comptable automatique idempotente si montant > 0
    if (effectivePaid > 0) {
      const { data: existingTx } = await supabase
        .from('accounting_transactions')
        .select('id')
        .eq('source_type', 'EVENT_REGISTRATION')
        .eq('source_id', parsed.data.registrationId)
        .maybeSingle();

      if (!existingTx) {
        const ev = reg.sbc_events as unknown as { title?: string } | null;
        const mem = reg.sbc_members as unknown as { first_name?: string; last_name?: string } | null;
        const pilotName = mem ? `${(mem.last_name || '').toUpperCase()} ${mem.first_name || ''}`.trim() : 'Pilote';
        const { error: txErr } = await supabase.from('accounting_transactions').insert({
          date: now.split('T')[0],
          type: 'RECETTE',
          category: 'COURSE',
          payment_method: dbMethod === 'cash' ? 'ESPECES' : 'BANQUE',
          amount: effectivePaid,
          description: `Course ${ev?.title || ''} - ${pilotName}`.trim(),
          source_type: 'EVENT_REGISTRATION',
          source_id: parsed.data.registrationId,
          author_id: auth.user.id,
        });
        if (txErr) {
          console.error('[validateEventRegistrationPayment] Erreur écriture comptable:', txErr);
        }
      }
    }

    // Activation automatique buvette_status si encore 'pending'
    const memberInfo = reg.sbc_members as unknown as { buvette_status?: string } | null;
    if (memberInfo?.buvette_status === 'pending') {
      await supabase
        .from('sbc_members')
        .update({ buvette_status: 'active', updated_at: now })
        .eq('id', reg.member_id);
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
