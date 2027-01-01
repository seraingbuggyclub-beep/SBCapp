'use client';

import React from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Coffee,
  Eye,
  QrCode,
  Receipt,
  Settings,
  XCircle,
} from 'lucide-react';
import {
  MemberProfile,
  MembershipPaymentItem,
  ModulePermissionsMap,
  UserRole,
} from '@/types/models';
import { getMemberQrTheme } from '@/modules/members/utils/qrcode';
import { formatBelgianPhone, formatDate } from '@/lib/utils/formatters';
import {
  ReferentSeasonConfirmationStatus,
  resolveMemberSeasonStatus,
} from '@/modules/members/utils/membership-season';
import MemberFbaCell from './MemberFbaCell';
import PilotTreasuryActions from './PilotTreasuryActions';
import ReferentSeasonActions from './ReferentSeasonActions';
import { PermissionsMatrix } from './PermissionsMatrix';

interface PilotMobileCardProps {
  member: MemberProfile;
  allMembers: MemberProfile[];
  payment?: MembershipPaymentItem;
  currentYear: number;
  referentConfirmation?: ReferentSeasonConfirmationStatus | null;
  currentUserId?: string;
  isSuperAdmin: boolean;
  canEditMembers: boolean;
  syncingMemberId: string | null;
  buvetteLoadingId: string | null;
  expandedMemberId: string | null;
  savingPerms: string | null;
  formatLicenseBadge: (license?: string | null) => string;
  getRoleLabel: (role?: UserRole) => string;
  getRoleBadgeClass: (role?: UserRole) => string;
  onSyncFba: (memberId: string) => void;
  onOpenPaymentModal: (member: MemberProfile) => void;
  onTreasurySuccess: (text: string) => void;
  onTreasuryError: (text: string) => void;
  onBuvetteStatusChange: (memberId: string, status: 'active' | 'suspended') => void;
  onRoleChange: (memberId: string, role: UserRole, permissions?: ModulePermissionsMap | null) => void;
  onOpenReferentModal: (member: MemberProfile) => void;
  onToggleExpandedMember: (memberId: string | null) => void;
  onSavePermissions: (memberId: string, role: string, perms: Record<string, string[]>) => void;
  onOpenQrModal: (member: MemberProfile) => void;
  onSelectMember: (member: MemberProfile) => void;
  onOpenBlacklistModal: (member: MemberProfile) => void;
}

export default function PilotMobileCard({
  member,
  allMembers,
  payment,
  currentYear,
  referentConfirmation,
  currentUserId,
  isSuperAdmin,
  canEditMembers,
  syncingMemberId,
  buvetteLoadingId,
  expandedMemberId,
  savingPerms,
  formatLicenseBadge,
  getRoleLabel,
  getRoleBadgeClass,
  onSyncFba,
  onOpenPaymentModal,
  onTreasurySuccess,
  onTreasuryError,
  onBuvetteStatusChange,
  onRoleChange,
  onOpenReferentModal,
  onToggleExpandedMember,
  onSavePermissions,
  onOpenQrModal,
  onSelectMember,
  onOpenBlacklistModal,
}: PilotMobileCardProps) {
  const seasonStatus = resolveMemberSeasonStatus(member, payment, currentYear, referentConfirmation);
  const isPaid = seasonStatus.isPaidForCurrentYear;
  const hasPendingPayment = payment?.status === 'pending';
  const isExpired = seasonStatus.kind === 'expired' || seasonStatus.kind === 'expired_prev';
  const isMemberOrAnnual = member.membership_choice === 'annual' || member.role === 'member';
  const qrTheme = getMemberQrTheme(member.payment_status, {
    role: member.role,
    buvetteStatus: member.buvette_status,
    paymentYear: payment?.status === 'paid' ? payment.year : null,
    currentYear,
  });

  const primaryMember = member.primary_member_id
    ? allMembers.find((p) => p.id === member.primary_member_id)
    : null;
  const primaryName = primaryMember
    ? `${primaryMember.first_name || ''} ${primaryMember.last_name || ''}`.trim()
    : 'Compte principal';

  return (
    <article className="rounded-xl border border-[#353535] bg-surface p-4 space-y-3 font-mono text-xs min-w-0">
      {/* En-tête : Nom, contact, badge cotisation */}
      <div className="flex flex-wrap items-start justify-between gap-2 min-w-0">
        <div className="min-w-0 flex-1">
          <div className="font-bold text-white font-sans text-sm break-words">
            {member.first_name || 'Non renseigné'} {member.last_name || ''}
          </div>
          <div className="text-[11px] text-foreground/55 break-all mt-0.5">
            {member.email}
          </div>
          {member.phone && (
            <div className="text-[11px] text-foreground/50 mt-0.5">
              {formatBelgianPhone(member.phone)}
            </div>
          )}
          {member.created_at && (
            <div className="text-[10px] text-foreground/40 mt-0.5">
              Inscrit le {formatDate(member.created_at)}
            </div>
          )}
        </div>

        {isPaid ? (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border bg-success/15 text-success border-success/30 shrink-0">
            <CheckCircle2 className="w-3 h-3 shrink-0" />
            <span>{seasonStatus.label}</span>
          </span>
        ) : (
          <span
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border shrink-0 ${
              seasonStatus.kind === 'legacy_unverified' || seasonStatus.kind === 'referent_grace'
                ? 'bg-amber-500/15 text-amber-300 border-amber-500/35'
                : isExpired
                ? 'bg-secondary/15 text-secondary border-secondary/30'
                : hasPendingPayment
                ? 'bg-yellow-500/15 text-yellow-500 border-yellow-500/30'
                : 'bg-background text-foreground/70 border-[#353535]'
            }`}
          >
            {isExpired ? (
              <XCircle className="w-3 h-3 shrink-0" />
            ) : hasPendingPayment || seasonStatus.kind === 'legacy_unverified' || seasonStatus.kind === 'referent_grace' ? (
              <AlertTriangle className="w-3 h-3 shrink-0" />
            ) : null}
            <span>{seasonStatus.label}</span>
          </span>
        )}
      </div>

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
          onSuccess={onTreasurySuccess}
          onError={onTreasuryError}
        />
      )}

      {(member.guardian_name || member.primary_member_id) && (
        <div className="flex flex-wrap gap-1.5">
          {member.guardian_name && (
            <span className="px-1.5 py-0.5 rounded bg-primary/10 border border-primary/25 text-primary text-[9px]">
              Tuteur : {member.guardian_name}
            </span>
          )}
          {member.primary_member_id && (
            <span className="px-1.5 py-0.5 rounded bg-background border border-[#353535] text-foreground/75 text-[9px]">
              Famille : {primaryName}
            </span>
          )}
        </div>
      )}

      {/* Bloc Licence FBA */}
      <div className="p-3 rounded-lg bg-background/60 border border-[#353535] min-w-0">
        <div className="text-[10px] uppercase tracking-wider text-foreground/45 font-bold mb-1.5">
          Licence FBA
        </div>
        <MemberFbaCell
          member={member}
          canEditMembers={canEditMembers}
          isSyncing={syncingMemberId === member.id}
          onSync={onSyncFba}
          formatLicenseBadge={formatLicenseBadge}
        />
      </div>

      {/* Bloc Actions Cotisation & Buvette */}
      <div className="flex flex-wrap items-center gap-2">
        {canEditMembers && (
          <button
            type="button"
            onClick={() => onOpenPaymentModal(member)}
            className={`min-h-[40px] px-3 py-2 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              isPaid
                ? 'bg-background hover:bg-surface-high border-[#353535] text-foreground/80 hover:text-primary'
                : isExpired
                ? 'bg-secondary/15 text-secondary border-secondary/30 hover:bg-secondary/25'
                : hasPendingPayment
                ? 'bg-yellow-500/15 text-yellow-400 border-yellow-500/30 hover:bg-yellow-500/25'
                : 'bg-primary/15 text-primary border-primary/40 hover:bg-primary/25'
            }`}
          >
            {isPaid ? <Receipt className="w-3.5 h-3.5 shrink-0" /> : null}
            <span>
              {isPaid
                ? 'Mettre à jour le paiement'
                : hasPendingPayment
                ? 'Valider paiement'
                : isMemberOrAnnual
                ? 'Enregistrer paiement'
                : 'Passer membre'}
            </span>
          </button>
        )}

        <span
          className={`min-h-[40px] inline-flex items-center gap-1 px-2.5 py-2 rounded-lg text-[10px] font-bold uppercase border ${
            member.buvette_status === 'active'
              ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
              : member.buvette_status === 'suspended'
              ? 'bg-secondary/15 text-secondary border-secondary/30'
              : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
          }`}
        >
          <Coffee className="w-3 h-3 shrink-0" />
          <span>
            {member.buvette_status === 'active'
              ? 'Buvette active'
              : member.buvette_status === 'suspended'
              ? 'Buvette suspendue'
              : 'Buvette en attente'}
          </span>
        </span>

        {canEditMembers && member.buvette_status !== 'active' && (
          <button
            type="button"
            disabled={buvetteLoadingId === member.id}
            onClick={() => onBuvetteStatusChange(member.id, 'active')}
            className="min-h-[40px] px-3 py-2 rounded-lg bg-primary/15 hover:bg-primary/25 border border-primary/40 text-primary text-[10px] font-bold uppercase cursor-pointer disabled:opacity-50"
          >
            {buvetteLoadingId === member.id ? '...' : 'Activer Buvette'}
          </button>
        )}

        {canEditMembers && member.buvette_status === 'active' && (
          <button
            type="button"
            disabled={buvetteLoadingId === member.id}
            onClick={() => onBuvetteStatusChange(member.id, 'suspended')}
            className="min-h-[40px] px-3 py-2 rounded-lg bg-background hover:bg-secondary/20 border border-[#353535] text-foreground/70 hover:text-secondary text-[10px] font-bold uppercase cursor-pointer disabled:opacity-50"
          >
            Suspendre
          </button>
        )}
      </div>

      <PilotTreasuryActions
        payment={payment}
        canEdit={canEditMembers}
        onSuccess={onTreasurySuccess}
        onError={onTreasuryError}
      />

      {/* Ligne Rôle & Actions rapides */}
      <div className="pt-2.5 border-t border-[#353535]/70 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          {canEditMembers ? (
            <select
              value={member.role || 'visitor'}
              disabled={member.id === currentUserId}
              onChange={(e) => {
                const nextRole = e.target.value as UserRole;
                onRoleChange(member.id, nextRole, member.permissions);
                if (nextRole === 'referent') onOpenReferentModal(member);
              }}
              className={`min-h-[40px] bg-background border border-[#353535] rounded-lg px-2 py-1 text-[11px] text-white focus:outline-none focus:border-primary cursor-pointer font-bold uppercase tracking-wider ${
                member.role === 'admin'
                  ? 'text-primary border-primary/20'
                  : member.role === 'referent'
                  ? 'text-cyan-400 border-cyan-500/30'
                  : ''
              }`}
            >
              <option value="visitor">Visiteur</option>
              <option value="member">Membre</option>
              <option value="daily_member">1 Jour</option>
              <option value="referent">Référent</option>
              <option value="admin">Admin</option>
            </select>
          ) : (
            <span className={`inline-flex px-2.5 py-1 rounded text-[10px] font-bold uppercase border ${getRoleBadgeClass(member.role)}`}>
              {getRoleLabel(member.role)}
            </span>
          )}

          {member.role === 'referent' && canEditMembers && (
            <button
              type="button"
              onClick={() => onOpenReferentModal(member)}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-cyan-500/40 bg-cyan-500/10 text-cyan-400 cursor-pointer"
              title="Configurer les pistes et permissions du référent"
            >
              <Settings className="w-4 h-4" />
            </button>
          )}

          {member.role === 'admin' && isSuperAdmin && (
            <button
              type="button"
              onClick={() => onToggleExpandedMember(expandedMemberId === member.id ? null : member.id)}
              className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border cursor-pointer ${
                expandedMemberId === member.id
                  ? 'bg-primary/20 border-primary text-primary'
                  : 'bg-background border-[#353535] text-foreground/60 hover:text-white'
              }`}
              title="Gérer les droits granulaires"
            >
              <Settings className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onOpenQrModal(member)}
            className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border cursor-pointer ${
              qrTheme.isPaid
                ? 'bg-green-500/10 border-green-500/30 text-green-400'
                : 'bg-red-500/10 border-red-500/30 text-red-400'
            }`}
            title={`Pass QR Code (${qrTheme.statusLabel})`}
          >
            <QrCode className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => onSelectMember(member)}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-background border border-[#353535] text-primary cursor-pointer"
            title="Consulter la fiche complète"
          >
            <Eye className="w-4 h-4" />
          </button>

          {canEditMembers && (
            <button
              type="button"
              onClick={() => onOpenBlacklistModal(member)}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-background border border-[#353535] text-secondary cursor-pointer"
              title="Révoquer & Ajouter à la liste noire"
            >
              <Ban className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {member.role === 'admin' && isSuperAdmin && expandedMemberId === member.id && (
        <div className="pt-3 border-t border-primary/40">
          <PermissionsMatrix
            permissions={member.permissions || {}}
            onChange={(newPerms) => onSavePermissions(member.id, member.role || 'admin', newPerms)}
            disabled={savingPerms === member.id}
          />
        </div>
      )}
    </article>
  );
}
