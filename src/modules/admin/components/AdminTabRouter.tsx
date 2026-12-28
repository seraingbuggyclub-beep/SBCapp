'use client';

import React from 'react';
import type { AdminTabKey } from '@/components/admin/admin-nav.config';
import type { MemberProfile, UserRole, ModulePermissionsMap } from '@/types/models';
import MembersManagementTab from '@/modules/admin/components/MembersManagementTab';
import BlacklistTab from '@/modules/admin/components/BlacklistTab';
import PermissionsTab from '@/modules/admin/components/PermissionsTab';
import AccessCodeTab from '@/modules/admin/components/AccessCodeTab';
import CommunicationsTab from '@/modules/admin/components/CommunicationsTab';
import AdminTracksTab from '@/modules/tracks/components/AdminTracksTab';
import EventParamsTab from '@/modules/events/components/EventParamsTab';
import TreasuryTab from '@/modules/admin/components/TreasuryTab';
import AdminFeedbackTab from '@/modules/feedback/components/AdminFeedbackTab';
import EmailTemplatesTab from '@/modules/emails/components/EmailTemplatesTab';
import AdminDocumentsTab from '@/modules/documents/components/AdminDocumentsTab';
import ClubSettingsTab from '@/modules/admin/components/ClubSettingsTab';

interface AdminTabRouterProps {
  activeTab: AdminTabKey;
  members: MemberProfile[];
  currentUserId?: string;
  currentUserProfile?: MemberProfile | null;
  simulatedProfile: MemberProfile | null;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  canEditMembers: boolean;
  canEditNews: boolean;
  canEditConfig: boolean;
  expandedMemberId: string | null;
  savingPerms: string | null;
  lockCode: string;
  configMsg: string;
  onRoleChange: (memberId: string, nextRole: UserRole, currentPermissions: ModulePermissionsMap | null | undefined) => void;
  onUpdateStatus: (memberId: string, currentStatus: string) => void;
  onSavePermissions: (memberId: string, role: string, newPerms: Record<string, string[]>) => void;
  onToggleExpandedMember: (id: string | null) => void;
  onNavigateToTab: (tab: AdminTabKey) => void;
  onRefreshMembers: () => void;
  onSetSimulatedProfile: (profile: MemberProfile | null) => void;
  onLockCodeChange: (code: string) => void;
  onSaveLockCode: (e: React.FormEvent) => void;
}

export default function AdminTabRouter({
  activeTab,
  members,
  currentUserId,
  currentUserProfile,
  simulatedProfile,
  isAdmin,
  isSuperAdmin,
  canEditMembers,
  canEditNews,
  canEditConfig,
  expandedMemberId,
  savingPerms,
  lockCode,
  configMsg,
  onRoleChange,
  onUpdateStatus,
  onSavePermissions,
  onToggleExpandedMember,
  onNavigateToTab,
  onRefreshMembers,
  onSetSimulatedProfile,
  onLockCodeChange,
  onSaveLockCode,
}: AdminTabRouterProps) {
  const isSimulated = Boolean(simulatedProfile);

  switch (activeTab) {
    case 'members':
      return (
        <MembersManagementTab
          members={members}
          currentUserId={currentUserId}
          isSuperAdmin={isSuperAdmin}
          canEditMembers={canEditMembers}
          expandedMemberId={expandedMemberId}
          savingPerms={savingPerms}
          onRoleChange={onRoleChange}
          onUpdateStatus={onUpdateStatus}
          onSavePermissions={onSavePermissions}
          onToggleExpandedMember={onToggleExpandedMember}
          onNavigateToBlacklist={() => onNavigateToTab('blacklist')}
          onRefreshMembers={onRefreshMembers}
        />
      );
    case 'blacklist':
      return <BlacklistTab />;
    case 'treasury':
      return <TreasuryTab canEdit={isAdmin} isSimulated={isSimulated} />;
    case 'tracks':
      return <AdminTracksTab canEdit={isAdmin} isSimulated={isSimulated} />;
    case 'event-params':
      return <EventParamsTab />;
    case 'communications':
      return (
        <CommunicationsTab
          canEdit={canEditNews || isAdmin}
          isSimulated={isSimulated}
          members={members}
        />
      );
    case 'emails':
      return <EmailTemplatesTab members={members} canEdit={isAdmin} />;
    case 'documents':
      return <AdminDocumentsTab />;
    case 'feedback':
      return <AdminFeedbackTab />;
    case 'permissions':
      return (
        <PermissionsTab
          simulatedProfile={simulatedProfile}
          currentUserProfile={currentUserProfile}
          isSuperAdmin={isSuperAdmin}
          onSetSimulatedProfile={onSetSimulatedProfile}
        />
      );
    case 'cadenas':
      return (
        <AccessCodeTab
          lockCode={lockCode}
          configMsg={configMsg}
          canEditConfig={canEditConfig}
          isSimulated={isSimulated}
          onLockCodeChange={onLockCodeChange}
          onSaveLockCode={onSaveLockCode}
        />
      );
    case 'settings':
      return <ClubSettingsTab canEdit={isAdmin} isSimulated={isSimulated} />;
    default:
      return null;
  }
}
