'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { assertAdmin } from '@/lib/auth/assert-role';
import {
  FbaScrapedMember,
  fbaSingleSyncInputSchema,
  FBA_STATUS_LABELS,
} from './fba/fba-schemas';
import { fetchFbaRegistrySnapshot } from './fba/fba-scraper';
import {
  FbaGlobalSyncResult,
  FbaSingleSyncResult,
  runFbaGlobalSync,
} from './fba/fba-sync-service';
import {
  buildMemberUpdateFromMatch,
  updateActivePaymentStatusIfVerified,
} from './fba/fba-sync-helpers';
import { isPlaceholderLicense, isVisitorRole } from './fba/fba-matcher';

export type { FbaScrapedMember };
export type FbaSyncResult = FbaSingleSyncResult;
export type FbaBatchSyncResult = {
  success: boolean;
  totalMembers: number;
  updatedCount: number;
  unmatchedCount: number;
  missingCount?: number;
  mismatchCount?: number;
  registryTotal?: number;
  clubsCount?: number;
  message?: string;
  error?: string;
};

/**
 * Récupère l'intégralité du registre des membres affiliés depuis fba-rc.be.
 */
export async function fetchAllFbaMembers(): Promise<FbaScrapedMember[]> {
  const { members } = await fetchFbaRegistrySnapshot();
  return members;
}

/**
 * Server Action : synchronise et vérifie la licence FBA du pilote connecté
 * ou d'un membre ciblé (réservé aux administrateurs).
 */
export async function syncMyFbaLicense(memberId?: string): Promise<FbaSyncResult> {
  try {
    const parsedInput = fbaSingleSyncInputSchema.safeParse({ memberId });
    if (!parsedInput.success) {
      return { success: false, error: parsedInput.error.issues[0]?.message || 'Paramètre invalide.' };
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { success: false, error: 'Non authentifié' };
    }

    const targetId = parsedInput.data.memberId || user.id;
    if (targetId !== user.id) {
      const auth = await assertAdmin(supabase, user);
      if (!auth.authorized) {
        return { success: false, error: 'Action non autorisée' };
      }
    }

    const adminClient = createAdminClient();
    const { data: member, error: memberError } = await adminClient
      .from('sbc_members')
      .select(
        'id, role, first_name, last_name, license_number, fba_license_number, fba_verification_status, fba_missing_since'
      )
      .eq('id', targetId)
      .single();

    if (memberError || !member) {
      return { success: false, error: 'Membre introuvable' };
    }

    const candidateLicense = member.fba_license_number || member.license_number;
    if (isVisitorRole(member.role) && isPlaceholderLicense(candidateLicense)) {
      return {
        success: true,
        status: 'unknown',
        licenseNumber: null,
        club: null,
        type: null,
        detail: null,
        message: 'Contrôle FBA non requis pour un compte visiteur sans licence.',
      };
    }

    if (!member.first_name || !member.last_name) {
      return {
        success: false,
        error: 'Prénom et nom requis dans le profil pour interroger la FBA',
      };
    }

    const snapshot = await fetchFbaRegistrySnapshot();
    if (snapshot.error) {
      return { success: false, error: snapshot.error };
    }

    const nowIso = new Date().toISOString();
    const { match, payload } = buildMemberUpdateFromMatch(member, snapshot.members, nowIso);

    const { error: updateError } = await adminClient
      .from('sbc_members')
      .update(payload)
      .eq('id', targetId);

    if (updateError) {
      return { success: false, error: updateError.message };
    }

    if (match.status === 'verified') {
      await updateActivePaymentStatusIfVerified(
        adminClient,
        targetId,
        new Date().getFullYear(),
        nowIso
      );
    }

    revalidatePath('/dashboard');
    revalidatePath('/');
    revalidatePath('/admin');

    if (match.status === 'verified' && match.matchedMember) {
      return {
        success: true,
        status: match.status,
        licenseNumber: match.matchedMember.licenseNumber,
        club: match.matchedMember.club,
        type: match.matchedMember.type,
        detail: null,
        message: `Licence FBA vérifiée (${match.matchedMember.licenseNumber} - ${match.matchedMember.club})`,
      };
    }

    return {
      success: false,
      status: match.status,
      licenseNumber: match.matchedMember?.licenseNumber || null,
      club: match.matchedMember?.club || null,
      type: match.matchedMember?.type || null,
      detail: match.detail,
      error: `${FBA_STATUS_LABELS[match.status]}${match.detail ? ` : ${match.detail}` : ''}`,
    };
  } catch (err: unknown) {
    console.error('Erreur syncMyFbaLicense:', err);
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Erreur inattendue lors de la synchronisation',
    };
  }
}

/**
 * Server Action Admin : synchronise en lot l'ensemble des pilotes SBC.
 */
export async function syncAllMembersFbaLicenses(): Promise<FbaBatchSyncResult> {
  try {
    const supabase = await createClient();
    const auth = await assertAdmin(supabase);
    if (!auth.authorized || !auth.user) {
      return {
        success: false,
        totalMembers: 0,
        updatedCount: 0,
        unmatchedCount: 0,
        error: auth.error || 'Action réservée aux administrateurs',
      };
    }

    const adminClient = createAdminClient();
    const result: FbaGlobalSyncResult = await runFbaGlobalSync({
      supabase: adminClient,
      triggerType: 'manual',
      triggeredBy: auth.user.id,
    });

    revalidatePath('/dashboard');
    revalidatePath('/');
    revalidatePath('/admin');

    return {
      success: result.success,
      totalMembers: result.checkedCount,
      updatedCount: result.verifiedCount,
      unmatchedCount: result.mismatchCount + result.missingCount,
      missingCount: result.missingCount,
      mismatchCount: result.mismatchCount,
      registryTotal: result.registryTotal,
      clubsCount: result.clubsCount,
      message: result.message,
      error: result.error,
    };
  } catch (err: unknown) {
    console.error('Erreur syncAllMembersFbaLicenses:', err);
    return {
      success: false,
      totalMembers: 0,
      updatedCount: 0,
      unmatchedCount: 0,
      error: err instanceof Error ? err.message : 'Erreur inattendue',
    };
  }
}
