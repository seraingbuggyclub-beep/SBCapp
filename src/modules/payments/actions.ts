'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { isSuperAdmin } from '@/modules/admin/permissions';
import { assertAdmin } from '@/lib/auth/assert-role';
import {
  MembershipPricing,
  MembershipPaymentItem,
  MembershipChoiceInput,
  SpecialRateItem,
} from '@/types/models';
import { submitMembershipChoiceSchema, updatePricingSchema } from './schemas/membership.schema';
import { verifyFbaLicenseCandidate } from '@/modules/members/fba-verify';

const DEFAULT_PRICING: Omit<MembershipPricing, 'id'> = {
  year: new Date().getFullYear(),
  price_with_fba: 85.0,
  price_without_fba: 55.0,
  belgian_championship_fee: 20.0,
  special_rates: [
    { id: 'youth', label: 'Tarif Jeune (-16 ans)', amount: 45.0, description: 'Pour les pilotes de moins de 16 ans révolus' },
    { id: 'family', label: 'Tarif Famille (2e pilote)', amount: 60.0, description: 'Deuxième membre du même foyer fiscal' },
    { id: 'volunteer', label: 'Bénévole / Commissaire actif', amount: 35.0, description: 'Membre bénévole actif aux travaux et organisation' },
  ],
  discount_enabled: false,
  discount_amount: 15.0,
  discount_label: 'Remise Spéciale Mi-Saison',
  discount_start_date: null,
  discount_end_date: null,
  preregistration_start_date: null,
};

/**
 * Récupère la grille tarifaire des cotisations pour une année donnée
 */
export async function getClubMembershipPricing(
  year: number = new Date().getFullYear()
): Promise<{ data: MembershipPricing; error: string | null }> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('sbc_membership_pricing')
      .select('*')
      .eq('year', year)
      .maybeSingle();

    if (error || !data) {
      return {
        data: {
          id: 'default-pricing',
          ...DEFAULT_PRICING,
          year,
        },
        error: null,
      };
    }

    const specialRates = (Array.isArray(data.special_rates)
      ? data.special_rates
      : DEFAULT_PRICING.special_rates) as unknown as SpecialRateItem[];

    return {
      data: {
        id: data.id,
        year: data.year,
        price_with_fba: Number(data.price_with_fba),
        price_without_fba: Number(data.price_without_fba),
        belgian_championship_fee: Number(data.belgian_championship_fee),
        special_rates: specialRates,
        discount_enabled: Boolean(data.discount_enabled),
        discount_amount: Number(data.discount_amount || 0),
        discount_label: data.discount_label || 'Remise',
        discount_start_date: data.discount_start_date,
        discount_end_date: data.discount_end_date,
        preregistration_start_date: data.preregistration_start_date ?? null,
        updated_at: data.updated_at,
      },
      error: null,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erreur inattendue';
    return {
      data: { id: 'default-pricing', ...DEFAULT_PRICING, year },
      error: message,
    };
  }
}

/**
 * Retourne la grille tarifaire active côté public / nouvel inscrit :
 * bascule automatiquement sur N+1 dès que preregistration_start_date <= today.
 */
export async function getActivePublicMembershipPricing(): Promise<{
  data: MembershipPricing;
  isPreregistration: boolean;
  error: string | null;
}> {
  const currentYear = new Date().getFullYear();
  const [curRes, nextRes] = await Promise.all([
    getClubMembershipPricing(currentYear),
    getClubMembershipPricing(currentYear + 1),
  ]);

  const today = new Date().toISOString().split('T')[0];
  const preregDate = nextRes.data?.preregistration_start_date;

  if (preregDate && today >= preregDate) {
    return { data: nextRes.data, isPreregistration: true, error: null };
  }

  return { data: curRes.data, isPreregistration: false, error: curRes.error };
}

/**
 * Met à jour la tarification du club (Admin uniquement)
 */
export async function updateClubMembershipPricing(
  pricing: Partial<MembershipPricing> & { year: number }
): Promise<{ success: boolean; error: string | null }> {
  try {
    const parsedPricing = updatePricingSchema.safeParse(pricing);
    if (!parsedPricing.success) {
      return {
        success: false,
        error: parsedPricing.error.issues[0]?.message || 'Configuration tarifaire invalide.',
      };
    }

    const supabase = await createClient();
    const auth = await assertAdmin(supabase);
    if (!auth.authorized || !auth.user) {
      return { success: false, error: auth.error || 'Action réservée aux administrateurs.' };
    }

    const now = new Date().toISOString();
    const payload = {
      year: pricing.year,
      price_with_fba: pricing.price_with_fba ?? DEFAULT_PRICING.price_with_fba,
      price_without_fba: pricing.price_without_fba ?? DEFAULT_PRICING.price_without_fba,
      belgian_championship_fee: pricing.belgian_championship_fee ?? DEFAULT_PRICING.belgian_championship_fee,
      special_rates: (pricing.special_rates || DEFAULT_PRICING.special_rates) as unknown as import('@/types/database.types').Json,
      discount_enabled: pricing.discount_enabled ?? false,
      discount_amount: pricing.discount_amount ?? 0,
      discount_label: pricing.discount_label ?? 'Remise',
      discount_start_date: pricing.discount_start_date ?? null,
      discount_end_date: pricing.discount_end_date ?? null,
      preregistration_start_date: pricing.preregistration_start_date ?? null,
      updated_at: now,
    };

    const { error } = await supabase
      .from('sbc_membership_pricing')
      .upsert(payload, { onConflict: 'year' });

    if (error) throw error;

    revalidatePath('/admin');
    revalidatePath('/dashboard');
    return { success: true, error: null };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erreur inattendue';
    return { success: false, error: message };
  }
}

/**
 * Récupère le choix de cotisation d'un membre pour une année donnée
 */
export async function getMemberMembershipPayment(
  userId: string,
  year: number = new Date().getFullYear()
): Promise<{ data: MembershipPaymentItem | null; error: string | null }> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('membership_payments')
      .select('*')
      .eq('user_id', userId)
      .eq('year', year)
      .maybeSingle();

    if (error) {
      return { data: null, error: error.message };
    }

    return { data: (data as unknown as MembershipPaymentItem) || null, error: null };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erreur inattendue';
    return { data: null, error: message };
  }
}

/**
 * Soumet ou met à jour le choix de cotisation d'un membre avec calcul précis du tarif
 */
export async function submitMembershipPaymentChoice(
  input: MembershipChoiceInput
): Promise<{ success: boolean; error: string | null; data?: MembershipPaymentItem }> {
  try {
    const parsedResult = submitMembershipChoiceSchema.safeParse(input);
    if (!parsedResult.success) {
      return {
        success: false,
        error: parsedResult.error.issues[0]?.message || 'Données de cotisation invalides.',
      };
    }
    const parsed = parsedResult.data;

    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { success: false, error: 'Non authentifié' };

    if (parsed.user_id !== user.id) {
      const auth = await assertAdmin(supabase);
      if (!auth.authorized) {
        return { success: false, error: 'Action non autorisée pour ce compte.' };
      }
    }

    // 1. Récupération des tarifs de l'année
    const { data: pricing } = await getClubMembershipPricing(parsed.year);

    // 2. Vérification FBA & Décharge légale si formule sans assurance club
    let fbaVerificationStatus: 'not_applicable' | 'verified' | 'unverified_pending_review' = 'not_applicable';
    let fbaWaiverAccepted = false;
    let fbaWaiverAcceptedAt: string | null = null;
    const nowIso = new Date().toISOString();

    if (parsed.formula === 'without_fba') {
      fbaWaiverAccepted = true;
      fbaWaiverAcceptedAt = nowIso;

      const { data: memberRow } = await supabase
        .from('sbc_members')
        .select('first_name, last_name')
        .eq('id', parsed.user_id)
        .maybeSingle();

      const verifyRes = await verifyFbaLicenseCandidate({
        licenseNumber: parsed.license_number,
        firstName: memberRow?.first_name,
        lastName: memberRow?.last_name,
      });
      fbaVerificationStatus = verifyRes.status;
    }

    // 3. Calcul du montant de base
    let baseAmount = pricing.price_with_fba;
    let includesFba = true;

    if (parsed.formula === 'without_fba') {
      baseAmount = pricing.price_without_fba;
      includesFba = false;
    } else if (parsed.formula === 'special' && parsed.special_rate_id) {
      const specialRate = pricing.special_rates.find((r) => r.id === parsed.special_rate_id);
      if (specialRate) {
        baseAmount = specialRate.amount;
      }
    }

    // 4. Supplément Championnat de Belgique
    if (parsed.includes_belgian_championship) {
      baseAmount += pricing.belgian_championship_fee;
    }

    // 5. Réduction saisonnière éventuelle
    let appliedDiscount = 0;
    if (pricing.discount_enabled && pricing.discount_amount > 0) {
      const today = new Date().toISOString().split('T')[0];
      const isInRange =
        (!pricing.discount_start_date || today >= pricing.discount_start_date) &&
        (!pricing.discount_end_date || today <= pricing.discount_end_date);

      if (isInRange) {
        appliedDiscount = pricing.discount_amount;
        baseAmount = Math.max(0, baseAmount - appliedDiscount);
      }
    }

    const payload = {
      user_id: parsed.user_id,
      year: parsed.year,
      formula: parsed.formula,
      special_rate_id: parsed.special_rate_id || null,
      includes_fba: includesFba,
      license_number: parsed.license_number?.trim() || null,
      includes_belgian_championship: parsed.includes_belgian_championship,
      applied_discount: appliedDiscount,
      amount: Number(baseAmount.toFixed(2)),
      status: 'pending',
      fba_verification_status: fbaVerificationStatus,
      fba_waiver_accepted: fbaWaiverAccepted,
      fba_waiver_accepted_at: fbaWaiverAcceptedAt,
      supplement_amount: 0,
      updated_at: nowIso,
    };

    // Upsert dans membership_payments
    const { data, error } = await supabase
      .from('membership_payments')
      .upsert(payload, { onConflict: 'user_id,year' })
      .select()
      .single();

    if (error) throw error;

    // Journalisation RGPD de la décharge légale FBA
    if (fbaWaiverAccepted) {
      await supabase.from('gdpr_consent_logs').insert({
        member_id: parsed.user_id,
        consent_type: 'fba_waiver',
        granted: true,
        source: 'membership_payment',
      });
    }

    // Si un numéro de licence a été fourni, mettre également à jour le profil membre
    if (parsed.license_number?.trim()) {
      await supabase
        .from('sbc_members')
        .update({ license_number: parsed.license_number.trim() })
        .eq('id', parsed.user_id);
    }

    revalidatePath('/dashboard');
    revalidatePath('/admin');

    return { success: true, error: null, data: data as unknown as MembershipPaymentItem };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erreur inattendue';
    return { success: false, error: message };
  }
}

/**
 * Récupère le grand livre de trésorerie (Admin uniquement)
 */
export async function getTreasuryPaymentsList(
  year: number = new Date().getFullYear(),
  statusFilter: string = 'all'
): Promise<{
  data: MembershipPaymentItem[];
  pricing: MembershipPricing;
  error: string | null;
}> {
  try {
    const supabase = await createClient();
    const auth = await assertAdmin(supabase);
    if (!auth.authorized) {
      const { data: pricing } = await getClubMembershipPricing(year);
      return { data: [], pricing, error: auth.error || 'Accès refusé.' };
    }

    let query = supabase
      .from('membership_payments')
      .select(`
        *,
        sbc_members:user_id (
          first_name,
          last_name,
          email,
          phone,
          license_number
        )
      `)
      .eq('year', year)
      .order('created_at', { ascending: false });

    if (statusFilter !== 'all') {
      query = query.eq('status', statusFilter);
    }

    const { data: payments, error: paymentsErr } = await query;
    const { data: pricing } = await getClubMembershipPricing(year);

    if (paymentsErr) throw paymentsErr;

    return {
      data: (payments || []) as unknown as MembershipPaymentItem[],
      pricing,
      error: null,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erreur inattendue';
    const { data: pricing } = await getClubMembershipPricing(year);
    return { data: [], pricing, error: message };
  }
}

/**
 * Valide un paiement de cotisation (Passe le membre à 'paid' et le QR code en Blanc)
 */
export async function validateMembershipPayment(
  paymentId: string,
  payment_method: 'virement' | 'cash' | 'autre' = 'virement'
): Promise<{ success: boolean; error: string | null }> {
  try {
    const supabase = await createClient();
    const auth = await assertAdmin(supabase);
    if (!auth.authorized || !auth.user) {
      return { success: false, error: auth.error || 'Action réservée aux administrateurs.' };
    }

    const now = new Date().toISOString();

    // 1. Lire l'état actuel du paiement pour détecter une régularisation de complément FBA
    const { data: existing, error: fetchErr } = await supabase
      .from('membership_payments')
      .select('user_id, amount, year, license_number, status, fba_verification_status, supplement_amount, validated_at')
      .eq('id', paymentId)
      .single();

    if (fetchErr || !existing) throw fetchErr || new Error('Paiement introuvable.');

    const isSupplementDue =
      existing.fba_verification_status === 'rejected_supplement_due' &&
      Number(existing.supplement_amount || 0) > 0;

    if (existing.status === 'paid' && !isSupplementDue) {
      return { success: false, error: 'Cette cotisation est déjà validée.' };
    }

    const supplementAmt = Number(existing.supplement_amount || 0);
    const baseAlreadyPaid = Boolean(existing.validated_at);
    const updatedTotalAmount = isSupplementDue
      ? Number((Number(existing.amount || 0) + supplementAmt).toFixed(2))
      : Number(existing.amount || 0);

    const { data: payment, error: updateErr } = await supabase
      .from('membership_payments')
      .update({
        status: 'paid',
        payment_method,
        validated_by: auth.user.id,
        validated_at: now,
        updated_at: now,
        ...(isSupplementDue
          ? {
              amount: updatedTotalAmount,
              includes_fba: true,
              fba_verification_status: 'not_applicable',
              supplement_amount: 0,
            }
          : {}),
      })
      .eq('id', paymentId)
      .eq('status', 'pending')
      .select('user_id, amount, year, license_number')
      .maybeSingle();

    if (updateErr) throw updateErr;
    if (!payment) {
      return { success: false, error: 'Cette cotisation est déjà validée.' };
    }

    // 2. Mettre à jour le statut du membre (et finaliser le passage au rôle 'member' si visitor/daily_member)
    const { data: currentMember } = await supabase
      .from('sbc_members')
      .select('role')
      .eq('id', payment.user_id)
      .maybeSingle();

    const memberUpdate: {
      payment_status: string;
      buvette_status: string;
      membership_choice: string;
      role?: string;
      license_number?: string;
    } = {
      payment_status: 'paid',
      buvette_status: 'active',
      membership_choice: 'annual',
    };
    if (!currentMember?.role || currentMember.role === 'visitor' || currentMember.role === 'daily_member') {
      memberUpdate.role = 'member';
    }
    if (payment.license_number) {
      memberUpdate.license_number = payment.license_number;
    }

    const { data: memberData } = await supabase
      .from('sbc_members')
      .update(memberUpdate)
      .eq('id', payment.user_id)
      .select('first_name, last_name')
      .single();

    // 3. Synchronisation Comptable Automatique dans accounting_transactions
    // Si la cotisation de base (80€) était déjà validée, n'enregistrer que le complément (10€).
    const accountingMethod = payment_method === 'cash' ? 'ESPECES' : 'BANQUE';
    const memberName = memberData ? `${memberData.last_name.toUpperCase()} ${memberData.first_name}` : 'Membre';
    const accountingAmount =
      isSupplementDue && baseAlreadyPaid ? supplementAmt : Number(payment.amount || 0);
    const accountingDescription =
      isSupplementDue && baseAlreadyPaid
        ? `Complément Assurance FBA ${payment.year} - ${memberName}`
        : `Cotisation ${payment.year} - ${memberName}`;

    // Garde anti-doublon comptable (vérifie source_type + source_id + description)
    const { data: existingTx } = await supabase
      .from('accounting_transactions')
      .select('id')
      .eq('source_type', 'MEMBERSHIP')
      .eq('source_id', paymentId)
      .eq('description', accountingDescription)
      .maybeSingle();

    if (!existingTx && accountingAmount > 0) {
      const { error: txErr } = await supabase.from('accounting_transactions').insert({
        date: now.split('T')[0],
        type: 'RECETTE',
        category: 'COTISATION',
        payment_method: accountingMethod,
        amount: accountingAmount,
        description: accountingDescription,
        source_type: 'MEMBERSHIP',
        source_id: paymentId,
        author_id: auth.user.id,
      });
      if (txErr) {
        console.error('[validateMembershipPayment] Erreur écriture comptable:', txErr);
      }
    }

    revalidatePath('/');
    revalidatePath('/dashboard');
    revalidatePath('/admin');
    revalidatePath('/admin/comptabilite');
    revalidatePath('/check-in');

    return { success: true, error: null };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erreur inattendue';
    return { success: false, error: message };
  }
}

/**
 * Annule ou remet en attente un paiement de cotisation
 */
export async function revertMembershipPayment(
  paymentId: string
): Promise<{ success: boolean; error: string | null }> {
  try {
    const supabase = await createClient();
    const auth = await assertAdmin(supabase);
    if (!auth.authorized || !auth.user) {
      return { success: false, error: auth.error || 'Action réservée aux administrateurs.' };
    }

    const now = new Date().toISOString();

    // 1. Remettre le paiement en pending
    const { data: payment, error: updateErr } = await supabase
      .from('membership_payments')
      .update({
        status: 'pending',
        validated_by: null,
        validated_at: null,
        updated_at: now,
      })
      .eq('id', paymentId)
      .select('user_id, year')
      .single();

    if (updateErr || !payment) throw updateErr;

    // 2. Remettre le statut membre en pending uniquement s'il s'agit de l'année en cours (ou antérieure)
    if (payment.year <= new Date().getFullYear()) {
      const { error: memberErr } = await supabase
        .from('sbc_members')
        .update({ payment_status: 'pending' })
        .eq('id', payment.user_id);

      if (memberErr) throw memberErr;
    }

    // 3. Supprimer l'écriture comptable liée
    await supabase
      .from('accounting_transactions')
      .delete()
      .eq('source_type', 'MEMBERSHIP')
      .eq('source_id', paymentId);

    revalidatePath('/');
    revalidatePath('/dashboard');
    revalidatePath('/admin');
    revalidatePath('/admin/comptabilite');
    revalidatePath('/check-in');

    return { success: true, error: null };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erreur inattendue';
    return { success: false, error: message };
  }
}

/**
 * Helpers pour le code cadenas
 */
export async function getMemberClubLockCode(): Promise<{ lockCode: string | null; error: string | null }> {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { lockCode: null, error: 'Non authentifié' };

    const { data: lockCode, error: rpcError } = await supabase.rpc('get_club_lock_code');
    if (rpcError) {
      return { lockCode: null, error: rpcError.message };
    }

    if (!lockCode) {
      return { lockCode: null, error: 'Cotisation non acquittée' };
    }

    return { lockCode: lockCode as string, error: null };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erreur récupération code cadenas';
    return { lockCode: null, error: message };
  }
}

