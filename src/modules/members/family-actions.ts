'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { checkBlacklistStatus } from '@/modules/admin/blacklist-actions';
import { getActivePublicMembershipPricing } from '@/modules/payments/actions';
import { isMinorAge } from './utils/age';
import {
  searchPrimaryMemberSchema,
  createFamilyMemberSchema,
  CreateFamilyMemberInput,
} from './schemas/family.schema';

export interface PrimaryMemberCandidate {
  id: string;
  display_name: string;
  has_active_membership: boolean;
}

const MAX_FAMILY_MEMBERS_PER_PARENT = 5;

/**
 * Recherche RGPD de compte principal via RPC SECURITY DEFINER.
 * Retourne uniquement { id, display_name, has_active_membership }.
 */
export async function searchPrimaryMemberCandidates(
  rawQuery: string
): Promise<{ data: PrimaryMemberCandidate[]; error: string | null }> {
  const parsed = searchPrimaryMemberSchema.safeParse({ query: rawQuery });
  if (!parsed.success) {
    return {
      data: [],
      error: parsed.error.issues[0]?.message || 'Recherche invalide.',
    };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return { data: [], error: 'Authentification requise.' };
    }

    const { data, error } = await supabase.rpc('search_primary_member_candidates', {
      p_query: parsed.data.query,
    });

    if (error) {
      return { data: [], error: error.message };
    }

    return {
      data: (Array.isArray(data) ? data : []) as PrimaryMemberCandidate[],
      error: null,
    };
  } catch (err: unknown) {
    return {
      data: [],
      error: err instanceof Error ? err.message : 'Erreur lors de la recherche.',
    };
  }
}

/**
 * Cree un compte enfant / membre famille rattache au compte parent connecte
 * sans deconnecter le parent (utilise createAdminClient avec email_confirm: true).
 */
export async function createFamilyMemberAccount(
  input: CreateFamilyMemberInput
): Promise<{ success: boolean; memberId?: string; error: string | null }> {
  const parsed = createFamilyMemberSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || 'Données invalides.',
    };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return { success: false, error: 'Non authentifié.' };
    }

    const { data: parent, error: parentErr } = await supabase
      .from('sbc_members')
      .select('id, first_name, last_name, email, phone, street_number, zip_code, city, birth_date, role')
      .eq('id', user.id)
      .single();

    if (parentErr || !parent) {
      return { success: false, error: 'Compte parent introuvable.' };
    }

    if (parent.birth_date && isMinorAge(parent.birth_date) && parent.role !== 'admin') {
      return {
        success: false,
        error: 'Seul un compte majeur peut créer un membre famille rattaché.',
      };
    }

    const data = parsed.data;
    const blacklist = await checkBlacklistStatus(data.email, data.first_name, data.last_name);
    if (blacklist.isBlacklisted) {
      return {
        success: false,
        error: blacklist.message || 'Demande non retenue par le club.',
      };
    }

    const { data: activePricing } = await getActivePublicMembershipPricing();
    const annualOpen = activePricing.annual_registrations_open !== false;
    const minor = isMinorAge(data.birth_date);

    const guardianName = minor
      ? data.guardian_name || `${parent.first_name} ${parent.last_name}`.trim()
      : null;
    const guardianEmail = minor ? data.guardian_email || parent.email : null;

    const adminClient = createAdminClient();
    const { count: existingLinkedCount, error: countErr } = await adminClient
      .from('sbc_members')
      .select('id', { count: 'exact', head: true })
      .eq('primary_member_id', parent.id);

    if (countErr) {
      return {
        success: false,
        error: 'Impossible de vérifier le nombre de comptes famille rattachés.',
      };
    }

    if ((existingLinkedCount ?? 0) >= MAX_FAMILY_MEMBERS_PER_PARENT) {
      return {
        success: false,
        error: `Limite atteinte : un compte principal ne peut pas rattacher plus de ${MAX_FAMILY_MEMBERS_PER_PARENT} membres famille.`,
      };
    }

    const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
      email: data.email,
      password: data.password,
      email_confirm: true,
      user_metadata: {
        first_name: data.first_name,
        last_name: data.last_name,
        role: 'visitor',
        membership_choice: annualOpen ? 'annual' : 'visitor',
        primary_member_id: parent.id,
        phone: data.phone || parent.phone || null,
        street_number: parent.street_number || null,
        zip_code: parent.zip_code || null,
        city: parent.city || null,
        birth_date: data.birth_date,
        transponder_number: data.transponder_number || null,
        roi_accepted: data.roi_accepted,
        insurance_ack: data.insurance_ack,
        guardian_name: guardianName,
        guardian_email: guardianEmail,
        guardian_consent: minor ? data.guardian_consent : false,
      },
    });

    if (createErr || !created.user) {
      return {
        success: false,
        error: createErr?.message || 'Impossible de créer le compte rattaché.',
      };
    }

    revalidatePath('/dashboard');
    revalidatePath('/admin');
    return { success: true, memberId: created.user.id, error: null };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Erreur inattendue.',
    };
  }
}
