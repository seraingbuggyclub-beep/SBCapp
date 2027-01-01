'use server';

import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { assertAdmin } from '@/lib/auth/assert-role';
import { getClubMembershipPricing } from '@/modules/payments/actions';
import { MembershipPaymentItem, MembershipPricing } from '@/types/models';
import { isSimulatorTestAccount } from '@/modules/members/utils/test-accounts';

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
  registerId: z.string().uuid().nullable().optional(),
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
    if (!auth.authorized) return { data: empty, error: auth.error || 'Accès refusé.' };

    const { data, error } = await supabase
      .from('membership_payments')
      .select('amount, status, sbc_members:user_id (email, license_number, fba_license_number)')
      .eq('year', year);

    if (error) return { data: empty, error: error.message };
    const rows = ((data || []) as unknown as Array<{
      amount: number;
      status: string;
      sbc_members?:
        | { email?: string | null; license_number?: string | null; fba_license_number?: string | null }
        | Array<{ email?: string | null; license_number?: string | null; fba_license_number?: string | null }>
        | null;
    }>).filter((r) => {
      const m = Array.isArray(r.sbc_members) ? r.sbc_members[0] : r.sbc_members;
      return !isSimulatorTestAccount(m || undefined);
    });
    return {
      data: {
        year,
        totalCollected: rows.filter((r) => r.status === 'paid').reduce((s, r) => s + Number(r.amount || 0), 0),
        paidCount: rows.filter((r) => r.status === 'paid').length,
        pendingCount: rows.filter((r) => r.status === 'pending').length,
      },
      error: null,
    };
  } catch (err: unknown) {
    return { data: empty, error: err instanceof Error ? err.message : 'Erreur chargement KPIs' };
  }
}

export async function getPilotPaymentsByMemberMap(): Promise<{
  byMember: Record<string, MembershipPaymentItem>;
  fbaPendingCount: number;
  fbaPendingUserIds: string[];
}> {
  try {
    const supabase = await createClient();
    const auth = await assertAdmin(supabase);
    if (!auth.authorized) return { byMember: {}, fbaPendingCount: 0, fbaPendingUserIds: [] };

    const { data, error } = await supabase
      .from('membership_payments')
      .select('*, sbc_members:user_id (first_name, last_name, email, phone, license_number, fba_license_number)')
      .order('year', { ascending: false })
      .order('created_at', { ascending: false });

    if (error || !data) return { byMember: {}, fbaPendingCount: 0, fbaPendingUserIds: [] };
    const rows = data as unknown as MembershipPaymentItem[];
    const byMember: Record<string, MembershipPaymentItem> = {};
    const fbaPendingUserIds: string[] = [];
    let fbaPendingCount = 0;

    const currentYear = new Date().getFullYear();
    for (const r of rows) {
      if (isSimulatorTestAccount(r.sbc_members)) continue;
      if (!byMember[r.user_id]) {
        byMember[r.user_id] = r;
        if (r.year >= currentYear && r.fba_verification_status === 'unverified_pending_review') {
          fbaPendingCount += 1;
          fbaPendingUserIds.push(r.user_id);
        }
      }
    }
    return { byMember, fbaPendingCount, fbaPendingUserIds };
  } catch {
    return { byMember: {}, fbaPendingCount: 0, fbaPendingUserIds: [] };
  }
}

export async function getPilotPaymentContext(
  memberId: string,
  requestedYear?: number
): Promise<{
  payment: MembershipPaymentItem | null;
  pricing: MembershipPricing;
  resolvedYear: number;
  error: string | null;
}> {
  const defaultYear = new Date().getFullYear();
  try {
    const parsedId = z.string().uuid().safeParse(memberId);
    if (!parsedId.success) {
      const { data: pricing } = await getClubMembershipPricing(requestedYear ?? defaultYear);
      return { payment: null, pricing, resolvedYear: requestedYear ?? defaultYear, error: 'Identifiant pilote invalide.' };
    }

    const supabase = await createClient();
    const auth = await assertAdmin(supabase);
    if (!auth.authorized) {
      const { data: pricing } = await getClubMembershipPricing(requestedYear ?? defaultYear);
      return { payment: null, pricing, resolvedYear: requestedYear ?? defaultYear, error: auth.error || 'Accès refusé.' };
    }

    let resolvedYear = requestedYear ?? defaultYear;
    if (requestedYear === undefined) {
      const { data: pendingRow } = await supabase
        .from('membership_payments')
        .select('year')
        .eq('user_id', parsedId.data)
        .eq('status', 'pending')
        .order('year', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (pendingRow?.year) resolvedYear = pendingRow.year;
    }

    const [{ data: pricing }, { data: payment, error }] = await Promise.all([
      getClubMembershipPricing(resolvedYear),
      supabase
        .from('membership_payments')
        .select('*')
        .eq('user_id', parsedId.data)
        .eq('year', resolvedYear)
        .maybeSingle(),
    ]);

    if (error) return { payment: null, pricing, resolvedYear, error: error.message };
    return {
      payment: (payment as unknown as MembershipPaymentItem) || null,
      pricing,
      resolvedYear,
      error: null,
    };
  } catch (err: unknown) {
    const { data: pricing } = await getClubMembershipPricing(requestedYear ?? defaultYear);
    return {
      payment: null,
      pricing,
      resolvedYear: requestedYear ?? defaultYear,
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
      return { success: false, error: parsed.error.issues[0]?.message || 'Données de paiement invalides.' };
    }

    const supabase = await createClient();
    const auth = await assertAdmin(supabase);
    if (!auth.authorized || !auth.user) {
      return { success: false, error: auth.error || 'Action réservée aux administrateurs.' };
    }

    const rpcClient = supabase as unknown as {
      rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>;
    };

    const { error: rpcErr } = await rpcClient.rpc('validate_pilot_payment_with_date_atomic', {
      p_member_id: parsed.data.memberId,
      p_payment_id: parsed.data.paymentId || null,
      p_year: parsed.data.year,
      p_formula: parsed.data.formula,
      p_special_rate_id: parsed.data.formula === 'special' ? parsed.data.specialRateId || null : null,
      p_amount: parsed.data.amount,
      p_payment_method: parsed.data.paymentMethod,
      p_received_date: parsed.data.receivedDate,
      p_includes_championship: parsed.data.includesChampionship,
      p_register_id: parsed.data.paymentMethod === 'cash' ? parsed.data.registerId || null : null,
    });

    if (rpcErr) return { success: false, error: rpcErr.message };

    revalidatePath('/');
    revalidatePath('/dashboard');
    revalidatePath('/admin');
    revalidatePath('/admin/comptabilite');
    revalidatePath('/check-in');
    return { success: true, error: null };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'Erreur validation paiement' };
  }
}
