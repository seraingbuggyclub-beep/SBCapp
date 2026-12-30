import { SupabaseClient } from '@supabase/supabase-js';
import { isPlaceholderLicense, isVisitorRole, matchFbaRegistryMember } from './fba-matcher';
import { isSimulatorTestAccount } from '../utils/test-accounts';
import { FbaScrapedMember } from './fba-schemas';

export interface MemberSyncRow {
  id: string;
  email?: string | null;
  role: string | null;
  membership_choice?: string | null;
  first_name: string | null;
  last_name: string | null;
  license_number: string | null;
  fba_license_number: string | null;
  fba_verification_status: string | null;
  fba_missing_since: string | null;
}

export function getPreviousCandidateLicense(member: MemberSyncRow): string | null {
  return member.fba_license_number || member.license_number || null;
}

export function shouldSyncMemberRow(row: MemberSyncRow): boolean {
  if (isSimulatorTestAccount(row)) {
    return false;
  }
  const hasRealLicense = !isPlaceholderLicense(getPreviousCandidateLicense(row));
  if (isVisitorRole(row.role) && !hasRealLicense) {
    return false;
  }
  if (row.role === 'member' || row.role === 'referent' || row.role === 'admin') {
    return true;
  }
  if (row.membership_choice === 'annual') {
    return true;
  }
  return hasRealLicense;
}

export async function getLastSuccessfulRegistryTotal(
  supabase: SupabaseClient
): Promise<number | null> {
  const { data } = await supabase
    .from('fba_sync_runs')
    .select('registry_total')
    .eq('status', 'success')
    .order('finished_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  return data?.registry_total ?? null;
}

export async function updateActivePaymentStatusIfVerified(
  supabase: SupabaseClient,
  memberId: string,
  currentYear: number,
  nowIso: string
): Promise<void> {
  // Met à jour la saison active et les préinscriptions N+1 (year >= currentYear)
  // Ne jamais écraser un rejet manuel 'rejected_supplement_due' du comité
  await supabase
    .from('membership_payments')
    .update({
      fba_verification_status: 'verified',
      updated_at: nowIso,
    })
    .eq('user_id', memberId)
    .gte('year', currentYear)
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
