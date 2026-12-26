import { SupabaseClient } from '@supabase/supabase-js';
import { FbaMemberVerificationStatus } from './fba-schemas';
import { fetchFbaRegistrySnapshot, isRegistryDropTooLarge } from './fba-scraper';
import {
  buildMemberUpdateFromMatch,
  getLastSuccessfulRegistryTotal,
  MemberSyncRow,
  shouldSyncMemberRow,
  updateActivePaymentStatusIfVerified,
} from './fba-sync-helpers';

export interface FbaGlobalSyncResult {
  success: boolean;
  runId?: string;
  registryTotal: number;
  clubsCount: number;
  checkedCount: number;
  verifiedCount: number;
  mismatchCount: number;
  missingCount: number;
  message?: string;
  error?: string;
}

export interface FbaSingleSyncResult {
  success: boolean;
  status?: FbaMemberVerificationStatus;
  licenseNumber?: string | null;
  club?: string | null;
  type?: string | null;
  detail?: string | null;
  message?: string;
  error?: string;
}

export async function runFbaGlobalSync(params: {
  supabase: SupabaseClient;
  triggerType: 'manual' | 'cron';
  triggeredBy?: string | null;
}): Promise<FbaGlobalSyncResult> {
  const { supabase, triggerType, triggeredBy = null } = params;
  const startedAt = new Date().toISOString();

  const { data: runRow } = await supabase
    .from('fba_sync_runs')
    .insert({
      trigger_type: triggerType,
      status: 'running',
      triggered_by: triggeredBy,
      started_at: startedAt,
    })
    .select('id')
    .single();

  const runId: string | undefined = runRow?.id;
  const failRun = async (errorMessage: string): Promise<FbaGlobalSyncResult> => {
    if (runId) {
      await supabase
        .from('fba_sync_runs')
        .update({
          status: 'failed',
          error_message: errorMessage,
          finished_at: new Date().toISOString(),
        })
        .eq('id', runId);
    }
    return {
      success: false,
      runId,
      registryTotal: 0,
      clubsCount: 0,
      checkedCount: 0,
      verifiedCount: 0,
      mismatchCount: 0,
      missingCount: 0,
      error: errorMessage,
    };
  };

  const snapshot = await fetchFbaRegistrySnapshot({ bypassCache: true });
  if (snapshot.error) {
    return failRun(snapshot.error);
  }

  const prevTotal = await getLastSuccessfulRegistryTotal(supabase);
  const dropGuard = isRegistryDropTooLarge(snapshot.members.length, prevTotal);
  if (dropGuard.blocked) {
    return failRun(dropGuard.reason || 'Chute suspecte du registre FBA.');
  }

  const { data: allCandidates, error: membersErr } = await supabase
    .from('sbc_members')
    .select(
      'id, email, role, membership_choice, first_name, last_name, license_number, fba_license_number, fba_verification_status, fba_missing_since'
    )
    .or(
      'role.in.(member,referent,admin),membership_choice.eq.annual,fba_license_number.not.is.null,license_number.not.is.null'
    );

  if (membersErr || !allCandidates) {
    return failRun(membersErr?.message || 'Erreur chargement des membres SBC.');
  }

  const members = (allCandidates as MemberSyncRow[]).filter(shouldSyncMemberRow);
  const nowIso = new Date().toISOString();
  const currentYear = new Date().getFullYear();
  let verifiedCount = 0;
  let mismatchCount = 0;
  let missingCount = 0;

  for (const row of members) {
    const { match, payload } = buildMemberUpdateFromMatch(row, snapshot.members, nowIso);
    await supabase.from('sbc_members').update(payload).eq('id', row.id);

    if (match.status === 'verified') {
      verifiedCount += 1;
      await updateActivePaymentStatusIfVerified(supabase, row.id, currentYear, nowIso);
    } else if (match.status === 'missing_from_registry') {
      missingCount += 1;
    } else if (
      match.status === 'name_mismatch' ||
      match.status === 'license_mismatch' ||
      match.status === 'ambiguous' ||
      match.status === 'not_found'
    ) {
      mismatchCount += 1;
    }
  }

  const finishedAt = new Date().toISOString();
  if (runId) {
    await supabase
      .from('fba_sync_runs')
      .update({
        status: 'success',
        registry_total: snapshot.members.length,
        clubs_count: snapshot.clubs.length,
        checked_count: members.length,
        verified_count: verifiedCount,
        mismatch_count: mismatchCount,
        missing_count: missingCount,
        finished_at: finishedAt,
      })
      .eq('id', runId);
  }

  return {
    success: true,
    runId,
    registryTotal: snapshot.members.length,
    clubsCount: snapshot.clubs.length,
    checkedCount: members.length,
    verifiedCount,
    mismatchCount,
    missingCount,
    message: `${verifiedCount} vérifiée(s), ${mismatchCount} écart(s)/introuvable(s), ${missingCount} disparue(s) sur ${members.length} pilote(s) (${snapshot.members.length} licences / ${snapshot.clubs.length} clubs).`,
  };
}
