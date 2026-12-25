'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { assertAdmin } from '@/lib/auth/assert-role';
import { getClubMembershipPricing } from './actions';
import { rejectFbaSupplementSchema } from './schemas/membership.schema';

/**
 * Action comité : rejette la licence FBA fournie et réclame le différentiel d'assurance (ex: 10€).
 */
export async function rejectFbaLicenseAndClaimSupplement(
  paymentId: string
): Promise<{ success: boolean; supplementAmount?: number; error: string | null }> {
  try {
    const parsed = rejectFbaSupplementSchema.safeParse({ paymentId });
    if (!parsed.success) {
      return { success: false, error: parsed.error.issues[0]?.message || 'Identifiant invalide.' };
    }

    const supabase = await createClient();
    const auth = await assertAdmin(supabase);
    if (!auth.authorized) {
      return { success: false, error: auth.error || 'Action réservée aux administrateurs.' };
    }

    const { data: payment, error: fetchErr } = await supabase
      .from('membership_payments')
      .select('id, user_id, year')
      .eq('id', parsed.data.paymentId)
      .single();

    if (fetchErr || !payment) {
      return { success: false, error: 'Dossier de cotisation introuvable.' };
    }

    const { data: pricing } = await getClubMembershipPricing(payment.year);
    const supplement = Math.max(
      0,
      Number(
        (
          pricing.fba_insurance_fee !== undefined && pricing.fba_insurance_fee !== null
            ? pricing.fba_insurance_fee
            : pricing.price_with_fba - pricing.price_without_fba
        ).toFixed(2)
      )
    );

    const now = new Date().toISOString();

    const { error: updateErr } = await supabase
      .from('membership_payments')
      .update({
        fba_verification_status: 'rejected_supplement_due',
        supplement_amount: supplement,
        status: 'pending',
        updated_at: now,
      })
      .eq('id', payment.id);

    if (updateErr) throw updateErr;

    // Préserver le statut payé de la saison en cours (N) si le rejet concerne une préinscription N+1
    if (payment.year <= new Date().getFullYear()) {
      await supabase
        .from('sbc_members')
        .update({ payment_status: 'pending', updated_at: now })
        .eq('id', payment.user_id);
    }

    revalidatePath('/admin');
    revalidatePath('/dashboard');

    return { success: true, supplementAmount: supplement, error: null };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erreur inattendue';
    return { success: false, error: message };
  }
}
