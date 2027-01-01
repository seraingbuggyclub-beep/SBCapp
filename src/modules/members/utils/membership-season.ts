import { MemberProfile, MembershipPaymentItem } from '@/types/models';
import { isSimulatorTestAccount } from './test-accounts';

export type ReferentSeasonConfirmationStatus = 'confirmed' | 'revoked';

export type SeasonBadgeKind =
  | 'paid_current'
  | 'referent_grace'
  | 'expired_prev'
  | 'legacy_unverified'
  | 'pending'
  | 'expired'
  | 'unpaid';

export interface MemberSeasonStatus {
  kind: SeasonBadgeKind;
  label: string;
  isPaidForCurrentYear: boolean;
  needsAdminRegularizationReminder: boolean;
  needsReferentConfirmation: boolean;
}

/**
 * Calcule le statut annuel exact d'un membre à partir de `membership_payments`
 * (source de vérité) et de `sbc_members.payment_status` (miroir).
 */
export function resolveMemberSeasonStatus(
  member: Pick<MemberProfile, 'role' | 'payment_status' | 'email' | 'license_number' | 'fba_license_number'>,
  payment: Pick<MembershipPaymentItem, 'year' | 'status'> | undefined | null,
  currentYear: number = new Date().getFullYear(),
  referentConfirmation?: ReferentSeasonConfirmationStatus | null
): MemberSeasonStatus {
  const isTest = isSimulatorTestAccount(member);
  const isAdmin = member.role === 'admin';
  const isReferent = member.role === 'referent';

  const isPaidCurrent = payment?.status === 'paid' && payment.year === currentYear;
  const isPaidPrevious = payment?.status === 'paid' && typeof payment.year === 'number' && payment.year < currentYear;
  const isPendingCurrent = payment?.status === 'pending' && payment.year === currentYear;

  const needsAdminRegularizationReminder = !isTest && isAdmin && !isPaidCurrent;
  const needsReferentConfirmation =
    !isTest && isReferent && !isPaidCurrent && referentConfirmation !== 'confirmed';

  if (isPaidCurrent) {
    return {
      kind: 'paid_current',
      label: `En ordre (${currentYear})`,
      isPaidForCurrentYear: true,
      needsAdminRegularizationReminder: false,
      needsReferentConfirmation: false,
    };
  }

  if (isPaidPrevious && payment?.year) {
    if (isReferent && referentConfirmation !== 'confirmed') {
      return {
        kind: 'referent_grace',
        label: `Tampon (${payment.year})`,
        isPaidForCurrentYear: false,
        needsAdminRegularizationReminder,
        needsReferentConfirmation,
      };
    }

    return {
      kind: 'expired_prev',
      label: `Expiré (${payment.year})`,
      isPaidForCurrentYear: false,
      needsAdminRegularizationReminder,
      needsReferentConfirmation,
    };
  }

  if (isPendingCurrent || payment?.status === 'pending') {
    return {
      kind: 'pending',
      label: 'En attente',
      isPaidForCurrentYear: false,
      needsAdminRegularizationReminder,
      needsReferentConfirmation,
    };
  }

  if (member.payment_status === 'paid') {
    return {
      kind: 'legacy_unverified',
      label: `À régulariser (${currentYear})`,
      isPaidForCurrentYear: false,
      needsAdminRegularizationReminder,
      needsReferentConfirmation,
    };
  }

  if (member.payment_status === 'expired') {
    return {
      kind: 'expired',
      label: 'Expiré',
      isPaidForCurrentYear: false,
      needsAdminRegularizationReminder,
      needsReferentConfirmation,
    };
  }

  return {
    kind: 'unpaid',
    label: 'Non payé',
    isPaidForCurrentYear: false,
    needsAdminRegularizationReminder,
    needsReferentConfirmation,
  };
}
