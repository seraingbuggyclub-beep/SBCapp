import { MemberProfile } from '@/types/models';

export interface ProfileAccessFlags {
  isStaff: boolean;
  isMember: boolean;
  isDailyMember: boolean;
  isVisitor: boolean;
  canSeeLockCode: boolean;
  canAccessEvents: boolean;
  canAccessCheckIn: boolean;
  canUseBuvetteSelfService: boolean;
  canUseTabOverdraft: boolean;
  canUpgradeToAnnual: boolean;
}

export function getProfileAccess(member?: MemberProfile | null): ProfileAccessFlags {
  const role = member?.role;
  const isStaff = role === 'admin' || role === 'referent';
  const isMember = role === 'member';
  const isDailyMember = role === 'daily_member';
  const isVisitor = role === 'visitor';
  const isPaid = member?.payment_status === 'paid';
  const isBuvetteActive = member?.buvette_status === 'active';

  return {
    isStaff,
    isMember,
    isDailyMember,
    isVisitor,
    canSeeLockCode: isStaff || (isMember && isPaid),
    canAccessEvents: isStaff || isDailyMember || (isMember && isPaid),
    canAccessCheckIn: isStaff || isDailyMember || (isMember && isPaid),
    canUseBuvetteSelfService: isStaff || isBuvetteActive || (isMember && isPaid),
    canUseTabOverdraft: isStaff || isMember,
    canUpgradeToAnnual: isDailyMember || isVisitor,
  };
}
