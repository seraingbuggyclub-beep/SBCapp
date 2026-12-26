'use client';

import { useState, useEffect, useCallback } from 'react';
import { usePathname } from 'next/navigation';
import { getAdminAlertCounts, type AdminAlertCounts } from '@/modules/admin/alert-actions';

export const ADMIN_ALERTS_CHANGED_EVENT = 'sbc_admin_alerts_changed';

export function dispatchAdminAlertsChanged() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(ADMIN_ALERTS_CHANGED_EVENT));
  }
}

const EMPTY_ALERTS: AdminAlertCounts = {
  pendingMembersCount: 0,
  newMembersCount: 0,
  pendingPaymentsCount: 0,
  pendingFeedbackCount: 0,
  totalAlerts: 0,
};

/**
 * Charge les compteurs d'alertes admin filtrés RBAC et se rafraîchit
 * au changement de route et sur événement métier sbc_admin_alerts_changed.
 */
export function useAdminAlerts(enabled: boolean) {
  const pathname = usePathname();
  const [alerts, setAlerts] = useState<AdminAlertCounts>(EMPTY_ALERTS);

  const refreshAlerts = useCallback(async () => {
    if (!enabled) {
      setAlerts(EMPTY_ALERTS);
      return;
    }
    const counts = await getAdminAlertCounts();
    setAlerts(counts);
  }, [enabled]);

  useEffect(() => {
    if (!enabled) {
      setAlerts(EMPTY_ALERTS);
      return;
    }
    refreshAlerts();

    const handleChange = () => {
      refreshAlerts();
    };
    window.addEventListener(ADMIN_ALERTS_CHANGED_EVENT, handleChange);
    return () => {
      window.removeEventListener(ADMIN_ALERTS_CHANGED_EVENT, handleChange);
    };
  }, [enabled, pathname, refreshAlerts]);

  return {
    ...alerts,
    hasAnyAlert: alerts.totalAlerts > 0,
    refreshAlerts,
  };
}
