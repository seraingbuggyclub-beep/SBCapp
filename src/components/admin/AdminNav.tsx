'use client';

import React, { Suspense } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { usePermissions } from '@/modules/admin/hooks/usePermissions';
import { useAuth } from '@/hooks/useAuth';
import { useAdminAlerts } from '@/hooks/useAdminAlerts';
import AdminSubNav from '@/modules/admin/components/AdminSubNav';
import {
  getFirstAllowedAdminTab,
  getVisibleAdminThemes,
  isAdminTabAllowed,
  isAdminTabKey,
  isNavItemActive,
  type AdminTabKey,
  type AdminThemeId,
} from '@/components/admin/admin-nav.config';

function AdminNavInner() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { user, profile } = useAuth();
  const permissions = usePermissions(user, profile);
  const alerts = useAdminAlerts(permissions.isAdmin || permissions.hasAnyAdminAccess);

  const permState = {
    isAdmin: permissions.isAdmin,
    isSuperAdmin: permissions.isSuperAdmin,
    referentPermissions: permissions.referentPermissions,
  };

  const visibleThemes = getVisibleAdminThemes(permState);
  if (visibleThemes.length === 0) return null;

  const rawTab = searchParams.get('tab');
  const activeTab: AdminTabKey | null =
    pathname === '/admin'
      ? isAdminTabKey(rawTab) && isAdminTabAllowed(rawTab, permState)
        ? rawTab
        : getFirstAllowedAdminTab(permState)
      : null;

  const activeTheme =
    visibleThemes.find((theme) =>
      theme.visibleItems.some((item) => isNavItemActive(item, pathname, activeTab))
    ) || visibleThemes[0];

  const themeAlertCounts: Partial<Record<AdminThemeId, number>> = {
    members: alerts.newMembersCount,
    finances: alerts.pendingPaymentsCount,
    comms: alerts.pendingFeedbackCount,
  };

  const itemAlertCounts: Record<string, number> = {
    members: alerts.newMembersCount,
    comptabilite: alerts.pendingPaymentsCount,
    feedback: alerts.pendingFeedbackCount,
  };

  return (
    <div className="space-y-2 mb-4">
      <nav
        aria-label="Navigation principale administration"
        className="flex flex-nowrap items-center gap-2 overflow-x-auto border-b border-[#353535] pb-2.5 [scrollbar-width:thin]"
      >
        {visibleThemes.map((theme) => {
          const Icon = theme.icon;
          const isActive = activeTheme.id === theme.id;
          const targetHref = theme.visibleItems[0]?.href || '/admin';
          const count = themeAlertCounts[theme.id] || 0;

          return (
            <Link
              key={theme.id}
              href={targetHref}
              className={`shrink-0 whitespace-nowrap flex items-center gap-2 px-3.5 py-2 rounded font-anybody font-extrabold uppercase text-xs tracking-wider transition-all sport-skew cursor-pointer ${
                isActive
                  ? 'bg-primary text-black shadow-[3px_3px_0px_#000]'
                  : count > 0
                  ? 'bg-surface border border-primary/50 text-primary animate-pulse drop-shadow-[0_0_8px_rgba(255,110,0,0.9)]'
                  : 'bg-surface text-foreground/70 hover:text-white hover:bg-surface-high border border-[#353535]'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0 transform skew-x-8" />
              <span className="transform skew-x-8 flex items-center gap-1.5">
                {theme.label}
                {count > 0 && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[9px] font-mono leading-none font-bold ${
                      isActive ? 'bg-black/25 text-black' : 'bg-primary text-black'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </span>
            </Link>
          );
        })}
      </nav>

      <AdminSubNav
        items={activeTheme.visibleItems}
        pathname={pathname}
        activeTab={activeTab}
        itemAlertCounts={itemAlertCounts}
      />
    </div>
  );
}

export default function AdminNav() {
  return (
    <Suspense fallback={<div className="h-12 mb-4 border-b border-[#353535]" />}>
      <AdminNavInner />
    </Suspense>
  );
}
