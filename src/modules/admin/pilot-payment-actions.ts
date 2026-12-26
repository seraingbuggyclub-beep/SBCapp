'use server';

import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { assertAdmin } from '@/lib/auth/assert-role';
import { getClubMembershipPricing } from '@/modules/payments/actions';
import { MembershipPaymentItem, MembershipPricing } from '@/types/models';

const validatePilotPaymentSchema = z.object({
  memberId: z.string().uuid('Identifiant pilote invalide.'),
  paymentId: z.string().uuid().nullable().optional(),
  year: z.number().int().min(2020).max(2100),
  formula: z.enum(['with_fba', 'without_fba', 'special']),
  specialRateId: z.string().nullable().optional(),
  amount: z.number().finite().min(0, 'Le montant ne peut pas être négatif.').max(10000),
  paymentMethod: z.enum(['virement', 'cash', 'autre']),
  receivedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date de réception invalide (AAAA-MM-JJ).'),
  includesChampionship: z.boolean().default(false),
});

export type ValidatePilotPaymentInput = z.infer<typeof validatePilotPaymentSchema>;

export interface PilotesKpis {
  year: number;
  totalCollected: number;
  paidCount: number;
  pendingCount: number;
}

export async function getPilotesKpis(
  year: number = new Date().getFullYear()
): Promise<{ data: PilotesKpis; error: string | null }> {
  const empty: PilotesKpis = { year, totalCollected: 0, paidCount: 0, pendingCount: 0 };
  try {
    const supabase = await createClient();
    const auth = await assertAdmin(supabase);
    if (!auth.authorized) {
      return { data: empty, error: auth.error || 'Accès refusé.' };
    }

    const { data, error } = await supabase
      .from('membership_payments')
      .select('amount, status')
      .eq('year', year);

    if (error) return { data: empty, error: error.message };

    const rows = data || [];
    const totalCollected = rows
      .filter((r) => r.status === 'paid')
      .reduce((sum, r) => sum + Number(r.amount || 0), 0);
    const paidCount = rows.filter((r) => r.status === 'paid').length;
    const pendingCount = rows.filter((r) => r.status === 'pending').length;

    return {
      data: { year, totalCollected, paidCount, pendingCount },
      error: null,
    };
  } catch (err: unknown) {
    return {
      data: empty,
      error: err instanceof Error ? err.message : 'Erreur chargement KPIs',
    };
  }
}

export async function getPilotPaymentContext(
  memberId: string,
  year: number = new Date().getFullYear()
): Promise<{
  payment: MembershipPaymentItem | null;
  pricing: MembershipPricing;
  error: string | null;
}> {
  const { data: pricing } = await getClubMembershipPricing(year);
  try {
    const parsedId = z.string().uuid().safeParse(memberId);
    if (!parsedId.success) {
      return { payment: null, pricing, error: 'Identifiant pilote invalide.' };
    }

    const supabase = await createClient();
    const auth = await assertAdmin(supabase);
    if (!auth.authorized) {
      return { payment: null, pricing, error: auth.error || 'Accès refusé.' };
    }

    const { data, error } = await supabase
      .from('membership_payments')
      .select('*')
      .eq('user_id', parsedId.data)
      .eq('year', year)
      .maybeSingle();

    if (error) return { payment: null, pricing, error: error.message };
    return {
      payment: (data as unknown as MembershipPaymentItem) || null,
      pricing,
      error: null,
    };
  } catch (err: unknown) {
    return {
      payment: null,
      pricing,
      error: err instanceof Error ? err.message : 'Erreur chargement cotisation',
    };
  }
}

export async function validatePilotPaymentReceived(
  input: ValidatePilotPaymentInput
): Promise<{ success: boolean; error: string | null }> {
  try {
    const parsed = validatePilotPaymentSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message || 'Données de paiement invalides.',
      };
    }

    const supabase = await createClient();
    const auth = await assertAdmin(supabase);
    if (!auth.authorized || !auth.user) {
      return { success: false, error: auth.error || 'Action réservée aux administrateurs.' };
    }

    const rpcClient = supabase as unknown as {
      rpc: (
        fn: string,
        args: Record<string, unknown>
      ) => Promise<{ data: unknown; error: { message: string } | null }>;
    };

    const { error: rpcErr } = await rpcClient.rpc(
      'validate_pilot_payment_with_date_atomic',
      {
        p_member_id: parsed.data.memberId,
        p_payment_id: parsed.data.paymentId || null,
        p_year: parsed.data.year,
        p_formula: parsed.data.formula,
        p_special_rate_id:
          parsed.data.formula === 'special' ? parsed.data.specialRateId || null : null,
        p_amount: parsed.data.amount,
        p_payment_method: parsed.data.paymentMethod,
        p_received_date: parsed.data.receivedDate,
        p_includes_championship: parsed.data.includesChampionship,
      }
    );

    if (rpcErr) {
      return { success: false, error: rpcErr.message };
    }

    revalidatePath('/');
    revalidatePath('/dashboard');
    revalidatePath('/admin');
    revalidatePath('/admin/comptabilite');
    revalidatePath('/check-in');

    return { success: true, error: null };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Erreur validation paiement',
    };
  }
}
