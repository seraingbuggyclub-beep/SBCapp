'use server';

import { createClient } from '@/lib/supabase/server';
import { isSuperAdmin } from '@/modules/admin/permissions';
import { isSimulatorTestAccount } from '@/modules/members/utils/test-accounts';
import { getNewRegisteredMembers } from '@/modules/admin/seen-state-actions';

export interface AdminAlertCounts {
  pendingMembersCount: number;
  newMembersCount: number;
  pendingPaymentsCount: number;
  pendingFeedbackCount: number;
  totalAlerts: number;
}

const EMPTY_ALERTS: AdminAlertCounts = {
  pendingMembersCount: 0,
  newMembersCount: 0,
  pendingPaymentsCount: 0,
  pendingFeedbackCount: 0,
  totalAlerts: 0,
};

/**
 * Retourne les compteurs d'alertes admin filtrés strictement selon le RBAC.
 * - newMembersCount : nouveaux inscrits depuis le dernier clic "Vu" (sbc_admin_seen_state).
 * - pendingPaymentsCount : vraies demandes soumises dans membership_payments (status = 'pending').
 * - pendingMembersCount : aligné sur membership_payments (zéro faux positif visiteur).
 * - pendingFeedbackCount : tickets sbc_feedbacks (status = 'PENDING').
 */
export async function getAdminAlertCounts(): Promise<AdminAlertCounts> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) return EMPTY_ALERTS;

    const { data: profile } = await supabase
      .from('sbc_members')
      .select('role, email, referent_permissions')
      .eq('id', user.id)
      .single();

    if (!profile) return EMPTY_ALERTS;

    const isAdmin = isSuperAdmin(profile.email || user.email) || profile.role === 'admin';
    const isReferent = profile.role === 'referent';
    const refPerms = (profile.referent_permissions || {}) as Record<string, unknown>;

    const canSeeMembers = isAdmin || (isReferent && Boolean(refPerms.can_view_members_registry));
    const canSeePayments = isAdmin;
    const canSeeFeedback = isAdmin || (isReferent && Boolean(refPerms.can_view_feedback));

    if (!canSeeMembers && !canSeePayments && !canSeeFeedback) {
      return EMPTY_ALERTS;
    }

    const [paymentsRes, feedbackRes, newMembersRes] = await Promise.all([
      canSeePayments || canSeeMembers
        ? supabase
            .from('membership_payments')
            .select('id, sbc_members:user_id (email, license_number, fba_license_number)')
            .eq('status', 'pending')
        : Promise.resolve({ data: null, error: null }),
      canSeeFeedback
        ? supabase
            .from('sbc_feedbacks')
            .select('id', { count: 'exact', head: true })
            .eq('status', 'PENDING')
        : Promise.resolve({ count: 0, error: null }),
      canSeeMembers
        ? getNewRegisteredMembers()
        : Promise.resolve({ count: 0, latestMembers: [], lastSeenAt: null, error: null }),
    ]);

    const realPendingPaymentsCount = (paymentsRes.data || []).filter((p) => {
      const member = Array.isArray(p.sbc_members) ? p.sbc_members[0] : p.sbc_members;
      return !isSimulatorTestAccount(member || undefined);
    }).length;

    const pendingPaymentsCount = canSeePayments ? realPendingPaymentsCount : 0;
    const pendingMembersCount = canSeeMembers ? realPendingPaymentsCount : 0;
    const newMembersCount = canSeeMembers ? (newMembersRes.count || 0) : 0;
    const pendingFeedbackCount = canSeeFeedback ? (feedbackRes.count || 0) : 0;

    // Pas de double comptage entre pendingPaymentsCount et pendingMembersCount
    const paymentOrMemberAlerts = Math.max(pendingPaymentsCount, pendingMembersCount);

    return {
      pendingMembersCount,
      newMembersCount,
      pendingPaymentsCount,
      pendingFeedbackCount,
      totalAlerts: paymentOrMemberAlerts + newMembersCount + pendingFeedbackCount,
    };
  } catch {
    return EMPTY_ALERTS;
  }
}
