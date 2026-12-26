import { SupabaseClient } from '@supabase/supabase-js';
import { matchFbaRegistryMember } from './fba-matcher';
import { FbaMemberVerificationStatus, FbaScrapedMember } from './fba-schemas';
import { fetchFbaRegistrySnapshot, isRegistryDropTooLarge } from './fba-scraper';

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

interface MemberSyncRow {
  id: string;
  role: string | null;
  first_name: string | null;
  last_name: string | null;
  license_number: string | null;
  fba_license_number: string | null;
  fba_verification_status: string | null;
  fba_missing_since: string | null;
}

function getPreviousCandidateLicense(member: MemberSyncRow): string | null {
  return member.fba_license_number || member.license_number || null;
}

async function getLastSuccessfulRegistryTotal(supabase: SupabaseClient): Promise<number | null> {
  const { data } = await supabase
    .from('fba_sync_runs')
    .select('registry_total')
    .eq('status', 'success')
    .order('finished_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  return data?.registry_total ?? null;
}

async function updateActivePaymentStatusIfVerified(
  supabase: SupabaseClient,
  memberId: string,
  year: number,
  nowIso: string
): Promise<void> {
  // Ne jamais écraser un rejet manuel 'rejected_supplement_due' du comité
  await supabase
    .from('membership_payments')
    .update({
      fba_verification_status: 'verified',
      updated_at: nowIso,
    })
    .eq('user_id', memberId)
    .eq('year', year)
    .eq('formula', 'without_fba')
    .eq('fba_verification_status', 'unverified_pending_review');
}

export function buildMemberUpdateFromMatch(
  member: MemberSyncRow,
  registry: FbaScrapedMember[],
  nowIso: string
) {
  const previouslyVerified =
    member.fba_verification_status === 'verified' ||
    Boolean(member.fba_license_number && member.fba_verification_status === 'missing_from_registry');

  const match = matchFbaRegistryMember(registry, {
    firstName: member.first_name,
    lastName: member.last_name,
    licenseNumber: getPreviousCandidateLicense(member),
    previouslyVerified,
  });

  const payload: Record<string, string | null> = {
    fba_verification_status: match.status,
    fba_last_error_detail: match.detail,
    fba_synced_at: nowIso,
    updated_at: nowIso,
  };

  if (match.status === 'verified' && match.matchedMember) {
    payload.fba_license_number = match.matchedMember.licenseNumber;
    payload.license_number = match.matchedMember.licenseNumber;
    payload.fba_club_name = match.matchedMember.club;
    payload.fba_member_type = match.matchedMember.type || null;
    payload.fba_missing_since = null;
  } else if (
    (match.status === 'name_mismatch' || match.status === 'license_mismatch') &&
    match.matchedMember
  ) {
    payload.fba_club_name = match.matchedMember.club;
    payload.fba_member_type = match.matchedMember.type || null;
    payload.fba_missing_since = null;
  } else if (match.status === 'missing_from_registry') {
    payload.fba_missing_since = member.fba_missing_since || nowIso;
  } else {
    payload.fba_missing_since = null;
  }

  return { match, payload };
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

  const { data: members, error: membersErr } = await supabase
    .from('sbc_members')
    .select(
      'id, role, first_name, last_name, license_number, fba_license_number, fba_verification_status, fba_missing_since'
    )
    .in('role', ['member', 'referent', 'admin']);

  if (membersErr || !members) {
    return failRun(membersErr?.message || 'Erreur chargement des membres SBC.');
  }

  const nowIso = new Date().toISOString();
  const currentYear = new Date().getFullYear();
  let verifiedCount = 0;
  let mismatchCount = 0;
  let missingCount = 0;

  for (const row of members as MemberSyncRow[]) {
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
