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
  PricingPeriodItem,
} from '@/types/models';
import {
  submitMembershipChoiceSchema,
  updatePricingSchema,
  membershipCalculationResultSchema,
} from './schemas/membership.schema';
import { calculateMembershipAmount, resolveActiveSeason } from './utils/pricing';
import { verifyFbaLicenseCandidate } from '@/modules/members/fba-verify';

const DEFAULT_PRICING: Omit<MembershipPricing, 'id'> = {
  year: new Date().getFullYear(),
  price_with_fba: 85.0,
  price_without_fba: 55.0,
  fba_insurance_fee: 10.0,
  belgian_championship_fee: 20.0,
  special_rates: [
    { id: 'youth', label: 'Tarif Jeune (-16 ans)', amount: 45.0, description: 'Pour les pilotes de moins de 16 ans révolus' },
    { id: 'family', label: 'Tarif Famille (2e pilote)', amount: 60.0, description: 'Deuxième membre du même foyer fiscal' },
    { id: 'volunteer', label: 'Bénévole / Commissaire actif', amount: 35.0, description: 'Membre bénévole actif aux travaux et organisation' },
  ],
  pricing_periods: [],
  discount_enabled: false,
  discount_amount: 15.0,
  discount_label: 'Remise Spéciale Mi-Saison',
  discount_start_date: null,
  discount_end_date: null,
  discount_apply_to_fba_club: true,
  discount_apply_to_without_fba: false,
  preregistration_enabled: false,
  preregistration_start_date: null,
  annual_registrations_open: true,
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

    const pricingPeriods = (Array.isArray(data.pricing_periods)
      ? data.pricing_periods
      : []) as unknown as PricingPeriodItem[];

    return {
      data: {
        id: data.id,
        year: data.year,
        price_with_fba: Number(data.price_with_fba),
        price_without_fba: Number(data.price_without_fba),
        fba_insurance_fee:
          data.fba_insurance_fee !== undefined && data.fba_insurance_fee !== null
            ? Number(data.fba_insurance_fee)
            : Math.max(0, Number(data.price_with_fba) - Number(data.price_without_fba)),
        belgian_championship_fee: Number(data.belgian_championship_fee),
        special_rates: specialRates,
        pricing_periods: pricingPeriods,
        discount_enabled: Boolean(data.discount_enabled),
        discount_amount: Number(data.discount_amount || 0),
        discount_label: data.discount_label || 'Remise',
        discount_start_date: data.discount_start_date,
        discount_end_date: data.discount_end_date,
        discount_apply_to_fba_club: data.discount_apply_to_fba_club ?? true,
        discount_apply_to_without_fba: data.discount_apply_to_without_fba ?? false,
        preregistration_enabled: Boolean(data.preregistration_enabled),
        preregistration_start_date: data.preregistration_start_date ?? null,
        annual_registrations_open: data.annual_registrations_open ?? true,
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
 * bascule strictement sur N+1 dès que le toggle preregistration_enabled est actif
 * ET que preregistration_start_date <= today.
 */
export async function getActivePublicMembershipPricing(): Promise<{
  data: MembershipPricing;
  isPreregistration: boolean;
  closedYear: number | null;
  error: string | null;
}> {
  const currentYear = new Date().getFullYear();
  const [curRes, nextRes] = await Promise.all([
    getClubMembershipPricing(currentYear),
    getClubMembershipPricing(currentYear + 1),
  ]);

  const resolution = resolveActiveSeason(curRes.data, nextRes.data);
  return {
    data: resolution.activePricing,
    isPreregistration: resolution.isSeasonSwitched,
    closedYear: resolution.closedYear,
    error: resolution.isSeasonSwitched ? nextRes.error : curRes.error,
  };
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
      fba_insurance_fee: pricing.fba_insurance_fee ?? DEFAULT_PRICING.fba_insurance_fee ?? 10,
      belgian_championship_fee: pricing.belgian_championship_fee ?? DEFAULT_PRICING.belgian_championship_fee,
      special_rates: (pricing.special_rates || DEFAULT_PRICING.special_rates) as unknown as import('@/types/database.types').Json,
      pricing_periods: (pricing.pricing_periods || []) as unknown as import('@/types/database.types').Json,
      discount_enabled: pricing.discount_enabled ?? false,
      discount_amount: pricing.discount_amount ?? 0,
      discount_label: pricing.discount_label ?? 'Remise',
      discount_start_date: pricing.discount_start_date ?? null,
      discount_end_date: pricing.discount_end_date ?? null,
      discount_apply_to_fba_club: pricing.discount_apply_to_fba_club ?? true,
      discount_apply_to_without_fba: pricing.discount_apply_to_without_fba ?? false,
      preregistration_enabled: pricing.preregistration_enabled ?? false,
      preregistration_start_date: pricing.preregistration_start_date ?? null,
      annual_registrations_open: pricing.annual_registrations_open ?? true,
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
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return { data: null, error: 'Non authentifié.' };
    }
    if (user.id !== userId) {
      const auth = await assertAdmin(supabase, user);
      if (!auth.authorized) {
        return { data: null, error: 'Action non autorisée pour ce compte.' };
      }
    }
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
): Promise<{
  success: boolean;
  error: string | null;
  data?: MembershipPaymentItem;
  fbaClubName?: string | null;
  fbaOutcome?: 'verified' | 'unavailable';
}> {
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
    } else {
      // Garde-fou : refuser les nouvelles inscriptions / choix sur une saison clôturée
      // ou lorsque les inscriptions Membre Annuel sont fermées
      const { data: activePricing } = await getActivePublicMembershipPricing();
      const { data: existingRow } = await supabase
        .from('membership_payments')
        .select('id')
        .eq('user_id', parsed.user_id)
        .eq('year', parsed.year)
        .maybeSingle();

      if (!existingRow && parsed.year < activePricing.year) {
        return {
          success: false,
          error: `La saison ${parsed.year} est clôturée pour les nouvelles inscriptions. Veuillez vous inscrire sur la saison ${activePricing.year}.`,
        };
      }

      if (!existingRow && activePricing.annual_registrations_open === false) {
        return {
          success: false,
          error: 'Les inscriptions Membre Annuel sont actuellement fermées.',
        };
      }
    }

    // 1. Récupération des tarifs de l'année
    const { data: pricing } = await getClubMembershipPricing(parsed.year);

    if (parsed.formula === 'special') {
      const rateId = parsed.special_rate_id?.trim();
      const validRate = rateId
        ? (pricing.special_rates || []).some((r) => r.id === rateId)
        : false;
      if (!rateId || !validRate) {
        return {
          success: false,
          error: 'Veuillez sélectionner un tarif spécial valide avant de valider votre choix.',
        };
      }
    }

    // 2. Vérification FBA live & Décharge légale si formule sans assurance club
    let fbaVerificationStatus: 'not_applicable' | 'verified' | 'unverified_pending_review' = 'not_applicable';
    let fbaWaiverAccepted = false;
    let fbaWaiverAcceptedAt: string | null = null;
    let verifiedFbaData: {
      licenseNumber?: string | null;
      clubName?: string | null;
      memberType?: string | null;
    } | null = null;
    let fbaOutcome: 'verified' | 'unavailable' | undefined;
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

      if (verifyRes.outcome === 'rejected') {
        return {
          success: false,
          error:
            verifyRes.errorMessage ||
            'Licence FBA non valide. Corrigez votre saisie ou choisissez la formule avec assurance FBA.',
        };
      }

      fbaVerificationStatus = verifyRes.status;
      fbaOutcome = verifyRes.outcome;
      if (verifyRes.outcome === 'verified') {
        verifiedFbaData = {
          licenseNumber: verifyRes.licenseNumber,
          clubName: verifyRes.clubName,
          memberType: verifyRes.memberType,
        };
      }
    }

    // 2bis. Vérification du compte principal pour le Tarif Famille
    let resolvedPrimaryMemberId: string | null = null;
    if (parsed.formula === 'special' && parsed.special_rate_id === 'family') {
      if (!parsed.primary_member_id || parsed.primary_member_id === parsed.user_id) {
        return {
          success: false,
          error: 'Veuillez sélectionner un compte principal valide pour le Tarif Famille.',
        };
      }
      const { createAdminClient } = await import('@/lib/supabase/admin');
      const adminClient = createAdminClient();
      const { data: primaryRow } = await adminClient
        .from('sbc_members')
        .select('id')
        .eq('id', parsed.primary_member_id)
        .maybeSingle();

      if (!primaryRow) {
        return {
          success: false,
          error: 'Le compte principal sélectionné est introuvable.',
        };
      }
      resolvedPrimaryMemberId = primaryRow.id;
    }

    // 3. Calcul du montant de cotisation (source de vérité unique avec garde-fou >= 0)
    const includesFba = parsed.formula !== 'without_fba';
    const calculation = calculateMembershipAmount(pricing, {
      formula: parsed.formula,
      specialRateId: parsed.special_rate_id,
      includesChampionship: parsed.includes_belgian_championship,
    });

    const calcCheck = membershipCalculationResultSchema.safeParse({
      base: calculation.base,
      championship: calculation.championship,
      discount: calculation.discount,
      total: calculation.total,
    });
    if (!calcCheck.success) {
      return { success: false, error: 'Le montant calculé est invalide (ne peut pas être négatif).' };
    }

    const payload = {
      user_id: parsed.user_id,
      year: parsed.year,
      formula: parsed.formula,
      special_rate_id: parsed.special_rate_id || null,
      primary_member_id: resolvedPrimaryMemberId,
      includes_fba: includesFba,
      license_number: verifiedFbaData?.licenseNumber || parsed.license_number?.trim() || null,
      includes_belgian_championship: parsed.includes_belgian_championship,
      applied_discount: calculation.discount,
      amount: calculation.total,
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

    // Si un numéro de licence a été vérifié ou fourni, mettre à jour le profil membre
    if (verifiedFbaData?.licenseNumber) {
      const { createAdminClient } = await import('@/lib/supabase/admin');
      const adminClient = createAdminClient();
      await adminClient
        .from('sbc_members')
        .update({
          license_number: verifiedFbaData.licenseNumber,
          fba_license_number: verifiedFbaData.licenseNumber,
          fba_club_name: verifiedFbaData.clubName || null,
          fba_member_type: verifiedFbaData.memberType || null,
          fba_verification_status: 'verified',
          fba_missing_since: null,
          fba_last_error_detail: null,
          fba_synced_at: nowIso,
          updated_at: nowIso,
        })
        .eq('id', parsed.user_id);
    } else if (parsed.license_number?.trim()) {
      await supabase
        .from('sbc_members')
        .update({ license_number: parsed.license_number.trim() })
        .eq('id', parsed.user_id);
    }

    if (resolvedPrimaryMemberId) {
      await supabase
        .from('sbc_members')
        .update({ primary_member_id: resolvedPrimaryMemberId })
        .eq('id', parsed.user_id);
    }

    revalidatePath('/dashboard');
    revalidatePath('/admin');

    return {
      success: true,
      error: null,
      data: data as unknown as MembershipPaymentItem,
      fbaClubName: verifiedFbaData?.clubName || null,
      fbaOutcome,
    };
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
 * Valide un paiement de cotisation via la RPC atomique validate_membership_payment_atomic
 * (préserve la saison N en cas de préinscription N+1 et garantit l'idempotence comptable).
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

    const { error: rpcErr } = await supabase.rpc('validate_membership_payment_atomic', {
      p_payment_id: paymentId,
      p_payment_method: payment_method,
    });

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
    const message = err instanceof Error ? err.message : 'Erreur inattendue';
    return { success: false, error: message };
  }
}

/**
 * Annule ou remet en attente un paiement de cotisation via la RPC atomique revert_membership_payment_atomic.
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

    const { error: rpcErr } = await supabase.rpc('revert_membership_payment_atomic', {
      p_payment_id: paymentId,
    });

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
    const message = err instanceof Error ? err.message : 'Erreur inattendue';
    return { success: false, error: message };
  }
}

/**
 * Liste tous les paiements en attente (toutes saisons confondues : N et préinscriptions N+1).
 */
export async function getPendingMembershipPaymentsAdmin(): Promise<{
  data: MembershipPaymentItem[];
  error: string | null;
}> {
  try {
    const supabase = await createClient();
    const auth = await assertAdmin(supabase);
    if (!auth.authorized) {
      return { data: [], error: auth.error || 'Accès refusé.' };
    }

    const { data, error } = await supabase
      .from('membership_payments')
      .select(`
        *,
        sbc_members:user_id (
          first_name,
          last_name,
          email,
          phone,
          license_number,
          fba_license_number
        )
      `)
      .eq('status', 'pending')
      .order('created_at', { ascending: false });

    if (error) throw error;
    return { data: (data || []) as unknown as MembershipPaymentItem[], error: null };
  } catch (err: unknown) {
    return { data: [], error: err instanceof Error ? err.message : 'Erreur inattendue' };
  }
}

/**
 * Supprime un paiement de cotisation encore en attente (abandonné ou saisi par erreur).
 */
export async function deletePendingMembershipPayment(
  paymentId: string
): Promise<{ success: boolean; error: string | null }> {
  try {
    const supabase = await createClient();
    const auth = await assertAdmin(supabase);
    if (!auth.authorized || !auth.user) {
      return { success: false, error: auth.error || 'Action réservée aux administrateurs.' };
    }

    const { error: deleteErr } = await supabase
      .from('membership_payments')
      .delete()
      .eq('id', paymentId)
      .eq('status', 'pending');

    if (deleteErr) {
      return { success: false, error: deleteErr.message };
    }

    revalidatePath('/admin');
    revalidatePath('/admin/comptabilite');
    revalidatePath('/dashboard');
    return { success: true, error: null };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'Erreur inattendue' };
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

