'use client';

import React, { useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { useSimulation } from '@/modules/admin/contexts/SimulationContext';
import { isSuperAdmin } from '@/modules/admin/permissions';
import AuthForm from '@/modules/members/components/AuthForm';
import PilotPassCard from '@/modules/members/components/PilotPassCard';
import PilotAttendanceWidget from '@/modules/attendance/components/PilotAttendanceWidget';
import MemberPrivacyCenter from '@/modules/gdpr/components/MemberPrivacyCenter';
import MembershipPaymentModal from '@/modules/payments/components/MembershipPaymentModal';
import ReferentContractSignatureModal from '@/modules/members/components/ReferentContractSignatureModal';
import MemberKeysAndContractWidget from '@/modules/members/components/MemberKeysAndContractWidget';
import FeedbackIdeasWidget from '@/modules/feedback/components/widgets/FeedbackIdeasWidget';
import ProfileEditForm from '@/modules/members/components/ProfileEditForm';
import OfficialDocumentsModal from '@/modules/members/components/OfficialDocumentsModal';
import BarRechargeModal from '@/modules/buvette/components/BarRechargeModal';
import { computeNetBarBalance } from '@/modules/buvette/utils/balance';
import TracksLiveStatus from '@/modules/tracks/components/TracksLiveStatus';
import VisitorBuvetteHome from '@/modules/buvette/components/VisitorBuvetteHome';
import UpgradeToAnnualModal from '@/modules/members/components/UpgradeToAnnualModal';
import { getProfileAccess } from '@/modules/members/utils/profile-access';
import DashboardBannersAndHeader from '@/modules/dashboard/components/DashboardBannersAndHeader';
import DashboardWidgetsGrid from '@/modules/dashboard/components/DashboardWidgetsGrid';
import DashboardEventsAndDocs from '@/modules/dashboard/components/DashboardEventsAndDocs';
import { useDashboardData } from '@/modules/dashboard/hooks/useDashboardData';
import DocumentUpdateBanner from '@/modules/documents/components/DocumentUpdateBanner';
import AddFamilyMemberModal from '@/modules/members/components/AddFamilyMemberModal';
import { isMinorAge } from '@/modules/members/utils/age';
import { resolveMemberSeasonStatus } from '@/modules/members/utils/membership-season';
import { UserPlus } from 'lucide-react';

export default function DashboardPage() {
  const {
    user,
    profile,
    loading: authLoading,
    hasAcceptedAgreements,
    pendingDocuments,
    refresh: refreshAuth,
  } = useAuth();
  const { simulatedProfile } = useSimulation();

  const effectiveProfile = simulatedProfile || profile;
  const currentYear = new Date().getFullYear();
  const isSuper = isSuperAdmin(simulatedProfile ? simulatedProfile.email : user?.email || null);
  const isAdminUser = Boolean(isSuper || effectiveProfile?.role === 'admin');
  const access = getProfileAccess(effectiveProfile);
  const hasDashboardAccess = Boolean(
    (effectiveProfile?.role === 'member' && effectiveProfile?.payment_status === 'paid') ||
      isAdminUser ||
      effectiveProfile?.role === 'referent'
  );
  const hasAgreements = simulatedProfile
    ? Boolean(simulatedProfile.roi_accepted && simulatedProfile.insurance_ack)
    : hasAcceptedAgreements;

  const [activeDocModal, setActiveDocModal] = useState<'roi' | 'charte' | null>(null);
  const [rechargeModalOpen, setRechargeModalOpen] = useState(false);
  const [upgradeModalOpen, setUpgradeModalOpen] = useState(false);
  const [familyModalOpen, setFamilyModalOpen] = useState(false);
  const canAddFamilyMember = Boolean(
    effectiveProfile &&
      !simulatedProfile &&
      (!effectiveProfile.birth_date || !isMinorAge(effectiveProfile.birth_date) || isAdminUser)
  );

  const dash = useDashboardData({
    activeUserId: user?.id || simulatedProfile?.id,
    isSimulated: Boolean(simulatedProfile),
    isPaid: hasDashboardAccess,
    effectiveProfile,
  });

  const seasonStatus = effectiveProfile
    ? resolveMemberSeasonStatus(effectiveProfile, dash.memberPayment, currentYear)
    : null;
  const isPaidForCurrentYear = Boolean(seasonStatus?.isPaidForCurrentYear);

  if (authLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] gap-3 font-mono text-xs text-foreground/50">
        <div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
        <span>Initialisation de votre cockpit pilote...</span>
      </div>
    );
  }

  if (!user && !simulatedProfile) {
    return (
      <div className="max-w-md mx-auto py-12 px-4 space-y-6">
        <div className="text-center space-y-2 mb-4">
          <h1 className="font-anybody font-black text-3xl uppercase tracking-tight sport-skew text-white">
            Cockpit <span className="text-primary">Pilote</span>
          </h1>
          <p className="text-xs font-mono text-foreground/50">
            Connectez-vous pour accéder à votre licence FBA, vos inscriptions et vos paramètres piste.
          </p>
        </div>
        <AuthForm />
      </div>
    );
  }

  const walletBalance = computeNetBarBalance(
    effectiveProfile?.wallet_balance,
    effectiveProfile?.tab_balance
  );

  if (effectiveProfile && (access.isVisitor || access.isDailyMember)) {
    return (
      <>
        <VisitorBuvetteHome
          member={effectiveProfile}
          isDailyMember={access.isDailyMember}
          currentYear={currentYear}
          currentYearPayment={dash.memberPayment}
          onOpenPayment={() => {
            dash.setPaymentTargetYear(currentYear);
            dash.setPaymentModalOpen(true);
          }}
          onOpenRecharge={() => setRechargeModalOpen(true)}
          onOpenUpgrade={() => setUpgradeModalOpen(true)}
          onProfileUpdated={refreshAuth}
        />
        <UpgradeToAnnualModal
          member={effectiveProfile}
          isOpen={upgradeModalOpen}
          onClose={() => setUpgradeModalOpen(false)}
          onReadyForPayment={() => {
            dash.setPaymentTargetYear(dash.activePublicYear);
            dash.setPaymentModalOpen(true);
          }}
        />
        {dash.paymentModalOpen && (
          <MembershipPaymentModal
            member={effectiveProfile}
            isOpen={dash.paymentModalOpen}
            targetYear={dash.paymentTargetYear}
            onClose={() => {
              dash.setPaymentModalOpen(false);
              dash.setPaymentTargetYear(new Date().getFullYear());
            }}
            onPaymentUpdated={refreshAuth}
          />
        )}
        {rechargeModalOpen && (
          <BarRechargeModal
            member={effectiveProfile}
            isOpen={rechargeModalOpen}
            onClose={() => {
              setRechargeModalOpen(false);
              refreshAuth();
            }}
          />
        )}
      </>
    );
  }

  return (
    <div className="w-full max-w-6xl min-w-0 mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6 sm:space-y-8 overflow-x-clip animate-fade-in">
      {!simulatedProfile && pendingDocuments.length > 0 && (
        <div className="space-y-3">
          {pendingDocuments.map((doc) => (
            <DocumentUpdateBanner
              key={`${doc.id}-${doc.version}`}
              documentId={doc.id}
              slug={doc.slug}
              title={doc.title}
              version={doc.version}
              changeSummary={doc.changeSummary}
              requiresRevalidation={doc.requiresRevalidation}
              onAccepted={refreshAuth}
            />
          ))}
        </div>
      )}

      <DashboardBannersAndHeader
        effectiveProfile={effectiveProfile}
        userEmail={user?.email}
        isPaid={isPaidForCurrentYear}
        hasAgreements={hasAgreements}
        currentYear={currentYear}
        memberPayment={dash.memberPayment}
        currentYearPricing={dash.currentYearPricing}
        latestFbaSyncAt={dash.latestFbaSyncAt}
        onFbaWarningAcknowledged={refreshAuth}
        onPaymentCancelled={refreshAuth}
        onOpenPayment={(forPendingYear) => {
          if (forPendingYear) {
            dash.setPaymentTargetYear(
              dash.memberPayment ? new Date().getFullYear() : dash.activePublicYear
            );
          }
          dash.setPaymentModalOpen(true);
        }}
      />

      <section className="w-full">
        <PilotPassCard
          member={effectiveProfile}
          currentYear={new Date().getFullYear()}
          currentYearPayment={dash.memberPayment}
          nextYearPayment={dash.nextYearPayment}
          nextYearPricing={dash.nextYearPricing}
          onRenewNextYear={() => {
            dash.setPaymentTargetYear(new Date().getFullYear() + 1);
            dash.setPaymentModalOpen(true);
          }}
        />
      </section>

      <section className="w-full">
        <PilotAttendanceWidget member={effectiveProfile} />
      </section>

      <section className="w-full">
        <TracksLiveStatus title="État des Pistes en Direct" />
      </section>

      <DashboardWidgetsGrid
        isPaid={hasDashboardAccess}
        walletBalance={walletBalance}
        onOpenPayment={() => dash.setPaymentModalOpen(true)}
        onOpenRecharge={() => setRechargeModalOpen(true)}
      />

      {canAddFamilyMember && (
        <section className="p-4 rounded-xl bg-surface border border-[#353535] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h3 className="font-anybody font-bold text-sm uppercase text-white">
              Foyer &amp; Famille
            </h3>
            <p className="text-xs font-mono text-foreground/60">
              Inscrivez un enfant ou un proche rattaché à votre compte sans vous déconnecter.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setFamilyModalOpen(true)}
            className="px-4 py-2 rounded-lg bg-surface-high hover:bg-primary/15 border border-[#353535] hover:border-primary text-xs font-mono font-bold text-white flex items-center justify-center gap-2 transition-colors cursor-pointer shrink-0"
          >
            <UserPlus className="w-3.5 h-3.5 text-primary" />
            <span>Ajouter un enfant / membre famille</span>
          </button>
        </section>
      )}

      <DashboardEventsAndDocs
        registrations={dash.registrations}
        onOpenDocModal={(doc) => setActiveDocModal(doc)}
      />

      <MemberKeysAndContractWidget
        member={effectiveProfile}
        onOpenDocModal={(doc) => setActiveDocModal(doc)}
      />

      <FeedbackIdeasWidget member={effectiveProfile} />

      <ProfileEditForm member={effectiveProfile} onProfileUpdated={refreshAuth} />

      <section id="privacy-section" className="w-full">
        <MemberPrivacyCenter member={effectiveProfile} onUpdate={refreshAuth} />
      </section>

      <OfficialDocumentsModal activeDoc={activeDocModal} onClose={() => setActiveDocModal(null)} />

      {dash.paymentModalOpen && (
        <MembershipPaymentModal
          member={effectiveProfile}
          isOpen={dash.paymentModalOpen}
          targetYear={dash.paymentTargetYear}
          onClose={() => {
            dash.setPaymentModalOpen(false);
            dash.setPaymentTargetYear(new Date().getFullYear());
          }}
          onPaymentUpdated={refreshAuth}
        />
      )}

      {rechargeModalOpen && (
        <BarRechargeModal
          member={effectiveProfile}
          isOpen={rechargeModalOpen}
          onClose={() => {
            setRechargeModalOpen(false);
            refreshAuth();
          }}
        />
      )}

      <ReferentContractSignatureModal
        member={effectiveProfile}
        isOpen={Boolean(
          effectiveProfile?.role === 'referent' && !effectiveProfile?.referent_contract_signed_at
        )}
        onSigned={refreshAuth}
      />

      {familyModalOpen && effectiveProfile && (
        <AddFamilyMemberModal
          parent={effectiveProfile}
          isOpen={familyModalOpen}
          onClose={() => setFamilyModalOpen(false)}
          onCreated={refreshAuth}
        />
      )}
    </div>
  );
}
