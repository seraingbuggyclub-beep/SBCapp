import type { ComponentType } from 'react';
import {
  Users, ShieldAlert, ShieldCheck, Trophy, Flag, Key, Scale, Coins,
  Coffee, Radio, Mail, FileText, Lightbulb, Landmark, Lock, Ghost, Settings, Receipt,
} from 'lucide-react';
import type { ReferentPermissions } from '@/types/models';

export type AdminTabKey =
  | 'members' | 'blacklist' | 'treasury' | 'tracks' | 'event-params' | 'communications'
  | 'emails' | 'documents' | 'feedback' | 'permissions' | 'cadenas' | 'settings';

export type AdminThemeId = 'members' | 'terrain' | 'achats' | 'finances' | 'buvette' | 'comms' | 'governance';

export interface AdminNavPermissionState {
  isAdmin: boolean;
  isSuperAdmin?: boolean;
  referentPermissions?: ReferentPermissions | null;
}

export interface AdminNavItem {
  id: string;
  label: string;
  href: string;
  tab?: AdminTabKey;
  icon: ComponentType<{ className?: string }>;
  adminBadge?: boolean;
  isVisible: (p: AdminNavPermissionState) => boolean;
}

export interface AdminThemeConfig {
  id: AdminThemeId;
  label: string;
  icon: ComponentType<{ className?: string }>;
  items: AdminNavItem[];
}

export const ADMIN_THEMES: AdminThemeConfig[] = [
  {
    id: 'members',
    label: 'Membres & FBA',
    icon: Users,
    items: [
      { id: 'members', label: 'Pilotes', href: '/admin?tab=members', tab: 'members', icon: Users, isVisible: (p) => p.isAdmin || Boolean(p.referentPermissions?.can_view_members_registry) },
      { id: 'blacklist', label: 'Liste Noire', href: '/admin?tab=blacklist', tab: 'blacklist', icon: ShieldAlert, adminBadge: true, isVisible: (p) => p.isAdmin },
      { id: 'presences', label: 'Présences FBA', href: '/admin/presences', icon: ShieldCheck, isVisible: (p) => p.isAdmin || Boolean(p.referentPermissions?.can_view_attendance || p.referentPermissions?.can_validate_attendance) },
    ],
  },
  {
    id: 'terrain',
    label: 'Courses & Événements',
    icon: Trophy,
    items: [
      { id: 'events', label: 'Événements & Courses', href: '/admin/events', icon: Trophy, isVisible: (p) => p.isAdmin || Boolean(p.referentPermissions?.can_manage_track_events) },
      { id: 'resultats', label: 'Résultats', href: '/admin/resultats', icon: Trophy, isVisible: (p) => p.isAdmin || Boolean(p.referentPermissions?.can_manage_race_results || p.referentPermissions?.can_edit_race_rules) },
      { id: 'tracks', label: 'Pistes', href: '/admin?tab=tracks', tab: 'tracks', icon: Flag, isVisible: (p) => p.isAdmin || Boolean(p.referentPermissions?.can_open_close_tracks) },
      { id: 'cadenas', label: 'Code Cadenas', href: '/admin?tab=cadenas', tab: 'cadenas', icon: Key, adminBadge: true, isVisible: (p) => p.isAdmin },
      { id: 'event-params', label: 'Paramètres', href: '/admin?tab=event-params', tab: 'event-params', icon: Settings, adminBadge: true, isVisible: (p) => p.isAdmin },
    ],
  },
  {
    id: 'achats',
    label: 'Achats',
    icon: Receipt,
    items: [
      { id: 'achats', label: 'Achats & Remboursements', href: '/admin/achats', icon: Receipt, isVisible: () => true },
    ],
  },
  {
    id: 'finances',
    label: 'Finances',
    icon: Scale,
    items: [
      {
        id: 'comptabilite',
        label: 'Comptabilité ASBL',
        href: '/admin/comptabilite',
        icon: Scale,
        isVisible: (p) =>
          p.isAdmin ||
          Boolean(p.referentPermissions?.can_pos_bar || p.referentPermissions?.can_manage_bar),
      },
      { id: 'treasury', label: 'Tarifs du club', href: '/admin?tab=treasury', tab: 'treasury', icon: Coins, isVisible: (p) => p.isAdmin },
    ],
  },
  {
    id: 'buvette',
    label: 'Buvette',
    icon: Coffee,
    items: [
      { id: 'buvette', label: 'Buvette & Stocks', href: '/admin/buvette', icon: Coffee, isVisible: (p) => p.isAdmin },
    ],
  },
  {
    id: 'comms',
    label: 'Com & Contenus',
    icon: Radio,
    items: [
      { id: 'communications', label: 'Brief Pit-Lane', href: '/admin?tab=communications', tab: 'communications', icon: Radio, isVisible: (p) => p.isAdmin || Boolean(p.referentPermissions?.can_manage_pit_lane) },
      { id: 'emails', label: 'Mails modèles', href: '/admin?tab=emails', tab: 'emails', icon: Mail, isVisible: (p) => p.isAdmin },
      { id: 'documents', label: 'Documents', href: '/admin?tab=documents', tab: 'documents', icon: FileText, isVisible: (p) => p.isAdmin },
      { id: 'feedback', label: 'Idées & Signalements', href: '/admin?tab=feedback', tab: 'feedback', icon: Lightbulb, isVisible: (p) => p.isAdmin || Boolean(p.referentPermissions?.can_view_feedback) },
    ],
  },
  {
    id: 'governance',
    label: 'Gouvernance',
    icon: Landmark,
    items: [
      { id: 'asbl', label: 'Vie ASBL & AG', href: '/admin/asbl', icon: Landmark, isVisible: (p) => p.isAdmin },
      { id: 'rgpd', label: 'RGPD & APD', href: '/admin/rgpd', icon: Lock, isVisible: (p) => p.isAdmin },
      { id: 'permissions', label: 'Permissions & Simulateur', href: '/admin?tab=permissions', tab: 'permissions', icon: Ghost, isVisible: (p) => p.isAdmin },
      { id: 'settings', label: 'Paramètres', href: '/admin?tab=settings', tab: 'settings', icon: Settings, isVisible: (p) => p.isAdmin },
    ],
  },
];

const TAB_FALLBACK_ORDER: AdminTabKey[] = [
  'members', 'tracks', 'event-params', 'communications', 'feedback', 'blacklist',
  'treasury', 'emails', 'documents', 'permissions', 'cadenas', 'settings',
];

export function isAdminTabKey(value: string | null): value is AdminTabKey {
  return Boolean(value && TAB_FALLBACK_ORDER.includes(value as AdminTabKey));
}

export function isAdminTabAllowed(tab: AdminTabKey, permissions: AdminNavPermissionState): boolean {
  if (permissions.isAdmin) return true;
  for (const theme of ADMIN_THEMES) {
    const match = theme.items.find((item) => item.tab === tab);
    if (match) return match.isVisible(permissions);
  }
  return false;
}

export function getFirstAllowedAdminTab(permissions: AdminNavPermissionState): AdminTabKey | null {
  for (const tab of TAB_FALLBACK_ORDER) {
    if (isAdminTabAllowed(tab, permissions)) return tab;
  }
  return null;
}

export function getVisibleAdminThemes(permissions: AdminNavPermissionState) {
  return ADMIN_THEMES.map((theme) => ({
    ...theme,
    visibleItems: theme.items.filter((item) => item.isVisible(permissions)),
  })).filter((theme) => theme.visibleItems.length > 0);
}

export function isNavItemActive(item: AdminNavItem, pathname: string, activeTab: AdminTabKey | null): boolean {
  if (item.tab) return pathname === '/admin' && activeTab === item.tab;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}
