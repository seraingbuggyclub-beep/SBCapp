'use client';

import React, { useState, useMemo } from 'react';
import {
  Users,
  Eye,
  Settings,
  X,
  MapPin,
  Calendar,
  Hash,
  Phone,
  FileText,
  Search,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Shield,
  QrCode,
  Maximize2,
  ShieldAlert,
  Ban,
  RefreshCw,
  Coffee,
  Printer,
  Receipt,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { MemberProfile, UserRole, ModulePermissionsMap, MembershipPaymentItem, getErrorMessage } from '@/types/models';
import { PermissionsMatrix } from './PermissionsMatrix';
import { getMemberQrPayload, getMemberQrTheme } from '@/modules/members/utils/qrcode';
import { blacklistAndRevokeMember } from '../blacklist-actions';
import { syncAllMembersFbaLicenses, syncMyFbaLicense } from '@/modules/members/fba-sync';
import { updateMemberBuvetteStatus } from '../buvette-status-actions';
import BlacklistReasonSelector, {
  getSavedRejectionMessage,
  saveRejectionMessage,
} from './BlacklistReasonSelector';
import QrCodeModal from '@/modules/members/components/QrCodeModal';
import ModalPortal from '@/components/ui/ModalPortal';
import ReferentPermissionsModal from './ReferentPermissionsModal';
import MemberKeysManager from './MemberKeysManager';
import MemberFamilyInfoBlock from './MemberFamilyInfoBlock';
import MembersPrintModal from './MembersPrintModal';
import MembersKpiStrip from './MembersKpiStrip';
import PilotMobileCard from './PilotMobileCard';
import ValidatePilotPaymentModal from './ValidatePilotPaymentModal';
import PilotTreasuryActions from './PilotTreasuryActions';
import { TreasuryFbaPendingBanner, FbaAlertPilotItem } from './TreasuryFbaAlertBadge';
import NewMembersAlertBanner from './NewMembersAlertBanner';
import MemberFbaCell from './MemberFbaCell';
import { getPilotPaymentsByMemberMap } from '../pilot-payment-actions';
import { getReferentSeasonConfirmations } from '../season-actions';
import { getMembersComplianceMap, MemberComplianceEntry } from '../compliance-actions';
import SeasonAlertsBanner from './SeasonAlertsBanner';
import ReferentSeasonActions from './ReferentSeasonActions';
import MemberComplianceBadges from './MemberComplianceBadges';
import MandatoryDocumentsModal from '@/modules/documents/components/MandatoryDocumentsModal';
import {
  ReferentSeasonConfirmationStatus,
  resolveMemberSeasonStatus,
} from '@/modules/members/utils/membership-season';
import { getLatestFbaSyncRunAdmin } from '@/modules/members/fba/fba-ack-actions';
import { FBA_STATUS_LABELS, FbaSyncRunSummary, isFbaAlertStatus } from '@/modules/members/fba/fba-schemas';
import { isVisitorRole } from '@/modules/members/fba/fba-matcher';
import { isSimulatorTestAccount } from '@/modules/members/utils/test-accounts';
import { formatBelgianPhone, formatDate } from '@/lib/utils/formatters';

interface MembersManagementTabProps {
  members: MemberProfile[];
  currentUserId?: string;
  isSuperAdmin: boolean;
  canEditMembers: boolean;
  expandedMemberId: string | null;
  savingPerms: string | null;
  onRoleChange: (memberId: string, nextRole: UserRole, currentPermissions: ModulePermissionsMap | null | undefined) => void;
  onUpdateStatus: (memberId: string, currentStatus: string) => void;
  onSavePermissions: (memberId: string, role: string, newPerms: Record<string, string[]>) => void;
  onToggleExpandedMember: (memberId: string | null) => void;
  onNavigateToBlacklist?: () => void;
  onRefreshMembers?: () => void;
}

export default function MembersManagementTab({
  members,
  currentUserId,
  isSuperAdmin,
  canEditMembers,
  expandedMemberId,
  savingPerms,
  onRoleChange,
  onUpdateStatus,
  onSavePermissions,
  onToggleExpandedMember,
  onNavigateToBlacklist,
  onRefreshMembers,
}: MembersManagementTabProps) {
  const [selectedMember, setSelectedMember] = useState<MemberProfile | null>(null);
  const [qrModalMember, setQrModalMember] = useState<MemberProfile | null>(null);
  const [referentModalMember, setReferentModalMember] = useState<MemberProfile | null>(null);
  const [printModalOpen, setPrintModalOpen] = useState<boolean>(false);
  const [docsPreviewOpen, setDocsPreviewOpen] = useState<boolean>(false);
  const [paymentModalMember, setPaymentModalMember] = useState<MemberProfile | null>(null);
  const [kpiRefreshKey, setKpiRefreshKey] = useState<number>(0);
  const [paymentsByMember, setPaymentsByMember] = useState<Record<string, MembershipPaymentItem>>({});
  const [fbaPendingCount, setFbaPendingCount] = useState<number>(0);
  const [fbaPendingUserIds, setFbaPendingUserIds] = useState<string[]>([]);
  const [lastFbaSyncRun, setLastFbaSyncRun] = useState<FbaSyncRunSummary | null>(null);

  const currentYear = new Date().getFullYear();
  const [referentConfirmations, setReferentConfirmations] = useState<
    Record<string, ReferentSeasonConfirmationStatus>
  >({});
  const [complianceByMember, setComplianceByMember] = useState<
    Record<string, MemberComplianceEntry>
  >({});
  const [hasPublishedRoi, setHasPublishedRoi] = useState(false);
  const [hasPublishedCharte, setHasPublishedCharte] = useState(false);

  React.useEffect(() => {
    let active = true;
    Promise.all([
      getPilotPaymentsByMemberMap(),
      getLatestFbaSyncRunAdmin(),
      getReferentSeasonConfirmations(currentYear),
      getMembersComplianceMap(),
    ]).then(([res, syncRun, refConfirmations, complianceRes]) => {
      if (!active) return;
      setPaymentsByMember(res.byMember);
      setFbaPendingCount(res.fbaPendingCount);
      setFbaPendingUserIds(res.fbaPendingUserIds);
      setLastFbaSyncRun(syncRun);
      setReferentConfirmations(refConfirmations);
      setComplianceByMember(complianceRes.byMember);
      setHasPublishedRoi(complianceRes.hasPublishedRoi);
      setHasPublishedCharte(complianceRes.hasPublishedCharte);
    });
    return () => { active = false; };
  }, [kpiRefreshKey, members.length, currentYear]);

  const realMembers = useMemo(
    () => members.filter((m) => !isSimulatorTestAccount(m)),
    [members]
  );

  const seasonAlerts = useMemo(() => {
    const unpaidAdmins: MemberProfile[] = [];
    const pendingReferents: MemberProfile[] = [];

    for (const m of realMembers) {
      const s = resolveMemberSeasonStatus(
        m,
        paymentsByMember[m.id],
        currentYear,
        referentConfirmations[m.id]
      );
      if (s.needsAdminRegularizationReminder) unpaidAdmins.push(m);
      if (s.needsReferentConfirmation) pendingReferents.push(m);
    }

    return { unpaidAdmins, pendingReferents };
  }, [realMembers, paymentsByMember, referentConfirmations, currentYear]);

  const fbaAlertSummary = useMemo(() => {
    let missingCount = 0;
    let mismatchCount = 0;
    const pendingSet = new Set(fbaPendingUserIds);
    const pilots: FbaAlertPilotItem[] = [];

    for (const m of realMembers) {
      if (isVisitorRole(m.role)) continue;
      const fullName = `${m.first_name || ''} ${m.last_name || ''}`.trim() || m.email || 'Pilote';
      const status = m.fba_verification_status;
      if (status === 'missing_from_registry') {
        missingCount += 1;
        pilots.push({ id: m.id, fullName, reason: 'Disparue', severity: 'missing' });
      } else if (isFbaAlertStatus(status)) {
        mismatchCount += 1;
        pilots.push({ id: m.id, fullName, reason: FBA_STATUS_LABELS[status], severity: 'warning' });
      } else if (pendingSet.has(m.id)) {
        pilots.push({ id: m.id, fullName, reason: 'Paiement à contrôler', severity: 'warning' });
      }
    }

    return { missingCount, mismatchCount, pilots };
  }, [realMembers, fbaPendingUserIds]);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [roleFilter, setRoleFilter] = useState<string>('all');

  // Modale de révocation et mise sur liste noire
  const [blacklistModalMember, setBlacklistModalMember] = useState<MemberProfile | null>(null);
  const [internalReason, setInternalReason] = useState<string>('');
  const [rejectionMessage, setRejectionMessage] = useState<string>(
    "Votre demande d'inscription n'a pas été retenue par l'Organe d'Administration du Seraing Buggy Club (ASBL), conformément aux statuts du club."
  );
  const [revoking, setRevoking] = useState<boolean>(false);
  const [actionError, setActionError] = useState<string>('');
  const [actionSuccess, setActionSuccess] = useState<string>('');

  const [syncingAllFba, setSyncingAllFba] = useState<boolean>(false);
  const [syncingMemberId, setSyncingMemberId] = useState<string | null>(null);
  const [buvetteLoadingId, setBuvetteLoadingId] = useState<string | null>(null);

  const handleBuvetteStatusChange = async (memberId: string, nextStatus: 'active' | 'suspended') => {
    setBuvetteLoadingId(memberId);
    setActionError('');
    setActionSuccess('');
    const res = await updateMemberBuvetteStatus(memberId, nextStatus);
    setBuvetteLoadingId(null);
    if (!res.success) {
      setActionError(res.error || 'Erreur mise à jour buvette.');
      return;
    }
    setActionSuccess(nextStatus === 'active' ? 'Accès Buvette activé.' : 'Accès Buvette suspendu.');
    if (onRefreshMembers) onRefreshMembers();
    setTimeout(() => setActionSuccess(''), 3500);
  };

  const handleSyncAllFba = async () => {
    setSyncingAllFba(true);
    setActionError('');
    setActionSuccess('');

    try {
      const res = await syncAllMembersFbaLicenses();
      if (!res.success) {
        setActionError(res.error || 'Erreur lors de la synchronisation globale FBA');
      } else {
        setActionSuccess(res.message || `${res.updatedCount} licences FBA synchronisées.`);
        setKpiRefreshKey((k) => k + 1);
        if (onRefreshMembers) {
          onRefreshMembers();
        }
        setTimeout(() => setActionSuccess(''), 5000);
      }
    } catch (err: unknown) {
      setActionError(getErrorMessage(err));
    } finally {
      setSyncingAllFba(false);
    }
  };

  const handleSyncMemberFba = async (memberId: string) => {
    setSyncingMemberId(memberId);
    setActionError('');
    setActionSuccess('');

    try {
      const res = await syncMyFbaLicense(memberId);
      if (!res.success) {
        setActionError(res.error || 'Affiliation FBA introuvable pour ce membre.');
      } else {
        setActionSuccess(res.message || 'Licence FBA synchronisée avec succès !');
        setKpiRefreshKey((k) => k + 1);
        if (onRefreshMembers) {
          onRefreshMembers();
        }
        setTimeout(() => setActionSuccess(''), 5000);
      }
    } catch (err: unknown) {
      setActionError(getErrorMessage(err));
    } finally {
      setSyncingMemberId(null);
    }
  };

  const filteredMembers = useMemo(() => {
    return realMembers.filter((m) => {
      const q = searchQuery.toLowerCase();
      const matchName = `${m.first_name || ''} ${m.last_name || ''}`.toLowerCase().includes(q);
      const matchEmail = (m.email || '').toLowerCase().includes(q);
      const matchLicense = (m.license_number || '').toLowerCase().includes(q);
      const matchSearch = matchName || matchEmail || matchLicense;

      if (!matchSearch) return false;
      if (roleFilter === 'all') return true;
      if (roleFilter === 'pending_validation') {
        const needsCotisation =
          (m.role !== 'visitor' && m.role !== 'daily_member') ||
          m.membership_choice === 'annual';
        return m.buvette_status === 'pending' || (needsCotisation && m.payment_status === 'pending');
      }
      return m.role === roleFilter;
    });
  }, [realMembers, searchQuery, roleFilter]);

  const getRoleBadgeClass = (role?: string) => {
    switch (role) {
      case 'admin':
        return 'bg-primary/20 text-primary border-primary/40';
      case 'referent':
        return 'bg-cyan-500/20 text-cyan-400 border-cyan-500/40';
      case 'member':
        return 'bg-blue-500/20 text-blue-400 border-blue-500/30';
      case 'daily_member':
        return 'bg-purple-500/20 text-purple-400 border-purple-500/30';
      default:
        return 'bg-surface text-foreground/50 border-[#353535]';
    }
  };

  const getRoleLabel = (role?: string) => {
    switch (role) {
      case 'admin':
        return 'Admin';
      case 'referent':
        return 'Référent';
      case 'member':
        return 'Membre';
      case 'daily_member':
        return '1 Jour';
      default:
        return 'Visiteur';
    }
  };

  const formatLicenseBadge = (license?: string | null) => {
    if (!license) return '';
    const trimmed = license.trim();
    const upper = trimmed.toUpperCase();
    if (upper === 'FBA-VISITOR') return 'SBC-VISITOR';
    if (upper === 'FBA-MEMBER') return 'SBC-MEMBER';
    if (upper === 'FBA-DAILY') return 'SBC-DAILY';
    if (upper === 'FBA-ADMIN-SEC' || upper === 'FBA-REFERENT') return 'SBC-REFERENT';
    if (upper.startsWith('FBA-')) return `SBC-${trimmed.substring(4)}`;
    return license;
  };

  const handleOpenBlacklistModal = (member: MemberProfile) => {
    setBlacklistModalMember(member);
    setInternalReason('');
    setRejectionMessage(getSavedRejectionMessage());
    setActionError('');
    setActionSuccess('');
  };

  const handleConfirmBlacklist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!blacklistModalMember) return;
    if (!internalReason.trim()) {
      setActionError('Veuillez sélectionner ou préciser au moins un motif interne de blocage.');
      return;
    }

    setRevoking(true);
    setActionError('');
    setActionSuccess('');

    try {
      saveRejectionMessage(rejectionMessage);
      const { success, error } = await blacklistAndRevokeMember(
        blacklistModalMember.id,
        internalReason,
        rejectionMessage
      );

      if (!success || error) throw new Error(error || 'Erreur lors de la révocation.');

      setActionSuccess(`Le membre ${blacklistModalMember.first_name} ${blacklistModalMember.last_name} a été révoqué et ajouté à la liste noire.`);
      setBlacklistModalMember(null);
      if (selectedMember?.id === blacklistModalMember.id) {
        setSelectedMember(null);
      }
      onUpdateStatus(blacklistModalMember.id, 'expired');
      if (onRefreshMembers) {
        onRefreshMembers();
      }
      setTimeout(() => setActionSuccess(''), 4000);
    } catch (err: unknown) {
      setActionError(getErrorMessage(err));
    } finally {
      setRevoking(false);
    }
  };

  return (
    <div className="space-y-6">
      <NewMembersAlertBanner />
      <SeasonAlertsBanner
        seasonYear={currentYear}
        unpaidAdmins={seasonAlerts.unpaidAdmins}
        pendingReferents={seasonAlerts.pendingReferents}
        onSelectMemberName={(name) => {
          setRoleFilter('all');
          setSearchQuery(name);
        }}
      />
      <TreasuryFbaPendingBanner
        count={fbaPendingCount}
        missingCount={fbaAlertSummary.missingCount}
        mismatchCount={fbaAlertSummary.mismatchCount}
        alertPilots={fbaAlertSummary.pilots}
        onSelectPilot={(pilotName) => {
          setRoleFilter('all');
          setSearchQuery(pilotName);
        }}
        lastSyncRun={lastFbaSyncRun}
      />
      <MembersKpiStrip refreshKey={kpiRefreshKey} />

      {/* Alertes d'action */}
      {actionSuccess && (
        <div className="p-3 rounded bg-success/15 border border-success/30 text-success text-xs font-mono flex items-center gap-2 animate-fade-in">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{actionSuccess}</span>
        </div>
      )}
      {actionError && (
        <div className="p-3 rounded bg-secondary/15 border border-secondary/30 text-secondary text-xs font-mono flex items-center gap-2 animate-fade-in">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {/* Barre de Recherche et Filtres */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-surface-dim p-4 rounded-lg border border-[#353535]">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-foreground/40 absolute left-3 top-1/2 -translate-y-1/2" />
          <input spellCheck={false}
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Rechercher nom, email, licence..."
            className="w-full bg-background border border-[#353535] rounded pl-9 pr-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-primary"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto justify-between sm:justify-end">
          {canEditMembers && (
            <button
              onClick={handleSyncAllFba}
              disabled={syncingAllFba}
              className="px-3 py-1.5 rounded bg-primary/15 hover:bg-primary/25 border border-primary/40 text-primary font-mono text-[11px] font-bold uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              title="Interroger le registre officiel fba-rc.be pour synchroniser tous les numéros de licence des membres"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingAllFba ? 'animate-spin' : ''}`} />
              <span>{syncingAllFba ? 'Synchro en cours...' : 'Synchro FBA Globale'}</span>
            </button>
          )}

          {canEditMembers && (
            <button
              type="button"
              onClick={() => setPrintModalOpen(true)}
              className="px-3 py-1.5 rounded bg-surface hover:bg-surface-high border border-[#353535] hover:border-primary text-white font-mono text-[11px] font-bold uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer"
              title="Exporter la liste des membres en ordre au format PDF A4 (RGPD)"
            >
              <Printer className="w-3.5 h-3.5 text-primary" />
              <span>Export PDF Membres</span>
            </button>
          )}

          {canEditMembers && (
            <button
              type="button"
              onClick={() => setDocsPreviewOpen(true)}
              className="px-3 py-1.5 rounded bg-surface hover:bg-surface-high border border-[#353535] hover:border-primary text-white font-mono text-[11px] font-bold uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer"
              title="Prévisualiser la modale bloquante ROI / Charte (sans compteur ni validation)"
            >
              <Eye className="w-3.5 h-3.5 text-primary" />
              <span>Aperçu modale ROI / Charte</span>
            </button>
          )}

          {onNavigateToBlacklist && canEditMembers && (
            <button
              onClick={onNavigateToBlacklist}
              className="px-3 py-1.5 rounded bg-secondary/15 hover:bg-secondary/25 border border-secondary/40 text-secondary font-anybody font-bold uppercase text-[11px] tracking-wider transition-all sport-skew flex items-center gap-1.5 cursor-pointer"
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              <span className="transform skew-x-8">Liste Noire</span>
            </button>
          )}

          <div className="flex items-center gap-1.5 text-xs font-mono">
            <span className="text-foreground/50 text-[11px]">Rôle :</span>
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="bg-background border border-[#353535] rounded px-2.5 py-1.5 text-white text-xs font-mono focus:outline-none focus:border-primary"
            >
              <option value="all">Tous ({realMembers.length})</option>
              <option value="pending_validation">À valider</option>
              <option value="member">Membres annuels</option>
              <option value="daily_member">One Day</option>
              <option value="visitor">Visiteurs Buvette</option>
              <option value="referent">Référents</option>
              <option value="admin">Admins</option>
            </select>
          </div>

          <span className="text-xs font-mono text-primary font-bold">
            {filteredMembers.length} pilote(s)
          </span>
        </div>
      </div>

      {/* Vue Cartes Empilées (Mobile) */}
      <div className="md:hidden space-y-3">
        {filteredMembers.length === 0 ? (
          <div className="px-4 py-8 text-center text-foreground/40 font-mono text-xs rounded-lg border border-[#353535] bg-surface">
            Aucun membre trouvé pour cette recherche.
          </div>
        ) : (
          filteredMembers.map((member) => (
            <PilotMobileCard
              key={member.id}
              member={member}
              allMembers={members}
              payment={paymentsByMember[member.id]}
              currentYear={currentYear}
              referentConfirmation={referentConfirmations[member.id]}
              compliance={complianceByMember[member.id]}
              hasPublishedRoi={hasPublishedRoi}
              hasPublishedCharte={hasPublishedCharte}
              currentUserId={currentUserId}
              isSuperAdmin={isSuperAdmin}
              canEditMembers={canEditMembers}
              syncingMemberId={syncingMemberId}
              buvetteLoadingId={buvetteLoadingId}
              expandedMemberId={expandedMemberId}
              savingPerms={savingPerms}
              formatLicenseBadge={formatLicenseBadge}
              getRoleLabel={getRoleLabel}
              getRoleBadgeClass={getRoleBadgeClass}
              onSyncFba={handleSyncMemberFba}
              onOpenPaymentModal={setPaymentModalMember}
              onTreasurySuccess={(text) => {
                setActionSuccess(text);
                setKpiRefreshKey((k) => k + 1);
                if (onRefreshMembers) onRefreshMembers();
                setTimeout(() => setActionSuccess(''), 4000);
              }}
              onTreasuryError={(text) => setActionError(text)}
              onBuvetteStatusChange={handleBuvetteStatusChange}
              onRoleChange={onRoleChange}
              onOpenReferentModal={setReferentModalMember}
              onToggleExpandedMember={onToggleExpandedMember}
              onSavePermissions={onSavePermissions}
              onOpenQrModal={setQrModalMember}
              onSelectMember={setSelectedMember}
              onOpenBlacklistModal={handleOpenBlacklistModal}
            />
          ))
        )}
      </div>

      {/* Table des Membres (Desktop) */}
      <div className="hidden md:block overflow-x-auto rounded-lg border border-[#353535]">
        <table className="w-full text-left font-mono text-xs border-collapse">
          <thead>
            <tr className="bg-surface-dim text-foreground/60 border-b border-[#353535]">
              <th className="px-5 py-3.5 font-bold uppercase tracking-wider text-[10px]">Pilote</th>
              <th className="px-5 py-3.5 font-bold uppercase tracking-wider text-[10px]">Licence FBA</th>
              <th className="px-5 py-3.5 font-bold uppercase tracking-wider text-[10px]">Cotisation</th>
              <th className="px-5 py-3.5 font-bold uppercase tracking-wider text-[10px]">Rôle & Accès</th>
              <th className="px-5 py-3.5 font-bold uppercase tracking-wider text-[10px] text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#353535]/50">
            {filteredMembers.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-5 py-8 text-center text-foreground/40 font-mono text-xs">
                  Aucun membre trouvé pour cette recherche.
                </td>
              </tr>
            ) : (
              filteredMembers.map((member) => (
                <React.Fragment key={member.id}>
                  <tr className="hover:bg-surface/50 transition-colors">
                    {/* Infos Membre */}
                    <td className="px-5 py-3.5">
                      <div className="font-bold text-white font-sans text-sm">
                        {member.first_name || 'Non renseigné'} {member.last_name || ''}
                      </div>
                      <div className="text-[11px] text-foreground/45 flex items-center gap-2 mt-0.5 flex-wrap">
                        <span>{member.email}</span>
                        {member.phone && (
                          <>
                            <span>•</span>
                            <span className="whitespace-nowrap">{formatBelgianPhone(member.phone)}</span>
                          </>
                        )}
                      </div>
                      {member.created_at && (
                        <div className="text-[10px] text-foreground/40 mt-0.5">
                          Inscrit le {formatDate(member.created_at)}
                        </div>
                      )}
                      {(member.guardian_name || member.primary_member_id) && (
                        <div className="flex flex-wrap gap-1.5 mt-1">
                          {member.guardian_name && (
                            <span className="px-1.5 py-0.5 rounded bg-primary/10 border border-primary/25 text-primary text-[9px] font-mono">
                              Tuteur : {member.guardian_name}
                            </span>
                          )}
                          {member.primary_member_id && (() => {
                            const primary = members.find((p) => p.id === member.primary_member_id);
                            const primaryName = primary
                              ? `${primary.first_name || ''} ${primary.last_name || ''}`.trim()
                              : 'Compte principal';
                            return (
                              <span className="px-1.5 py-0.5 rounded bg-surface border border-[#353535] text-foreground/75 text-[9px] font-mono">
                                Famille : {primaryName}
                              </span>
                            );
                          })()}
                        </div>
                      )}
                    </td>

                    {/* Licence & Club FBA réel */}
                    <td className="px-5 py-3.5">
                      <MemberFbaCell
                        member={member}
                        canEditMembers={canEditMembers}
                        isSyncing={syncingMemberId === member.id}
                        onSync={handleSyncMemberFba}
                        formatLicenseBadge={formatLicenseBadge}
                      />
                    </td>

                    {/* Statut de Cotisation & Buvette */}
                    <td className="px-5 py-3.5 space-y-1.5">
                      {(() => {
                        const payment = paymentsByMember[member.id];
                        const seasonStatus = resolveMemberSeasonStatus(
                          member,
                          payment,
                          currentYear,
                          referentConfirmations[member.id]
                        );
                        const hasPendingPayment = payment?.status === 'pending';
                        const isMemberOrAnnual = member.membership_choice === 'annual' || member.role === 'member';

                        return (
                          <div className="space-y-1.5">
                            {seasonStatus.isPaidForCurrentYear ? (
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider border bg-success/15 text-success border-success/30">
                                  <CheckCircle2 className="w-3 h-3" />
                                  <span>{seasonStatus.label}</span>
                                </span>
                                {canEditMembers && (
                                  <button
                                    type="button"
                                    onClick={() => setPaymentModalMember(member)}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-surface hover:bg-surface-high border border-[#353535] text-[10px] font-bold text-foreground/70 hover:text-primary cursor-pointer"
                                    title="Créer ou vérifier l'écriture comptable liée (anti-doublon)"
                                  >
                                    <Receipt className="w-2.5 h-2.5" />
                                    <span>Mettre à jour le paiement</span>
                                  </button>
                                )}
                              </div>
                            ) : (
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider border ${
                                    seasonStatus.kind === 'legacy_unverified' || seasonStatus.kind === 'referent_grace'
                                      ? 'bg-amber-500/15 text-amber-300 border-amber-500/35'
                                      : seasonStatus.kind === 'expired' || seasonStatus.kind === 'expired_prev'
                                      ? 'bg-secondary/15 text-secondary border-secondary/30'
                                      : seasonStatus.kind === 'pending'
                                      ? 'bg-yellow-500/15 text-yellow-500 border-yellow-500/30'
                                      : 'bg-surface text-foreground/70 border-[#353535]'
                                  }`}
                                >
                                  {seasonStatus.kind === 'expired' || seasonStatus.kind === 'expired_prev' ? (
                                    <XCircle className="w-3 h-3" />
                                  ) : seasonStatus.kind === 'pending' ||
                                    seasonStatus.kind === 'legacy_unverified' ||
                                    seasonStatus.kind === 'referent_grace' ? (
                                    <AlertTriangle className="w-3 h-3" />
                                  ) : null}
                                  <span>{seasonStatus.label}</span>
                                </span>
                                {canEditMembers && (
                                  <button
                                    type="button"
                                    onClick={() => setPaymentModalMember(member)}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-surface hover:bg-surface-high border border-[#353535] text-[10px] font-bold text-foreground/80 hover:text-primary cursor-pointer"
                                    title={
                                      hasPendingPayment
                                        ? 'Demande soumise via le tunnel de paiement - cliquer pour valider'
                                        : 'Action manuelle : enregistrer un paiement'
                                    }
                                  >
                                    <Receipt className="w-2.5 h-2.5" />
                                    <span>
                                      {hasPendingPayment
                                        ? 'Valider paiement'
                                        : isMemberOrAnnual || member.role === 'admin' || member.role === 'referent'
                                        ? 'Enregistrer paiement'
                                        : 'Passer membre'}
                                    </span>
                                  </button>
                                )}
                              </div>
                            )}

                            {seasonStatus.needsAdminRegularizationReminder && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase border bg-amber-500/15 text-amber-300 border-amber-500/35">
                                <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
                                <span>Cotisation {currentYear} à régulariser</span>
                              </span>
                            )}

                            {seasonStatus.needsReferentConfirmation && (
                              <ReferentSeasonActions
                                member={member}
                                seasonYear={currentYear}
                                canEdit={canEditMembers}
                                onSuccess={(text) => {
                                  setActionSuccess(text);
                                  setKpiRefreshKey((k) => k + 1);
                                  if (onRefreshMembers) onRefreshMembers();
                                  setTimeout(() => setActionSuccess(''), 4000);
                                }}
                                onError={(text) => setActionError(text)}
                              />
                            )}
                          </div>
                        );
                      })()}

                      <PilotTreasuryActions
                        payment={paymentsByMember[member.id]}
                        canEdit={canEditMembers}
                        onSuccess={(text) => {
                          setActionSuccess(text);
                          setKpiRefreshKey((k) => k + 1);
                          if (onRefreshMembers) onRefreshMembers();
                          setTimeout(() => setActionSuccess(''), 4000);
                        }}
                        onError={(text) => setActionError(text)}
                      />

                      <MemberComplianceBadges
                        member={member}
                        compliance={complianceByMember[member.id]}
                        hasPublishedRoi={hasPublishedRoi}
                        hasPublishedCharte={hasPublishedCharte}
                      />
                    </td>

                    {/* Rôle & Switcher de Rôle */}
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-1.5">
                        {canEditMembers ? (
                          <select
                            value={member.role || 'visitor'}
                            disabled={member.id === currentUserId}
                            onChange={(e) => {
                              const nextRole = e.target.value as UserRole;
                              onRoleChange(member.id, nextRole, member.permissions);
                              if (nextRole === 'referent') {
                                setReferentModalMember(member);
                              }
                            }}
                            className={`bg-background border border-[#353535] rounded px-1.5 py-1 text-[10px] text-white focus:outline-none focus:border-primary font-mono cursor-pointer font-bold uppercase tracking-wider ${
                              member.role === 'admin' ? 'text-primary border-primary/20' : member.role === 'referent' ? 'text-cyan-400 border-cyan-500/30' : ''
                            }`}
                          >
                            <option value="visitor">Visiteur</option>
                            <option value="member">Membre</option>
                            <option value="daily_member">1 Jour</option>
                            <option value="referent">Référent</option>
                            <option value="admin">Admin</option>
                          </select>
                        ) : (
                          <span
                            className={`inline-flex px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border ${getRoleBadgeClass(
                              member.role
                            )}`}
                          >
                            {getRoleLabel(member.role)}
                          </span>
                        )}

                        {/* Bouton de configuration pour les Référents */}
                        {member.role === 'referent' && canEditMembers && (
                          <button
                            onClick={() => setReferentModalMember(member)}
                            className="p-1 rounded border border-cyan-500/40 bg-cyan-500/10 text-cyan-400 hover:bg-cyan-500/20 transition-all cursor-pointer"
                            title="Configurer les pistes et permissions du référent"
                          >
                            <Settings className="w-3.5 h-3.5" />
                          </button>
                        )}

                        {/* Bouton de permissions pour les admins secondaires */}
                        {member.role === 'admin' && isSuperAdmin && (
                          <button
                            onClick={() => onToggleExpandedMember(expandedMemberId === member.id ? null : member.id)}
                            className={`p-1 rounded border transition-all cursor-pointer ${
                              expandedMemberId === member.id
                                ? 'bg-primary/20 border-primary text-primary'
                                : 'bg-surface border-[#353535] text-foreground/40 hover:text-white hover:border-primary'
                            }`}
                            title="Gérer les droits granulaires"
                          >
                            <Settings className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>

                    {/* Actions : QR Code & Fiche Pilote & Blacklist */}
                    <td className="px-5 py-3.5 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {(() => {
                          const payment = paymentsByMember[member.id];
                          const qrTheme = getMemberQrTheme(member.payment_status, {
                            role: member.role,
                            buvetteStatus: member.buvette_status,
                            paymentYear: payment?.status === 'paid' ? payment.year : null,
                            currentYear,
                          });
                          return (
                            <button
                              onClick={() => setQrModalMember(member)}
                              className={`p-1.5 rounded border transition-all cursor-pointer inline-flex items-center gap-1 text-[10px] ${
                                qrTheme.isPaid
                                  ? 'bg-green-500/10 border-green-500/30 text-green-400 hover:bg-green-500/20'
                                  : 'bg-red-500/10 border-red-500/30 text-red-400 hover:bg-red-500/20'
                              }`}
                              title={`Pass QR Code (${qrTheme.statusLabel})`}
                            >
                              <QrCode className="w-3.5 h-3.5" />
                              <span className="hidden sm:inline font-mono">QR</span>
                            </button>
                          );
                        })()}

                        <button
                          onClick={() => setSelectedMember(member)}
                          className="p-1.5 rounded bg-surface hover:bg-surface-high border border-[#353535] text-foreground/60 hover:text-white hover:border-primary cursor-pointer transition-colors inline-flex items-center gap-1 text-[10px]"
                          title="Consulter la fiche complète"
                        >
                          <Eye className="w-3.5 h-3.5 text-primary" />
                          <span className="hidden md:inline">Voir</span>
                        </button>

                        {canEditMembers && (
                          <button
                            onClick={() => handleOpenBlacklistModal(member)}
                            className="p-1.5 rounded bg-surface hover:bg-secondary/20 border border-[#353535] hover:border-secondary/40 text-foreground/50 hover:text-secondary cursor-pointer transition-colors inline-flex items-center gap-1 text-[10px]"
                            title="Révoquer & Ajouter à la liste noire"
                          >
                            <Ban className="w-3.5 h-3.5 text-secondary" />
                            <span className="hidden xl:inline">Bloquer</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>

                  {/* Grille de permissions dépliable */}
                  {member.role === 'admin' && isSuperAdmin && expandedMemberId === member.id && (
                    <tr className="bg-[#121212] border-l-2 border-primary">
                      <td colSpan={5} className="px-5 py-4">
                        <div className="space-y-3">
                          <PermissionsMatrix
                            permissions={member.permissions || {}}
                            onChange={(newPerms) => onSavePermissions(member.id, member.role || 'admin', newPerms)}
                            disabled={savingPerms === member.id}
                          />
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Modale Export PDF A4 des membres en ordre */}
      <MembersPrintModal
        isOpen={printModalOpen}
        onClose={() => setPrintModalOpen(false)}
        members={members}
      />

      {docsPreviewOpen && (
        <MandatoryDocumentsModal
          previewMode={true}
          onClosePreview={() => setDocsPreviewOpen(false)}
        />
      )}

      {/* Modale Détails Pilote avec QR Code & Gestion des Clés */}
      {selectedMember && (
        <ModalPortal onClose={() => setSelectedMember(null)}>
          <div className="w-full max-w-2xl premium-card p-6 md:p-7 rounded-2xl border border-[#353535] relative shadow-[0_0_50px_rgba(0,0,0,0.8)] max-h-[90vh] overflow-y-auto space-y-6">
            <button
              onClick={() => setSelectedMember(null)}
              className="absolute top-4 right-4 p-1.5 rounded-full hover:bg-surface border border-transparent hover:border-[#353535] text-foreground/50 hover:text-white transition-all cursor-pointer"
              title="Fermer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="pb-3 border-b border-[#353535]/50">
              <h3 className="font-anybody font-black text-xl uppercase tracking-tight sport-skew text-white">
                Fiche Pilote & Inventaire
              </h3>
              <p className="text-[10px] text-primary font-mono mt-0.5 uppercase tracking-wider">
                Seraing Buggy Club • Dossier Officiel
              </p>
            </div>

            {/* QR Code Card inside details modal */}
            {(() => {
              const selectedPayment = paymentsByMember[selectedMember.id];
              const theme = getMemberQrTheme(selectedMember.payment_status, {
                role: selectedMember.role,
                buvetteStatus: selectedMember.buvette_status,
                paymentYear: selectedPayment?.status === 'paid' ? selectedPayment.year : null,
                currentYear,
              });
              const payload = getMemberQrPayload(selectedMember.id);

              return (
                <div className={`p-4 rounded-xl border bg-black/60 flex items-center justify-between gap-4 ${theme.containerBorder} ${theme.glowClass}`}>
                  <div className="p-2 rounded-lg bg-black border border-[#353535] shrink-0">
                    <QRCodeSVG
                      value={payload}
                      size={72}
                      level="M"
                      fgColor={theme.fgColor}
                      bgColor="transparent"
                    />
                  </div>

                  <div className="space-y-1.5 flex-1 min-w-0">
                    <div className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase tracking-wider border ${theme.badgeClass}`}>
                      {theme.isPaid ? <CheckCircle2 className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
                      <span>{theme.statusLabel}</span>
                    </div>

                    <p className="text-[10px] font-mono text-foreground/50 truncate">
                      ID: {selectedMember.id.substring(0, 16)}...
                    </p>

                    <button
                      onClick={() => {
                        const m = selectedMember;
                        setSelectedMember(null);
                        setQrModalMember(m);
                      }}
                      className="px-2.5 py-1 rounded bg-surface hover:bg-surface-high border border-[#353535] hover:border-primary text-[10px] font-mono text-foreground/80 hover:text-white flex items-center gap-1 transition-all cursor-pointer"
                    >
                      <Maximize2 className="w-3 h-3 text-primary" />
                      <span>Agrandir (Mode Soleil)</span>
                    </button>
                  </div>
                </div>
              );
            })()}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 font-mono text-xs text-foreground/80">
              <div className="space-y-3 p-4 rounded-xl bg-surface/30 border border-[#353535]">
                <div>
                  <span className="text-[9px] text-foreground/45 uppercase tracking-wider block mb-0.5">Identité</span>
                  <div className="font-bold text-sm text-white font-sans">
                    {selectedMember.first_name} {selectedMember.last_name}
                  </div>
                  <div className="text-[10px] text-foreground/40">{selectedMember.email}</div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1 border-t border-[#353535]/40">
                  <div>
                    <span className="text-[9px] text-foreground/45 uppercase tracking-wider block mb-0.5">Rôle</span>
                    <span className={`inline-flex px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border ${getRoleBadgeClass(selectedMember.role)}`}>
                      {getRoleLabel(selectedMember.role)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[9px] text-foreground/45 uppercase tracking-wider block mb-0.5">Cotisation</span>
                    {selectedMember.role === 'visitor' || selectedMember.role === 'daily_member' ? (
                      <span className="inline-flex px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border bg-surface text-foreground/50 border-[#353535]">
                        Sans cotisation
                      </span>
                    ) : (
                      <span className={`inline-flex px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border ${
                        selectedMember.payment_status === 'paid'
                          ? 'bg-success/10 text-success border-success/20'
                          : selectedMember.payment_status === 'expired'
                          ? 'bg-secondary/10 text-secondary border-secondary/20'
                          : 'bg-yellow-500/10 text-yellow-500 border-yellow-500/20'
                      }`}>
                        {selectedMember.payment_status === 'paid' ? 'En ordre' : selectedMember.payment_status === 'expired' ? 'Expiré' : 'En attente'}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="space-y-2 p-4 rounded-xl bg-surface/30 border border-[#353535]">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-foreground/70 min-w-0">
                    <Hash className="w-3.5 h-3.5 text-primary shrink-0" />
                    <span className="truncate">Licence : <strong className="text-white">{formatLicenseBadge(selectedMember.fba_license_number || selectedMember.license_number) || 'Non renseigné'}</strong></span>
                  </div>
                  {canEditMembers && (
                    <button
                      type="button"
                      onClick={() => handleSyncMemberFba(selectedMember.id)}
                      disabled={syncingMemberId === selectedMember.id}
                      className="px-2 py-0.5 rounded bg-primary/10 hover:bg-primary/20 border border-primary/30 text-primary text-[10px] font-mono flex items-center gap-1 cursor-pointer shrink-0"
                      title="Synchroniser avec la FBA"
                    >
                      <RefreshCw className={`w-2.5 h-2.5 ${syncingMemberId === selectedMember.id ? 'animate-spin' : ''}`} />
                      <span>Synchro FBA</span>
                    </button>
                  )}
                </div>
                {selectedMember.fba_synced_at && (
                  <div className="text-[10px] text-success font-mono">
                    ✓ Registre FBA synchronisé le {new Date(selectedMember.fba_synced_at).toLocaleDateString('fr-BE')}
                  </div>
                )}
                <div className="flex items-center gap-2 text-foreground/70">
                  <Phone className="w-3.5 h-3.5 text-primary shrink-0" />
                  <span>Tél : <strong className="text-white whitespace-nowrap">{formatBelgianPhone(selectedMember.phone) || 'Non renseigné'}</strong></span>
                </div>
                <div className="pt-2 border-t border-[#353535]/40 space-y-2">
                  <span className="text-[9px] text-foreground/45 uppercase tracking-wider block">Accès Buvette</span>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${
                      selectedMember.buvette_status === 'active'
                        ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                        : selectedMember.buvette_status === 'suspended'
                        ? 'bg-secondary/15 text-secondary border-secondary/30'
                        : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                    }`}>
                      <Coffee className="w-2.5 h-2.5" />
                      {selectedMember.buvette_status === 'active'
                        ? 'Buvette active'
                        : selectedMember.buvette_status === 'suspended'
                        ? 'Buvette suspendue'
                        : 'Buvette en attente'}
                    </span>
                    {canEditMembers && selectedMember.buvette_status !== 'active' && (
                      <button
                        type="button"
                        disabled={buvetteLoadingId === selectedMember.id}
                        onClick={async () => {
                          await handleBuvetteStatusChange(selectedMember.id, 'active');
                          setSelectedMember((prev) => prev ? { ...prev, buvette_status: 'active' } : prev);
                        }}
                        className="px-2 py-0.5 rounded bg-primary/15 hover:bg-primary/25 border border-primary/40 text-primary text-[10px] font-bold uppercase cursor-pointer disabled:opacity-50"
                      >
                        {buvetteLoadingId === selectedMember.id ? '...' : 'Activer Buvette'}
                      </button>
                    )}
                    {canEditMembers && selectedMember.buvette_status === 'active' && (
                      <button
                        type="button"
                        disabled={buvetteLoadingId === selectedMember.id}
                        onClick={async () => {
                          await handleBuvetteStatusChange(selectedMember.id, 'suspended');
                          setSelectedMember((prev) => prev ? { ...prev, buvette_status: 'suspended' } : prev);
                        }}
                        className="px-2 py-0.5 rounded bg-surface hover:bg-secondary/20 border border-[#353535] text-foreground/60 hover:text-secondary text-[10px] font-bold uppercase cursor-pointer disabled:opacity-50"
                      >
                        Suspendre
                      </button>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 text-foreground/70">
                  <MapPin className="w-3.5 h-3.5 text-primary shrink-0" />
                  <span className="truncate">Adresse : <strong className="text-white">{selectedMember.street_number ? `${selectedMember.street_number}, ${selectedMember.zip_code} ${selectedMember.city}` : 'Non renseignée'}</strong></span>
                </div>
                <div className="flex items-center gap-2 text-foreground/70">
                  <Calendar className="w-3.5 h-3.5 text-primary shrink-0" />
                  <span>Date Naissance : <strong className="text-white">{selectedMember.birth_date || 'Non renseignée'}</strong></span>
                </div>
                <div className="flex items-center gap-2 text-foreground/70">
                  <FileText className="w-3.5 h-3.5 text-primary shrink-0" />
                  <span>Transpondeur : <strong className="text-white">{selectedMember.transponder_number || 'Aucun'}</strong></span>
                </div>
              </div>
            </div>

            {/* Section Foyer & Représentant Légal */}
            <MemberFamilyInfoBlock member={selectedMember} allMembers={members} />

            {/* Section Matériel & Clés confiés & Convention Référent */}
            <div className="pt-2 border-t border-[#353535]/50">
              <MemberKeysManager
                member={selectedMember}
                canEdit={canEditMembers}
                onRefreshParent={onRefreshMembers}
              />
            </div>

            {/* Actions disciplinaires (Admin uniquement) */}
            {canEditMembers && (
              <div className="pt-2 border-t border-[#353535]/50">
                <button
                  type="button"
                  onClick={() => {
                    handleOpenBlacklistModal(selectedMember);
                  }}
                  className="w-full py-2.5 rounded bg-secondary/15 hover:bg-secondary/25 border border-secondary/40 text-secondary text-xs font-mono font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <Ban className="w-4 h-4" />
                  <span>Révoquer & Ajouter à la liste noire</span>
                </button>
              </div>
            )}
          </div>
        </ModalPortal>
      )}

      {/* Modale de Révocation et Mise sur Liste Noire */}
      {blacklistModalMember && (
        <ModalPortal onClose={() => setBlacklistModalMember(null)}>
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto premium-card p-6 rounded-lg border border-secondary/50 shadow-2xl relative space-y-4">
            <div className="flex items-center justify-between border-b border-[#353535] pb-3">
              <div className="flex items-center gap-2 text-secondary">
                <ShieldAlert className="w-5 h-5" />
                <h3 className="font-anybody font-black text-lg uppercase tracking-tight sport-skew text-white">
                  Révoquer & Mettre sur Liste Noire
                </h3>
              </div>
              <button
                onClick={() => setBlacklistModalMember(null)}
                className="p-1 rounded hover:bg-surface text-foreground/50 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 rounded bg-secondary/10 border border-secondary/30 text-secondary text-xs font-mono space-y-1">
              <p className="font-bold flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>Attention : Action disciplinaire immédiate.</span>
              </p>
              <p className="text-foreground/80">
                Le compte de <strong>{blacklistModalMember.first_name} {blacklistModalMember.last_name}</strong> ({blacklistModalMember.email}) sera immédiatement révoqué (cotisation expirée, permissions réinitialisées) et ses futures tentatives d'inscription seront automatiquement bloquées.
              </p>
            </div>

            <form onSubmit={handleConfirmBlacklist} className="space-y-3 font-mono text-xs">
              <BlacklistReasonSelector
                key={blacklistModalMember.id}
                initialReason={internalReason}
                initialRejectionMessage={rejectionMessage}
                onChange={({ internalReason: newReason, rejectionMessage: newMsg }) => {
                  setInternalReason((prev) => (prev === newReason ? prev : newReason));
                  setRejectionMessage((prev) => (prev === newMsg ? prev : newMsg));
                }}
              />

              <div className="pt-3 border-t border-[#353535] flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setBlacklistModalMember(null)}
                  className="px-4 py-2 rounded bg-surface hover:bg-surface-high border border-[#353535] text-foreground/70 cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={revoking}
                  className="px-5 py-2 rounded bg-secondary hover:bg-secondary/80 text-white font-anybody font-black uppercase text-xs tracking-wider transition-all sport-skew shadow-[2px_2px_0px_#000] cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                >
                  <Ban className="w-4 h-4" />
                  <span className="transform skew-x-8">
                    {revoking ? 'Révocation en cours...' : 'Confirmer le blocage définitif'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </ModalPortal>
      )}

      {/* Modale Plein Écran QR Code */}
      <QrCodeModal
        member={qrModalMember}
        isOpen={Boolean(qrModalMember)}
        onClose={() => setQrModalMember(null)}
      />

      {/* Modale de Gestion des Prérogatives Référent */}
      <ReferentPermissionsModal
        member={referentModalMember}
        isOpen={Boolean(referentModalMember)}
        onClose={() => setReferentModalMember(null)}
        onSuccess={() => {
          if (onRefreshMembers) {
            onRefreshMembers();
          }
        }}
      />

      {/* Modale de Validation de Paiement avec date de valeur */}
      <ValidatePilotPaymentModal
        member={paymentModalMember}
        onClose={() => setPaymentModalMember(null)}
        onSuccess={() => {
          setActionSuccess('Paiement validé, statut membre mis à jour et écriture comptable créée.');
          setKpiRefreshKey((k) => k + 1);
          if (onRefreshMembers) {
            onRefreshMembers();
          }
          setTimeout(() => setActionSuccess(''), 4000);
        }}
      />
    </div>
  );
}
