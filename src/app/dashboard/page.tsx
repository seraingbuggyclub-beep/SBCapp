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

export default function DashboardPage() {
  const { user, profile, loading: authLoading, refresh: refreshAuth } = useAuth();
  const { simulatedProfile } = useSimulation();

  const effectiveProfile = simulatedProfile || profile;
  const isSuper = isSuperAdmin(simulatedProfile ? simulatedProfile.email : user?.email || null);
  const isAdminUser = Boolean(isSuper || effectiveProfile?.role === 'admin');
  const access = getProfileAccess(effectiveProfile);
  const isPaid = Boolean(
    (effectiveProfile?.role === 'member' && effectiveProfile?.payment_status === 'paid') ||
      isAdminUser ||
      effectiveProfile?.role === 'referent'
  );
  const hasAgreements = Boolean(effectiveProfile?.roi_accepted && effectiveProfile?.insurance_ack);

  const [activeDocModal, setActiveDocModal] = useState<'roi' | 'charte' | null>(null);
  const [rechargeModalOpen, setRechargeModalOpen] = useState(false);
  const [upgradeModalOpen, setUpgradeModalOpen] = useState(false);

  const dash = useDashboardData({
    activeUserId: user?.id || simulatedProfile?.id,
    isSimulated: Boolean(simulatedProfile),
    isPaid,
    canSeeLockCode: access.canSeeLockCode,
    effectiveProfile,
  });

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
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-8 animate-fade-in">
      <DashboardBannersAndHeader
        effectiveProfile={effectiveProfile}
        userEmail={user?.email}
        isPaid={isPaid}
        hasAgreements={hasAgreements}
        memberPayment={dash.memberPayment}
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
        isPaid={isPaid}
        lockCode={dash.lockCode}
        walletBalance={walletBalance}
        onOpenPayment={() => dash.setPaymentModalOpen(true)}
        onOpenRecharge={() => setRechargeModalOpen(true)}
      />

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
    </div>
  );
}
