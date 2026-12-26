'use client';

import React, { Suspense, useEffect, useState, useCallback, useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Shield, RefreshCw } from 'lucide-react';
import {
  getMembersList,
  updatePaymentStatus,
  getClubConfig,
  updateLockCode,
} from '@/modules/admin/actions';
import { updateMemberRoleAndPermissions } from '@/modules/admin/referent-actions';
import { createClient } from '@/lib/supabase/client';
import { usePermissions } from '@/modules/admin/hooks/usePermissions';
import { useSimulation } from '@/modules/admin/contexts/SimulationContext';
import { useAuth } from '@/hooks/useAuth';
import { dispatchAdminAlertsChanged } from '@/hooks/useAdminAlerts';
import AdminUnlockGate from '@/modules/admin/components/AdminUnlockGate';
import AdminTabRouter from '@/modules/admin/components/AdminTabRouter';
import {
  getFirstAllowedAdminTab,
  isAdminTabAllowed,
  isAdminTabKey,
  type AdminTabKey,
} from '@/components/admin/admin-nav.config';
import type { MemberProfile, UserRole, ModulePermissionsMap } from '@/types/models';

function AdminPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user: currentUser, profile: userProfile } = useAuth();
  const { simulatedProfile, setSimulatedProfile } = useSimulation();
  const supabase = createClient();

  const [isAdminUnlocked, setIsAdminUnlocked] = useState(false);
  const [adminPass, setAdminPass] = useState('');
  const [passError, setPassError] = useState('');
  const [members, setMembers] = useState<MemberProfile[]>([]);
  const [lockCode, setLockCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [updateMsg, setUpdateMsg] = useState('');
  const [configMsg, setConfigMsg] = useState('');
  const [expandedMemberId, setExpandedMemberId] = useState<string | null>(null);
  const [savingPerms, setSavingPerms] = useState<string | null>(null);

  const activeProfile = simulatedProfile || userProfile;
  const permissions = usePermissions(
    simulatedProfile ? { email: simulatedProfile.email } : currentUser,
    activeProfile
  );

  const permState = useMemo(
    () => ({
      isAdmin: permissions.isAdmin,
      isSuperAdmin: permissions.isSuperAdmin,
      referentPermissions: permissions.referentPermissions,
    }),
    [permissions.isAdmin, permissions.isSuperAdmin, permissions.referentPermissions]
  );

  const rawTab = searchParams.get('tab');
  const firstAllowedTab = getFirstAllowedAdminTab(permState);
  const activeTab: AdminTabKey | null =
    isAdminTabKey(rawTab) && isAdminTabAllowed(rawTab, permState)
      ? rawTab
      : firstAllowedTab;

  const navigateToTab = useCallback(
    (tab: AdminTabKey) => {
      router.replace(`/admin?tab=${tab}`, { scroll: false });
    },
    [router]
  );

  // Repli automatique si ?tab= est absent ou non autorisé pour le rôle courant
  useEffect(() => {
    if (!firstAllowedTab) return;
    if (!isAdminTabKey(rawTab) || !isAdminTabAllowed(rawTab, permState)) {
      router.replace(`/admin?tab=${firstAllowedTab}`, { scroll: false });
    }
  }, [rawTab, firstAllowedTab, permState, router]);

  const fetchAdminData = useCallback(async () => {
    setLoading(true);
    const { data: membersData, error: membersErr } = await getMembersList();
    if (membersErr) {
      setUpdateMsg(`Erreur pilotes : ${membersErr}`);
      setTimeout(() => setUpdateMsg(''), 5000);
    } else {
      setMembers(membersData || []);
    }
    const { data: configData } = await getClubConfig();
    if (configData) setLockCode(configData.lock_code);
    setLoading(false);
  }, []);

  useEffect(() => {
    if (currentUser && (permissions.isAdmin || permissions.hasAnyAdminAccess)) {
      setIsAdminUnlocked(true);
      fetchAdminData();
    }
  }, [currentUser, permissions.isAdmin, permissions.hasAnyAdminAccess, fetchAdminData]);

  const showNotice = (msg: string, ms = 3500) => {
    setUpdateMsg(msg);
    setTimeout(() => setUpdateMsg(''), ms);
  };

  const handleAdminAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassError('');
    if (!currentUser?.email) return setPassError('Vous devez être connecté à votre compte membre.');
    const { error } = await supabase.auth.signInWithPassword({ email: currentUser.email, password: adminPass });
    if (error) return setPassError(`Erreur d'authentification : ${error.message}`);
    setIsAdminUnlocked(true);
    fetchAdminData();
  };

  const handleUpdateStatus = async (memberId: string, currentStatus: string) => {
    if (simulatedProfile) return showNotice('Simulation active : modification de cotisation bloquée.', 4000);
    if (!permissions.can('members', 'edit')) return;
    const nextStatus: 'pending' | 'paid' | 'expired' =
      currentStatus === 'paid' ? 'expired' : currentStatus === 'expired' ? 'pending' : 'paid';
    const { data, error } = await updatePaymentStatus(memberId, nextStatus);
    if (!error && data) {
      setMembers((prev) => prev.map((m) => (m.id === memberId ? { ...m, payment_status: nextStatus } : m)));
      dispatchAdminAlertsChanged();
      showNotice('Statut de cotisation mis à jour.', 3000);
    } else if (error) {
      showNotice(`Erreur : ${error}`, 4000);
    }
  };

  const handleSaveLockCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (simulatedProfile) return setConfigMsg('Simulation active : modification du code cadenas bloquée.');
    if (!permissions.can('config', 'edit')) return;
    setConfigMsg('');
    const { success, error } = await updateLockCode(lockCode);
    setConfigMsg(success ? 'Code cadenas mis à jour avec succès.' : `Erreur : ${error}`);
    if (success) setTimeout(() => setConfigMsg(''), 3000);
  };

  const handleRoleChange = async (memberId: string, nextRole: UserRole, currentPermissions: ModulePermissionsMap | null | undefined) => {
    if (simulatedProfile) return showNotice('Simulation active : modification de rôle bloquée.', 4000);
    if (!permissions.isSuperAdmin) return;
    const finalPermissions: ModulePermissionsMap = nextRole === 'admin' ? (currentPermissions || {}) : {};
    const { success, error } = await updateMemberRoleAndPermissions(memberId, nextRole, finalPermissions);
    if (!success) return alert(`Erreur : ${error}`);
    setMembers((prev) => prev.map((m) => (m.id === memberId ? { ...m, role: nextRole, permissions: finalPermissions } : m)));
    if (nextRole !== 'admin' && expandedMemberId === memberId) setExpandedMemberId(null);
    showNotice('Rôle du membre mis à jour.', 3000);
  };

  const handleSavePermissions = async (memberId: string, role: string, newPerms: Record<string, string[]>) => {
    if (simulatedProfile) return showNotice('Simulation active : modification de permissions bloquée.', 4000);
    if (!permissions.isSuperAdmin) return;
    setSavingPerms(memberId);
    const { success, error } = await updateMemberRoleAndPermissions(memberId, role as UserRole, newPerms);
    setSavingPerms(null);
    if (!success) return alert(`Erreur de sauvegarde : ${error}`);
    setMembers((prev) => prev.map((m) => (m.id === memberId ? { ...m, permissions: newPerms } : m)));
    showNotice("Permissions de l'administrateur mises à jour.", 3000);
  };

  if (!isAdminUnlocked) {
    return (
      <AdminUnlockGate
        adminPass={adminPass}
        passError={passError}
        onPassChange={setAdminPass}
        onSubmit={handleAdminAuth}
      />
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-6 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#353535] pb-4">
        <div>
          <div className="flex items-center gap-2">
            <Shield className="w-6 h-6 text-primary" />
            <h1 className="font-anybody font-black text-2xl md:text-3xl uppercase tracking-tight sport-skew text-white">
              Administration <span className="text-primary">SBC</span>
            </h1>
          </div>
          <p className="text-xs text-foreground/50 font-mono mt-1">
            Gestion du club, cotisations, permissions et sécurité
          </p>
        </div>

        <button
          onClick={fetchAdminData}
          disabled={loading}
          className="self-start sm:self-auto h-9 px-3 bg-surface hover:bg-surface-high border border-[#353535] rounded text-foreground/60 hover:text-white cursor-pointer transition-colors disabled:opacity-40 flex items-center gap-1.5 text-xs font-mono"
          title="Actualiser les données"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Actualiser</span>
        </button>
      </div>

      {updateMsg && (
        <div className="p-3 rounded bg-primary/10 border border-primary/30 text-primary text-xs font-mono animate-fade-in flex items-center justify-between">
          <span>{updateMsg}</span>
          <button onClick={() => setUpdateMsg('')} className="text-foreground/40 hover:text-white cursor-pointer">×</button>
        </div>
      )}

      {activeTab && (
        <AdminTabRouter
          activeTab={activeTab}
          members={members}
          currentUserId={currentUser?.id}
          currentUserProfile={userProfile}
          simulatedProfile={simulatedProfile}
          isAdmin={permissions.isAdmin}
          isSuperAdmin={permissions.isSuperAdmin}
          canEditMembers={permissions.can('members', 'edit')}
          canEditNews={permissions.can('news', 'edit')}
          canEditConfig={permissions.can('config', 'edit')}
          expandedMemberId={expandedMemberId}
          savingPerms={savingPerms}
          lockCode={lockCode}
          configMsg={configMsg}
          onRoleChange={handleRoleChange}
          onUpdateStatus={handleUpdateStatus}
          onSavePermissions={handleSavePermissions}
          onToggleExpandedMember={setExpandedMemberId}
          onNavigateToTab={navigateToTab}
          onRefreshMembers={fetchAdminData}
          onSetSimulatedProfile={setSimulatedProfile}
          onLockCodeChange={setLockCode}
          onSaveLockCode={handleSaveLockCode}
        />
      )}
    </div>
  );
}

export default function AdminPage() {
  return (
    <Suspense fallback={<div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 text-xs font-mono text-foreground/50">Chargement...</div>}>
      <AdminPageContent />
    </Suspense>
  );
}
