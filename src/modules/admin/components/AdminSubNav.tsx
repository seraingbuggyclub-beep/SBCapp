'use client';

import React from 'react';
import Link from 'next/link';
import {
  type AdminNavItem,
  type AdminTabKey,
  isNavItemActive,
} from '@/components/admin/admin-nav.config';

interface AdminSubNavProps {
  items: AdminNavItem[];
  pathname: string;
  activeTab: AdminTabKey | null;
  itemAlertCounts?: Record<string, number>;
}

export default function AdminSubNav({
  items,
  pathname,
  activeTab,
  itemAlertCounts = {},
}: AdminSubNavProps) {
  if (items.length <= 1 && !items[0]?.tab) {
    return null;
  }

  return (
    <nav
      aria-label="Sous-navigation administration"
      className="flex items-center gap-2 overflow-x-auto pb-2.5 border-b border-[#353535] [scrollbar-width:thin]"
    >
      {items.map((item) => {
        const Icon = item.icon;
        const active = isNavItemActive(item, pathname, activeTab);
        const isDanger = item.id === 'blacklist';
        const count = itemAlertCounts[item.id] || 0;

        return (
          <Link
            key={item.id}
            href={item.href}
            className={`shrink-0 whitespace-nowrap h-9 px-3 py-1.5 rounded font-anybody font-bold text-xs uppercase tracking-wider transition-all sport-skew flex items-center gap-1.5 cursor-pointer ${
              active
                ? isDanger
                  ? 'bg-secondary text-white shadow-[2px_2px_0px_#000]'
                  : 'bg-primary text-black shadow-[2px_2px_0px_#000]'
                : isDanger
                ? 'bg-surface border border-secondary/40 text-secondary hover:bg-secondary/20'
                : count > 0
                ? 'bg-surface border border-primary/50 text-primary animate-pulse drop-shadow-[0_0_8px_rgba(255,110,0,0.9)]'
                : 'bg-surface border border-[#353535] text-foreground/60 hover:text-white hover:bg-surface-high'
            }`}
          >
            <Icon className="w-3.5 h-3.5 shrink-0 transform skew-x-8" />
            <span className="transform skew-x-8 flex items-center gap-1.5">
              {item.label}
              {count > 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[9px] font-mono leading-none font-bold ${
                    active ? 'bg-black/25 text-black' : 'bg-primary text-black'
                  }`}
                >
                  {count}
                </span>
              )}
              {item.adminBadge && (
                <span
                  className={`px-1 rounded text-[8px] font-mono uppercase font-bold ${
                    active ? 'bg-black/25 text-white' : 'bg-secondary/30 text-white'
                  }`}
                >
                  Admin
                </span>
              )}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
