'use client';

import React from 'react';
import { Trophy, Wrench } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useSimulation } from '@/modules/admin/contexts/SimulationContext';
import { useEventsData, type RegistrationWithEvent } from '@/modules/events/hooks/useEventsData';
import { useEventRegistration } from '@/modules/events/hooks/useEventRegistration';
import { getProfileAccess } from '@/modules/members/utils/profile-access';
import FbaDisclaimer from '@/modules/presence/components/FbaDisclaimer';
import WorkSessionPilotSection from '@/modules/work-sessions/components/WorkSessionPilotSection';
import PublicEventsView from '@/modules/events/components/PublicEventsView';
import {
  VisitorEventsGuard,
  AgreementsEventsGuard,
  MembershipEventsGuard,
} from '@/modules/events/components/EventsAccessGuards';
import EventRegistrationForm from '@/modules/events/components/EventRegistrationForm';
import EventsOpenList from '@/modules/events/components/EventsOpenList';
import MemberRegistrationsSidebar from '@/modules/events/components/MemberRegistrationsSidebar';
import type { ClubEvent } from '@/types/models';

export default function EventsPage() {
  const { user, profile, loading: authLoading, hasAcceptedAgreements, roiNeedsRevalidation } = useAuth();
  const { simulatedProfile } = useSimulation();
  const effectiveProfile = simulatedProfile || profile;
  const access = getProfileAccess(effectiveProfile);

  const {
    events,
    registrations,
    eventsLoading,
    activeMainTab,
    setActiveMainTab,
    loadMemberRegs,
    getExistingRegistration,
  } = useEventsData(user?.id);

  const {
    selectedEvent,
    editingRegistrationId,
    selectedCategories,
    mealQuantities,
    transponderId,
    loading: regLoading,
    success: regSuccess,
    error: regError,
    setTransponderId,
    selectEvent,
    editRegistration,
    resetRegistration,
    toggleCategory,
    updateMealQuantity,
    getEventCategories,
    getEventMeals,
    getSelectedMealsArray,
    calculateTotal,
    isWithin48Hours,
    submit,
  } = useEventRegistration({
    defaultTransponder: profile?.transponder_number,
  });

  const handleStartEdit = (event: ClubEvent, reg: RegistrationWithEvent) => {
    editRegistration(event, reg);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    await submit(user.id, async () => {
      await loadMemberRegs(user.id);
      setTimeout(() => {
        resetRegistration();
      }, 2000);
    });
  };

  if (authLoading || eventsLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-100 gap-2 font-mono text-xs">
        <div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
        <span>Chargement des événements...</span>
      </div>
    );
  }

  if (!user) {
    return <PublicEventsView events={events} />;
  }

  if (effectiveProfile && access.isVisitor) {
    return <VisitorEventsGuard />;
  }

  const hasAgreements = simulatedProfile
    ? Boolean(simulatedProfile.roi_accepted && simulatedProfile.insurance_ack)
    : hasAcceptedAgreements;
  if ((user || simulatedProfile) && !hasAgreements) {
    return (
      <AgreementsEventsGuard
        roiNeedsRevalidation={roiNeedsRevalidation}
        isSimulated={Boolean(simulatedProfile)}
      />
    );
  }

  if (effectiveProfile && !access.canAccessEvents) {
    return <MembershipEventsGuard />;
  }

  return (
    <div className="max-w-5xl mx-auto space-y-8 py-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#353535] pb-4">
        <div>
          <h1 className="font-anybody font-black text-2xl md:text-3xl uppercase tracking-tight sport-skew text-white">
            Calendrier &amp; <span className="text-primary">Inscriptions</span>
          </h1>
          <p className="text-xs text-foreground/50 font-mono mt-1">
            Pilote : {effectiveProfile?.first_name} {effectiveProfile?.last_name} (
            {effectiveProfile?.license_number || 'Licence FBA'})
          </p>
        </div>

        {/* Navigation Onglets Événements / Sessions Travaux */}
        <div className="flex items-center gap-2 overflow-x-auto">
          <button
            onClick={() => {
              setActiveMainTab('events');
              resetRegistration();
            }}
            className={`px-4 py-2 rounded-lg font-anybody font-bold text-xs uppercase tracking-wider transition-all sport-skew flex items-center gap-2 cursor-pointer ${
              activeMainTab === 'events'
                ? 'bg-primary text-black shadow-[2px_2px_0px_#000]'
                : 'bg-surface border border-[#353535] text-foreground/60 hover:text-white'
            }`}
          >
            <Trophy className="w-4 h-4" />
            <span className="transform skew-x-8">Courses &amp; Compétitions</span>
          </button>

          {!access.isDailyMember && (
            <button
              onClick={() => {
                setActiveMainTab('work_sessions');
                resetRegistration();
              }}
              className={`px-4 py-2 rounded-lg font-anybody font-bold text-xs uppercase tracking-wider transition-all sport-skew flex items-center gap-2 cursor-pointer ${
                activeMainTab === 'work_sessions'
                  ? 'bg-primary text-black shadow-[2px_2px_0px_#000]'
                  : 'bg-surface border border-[#353535] text-foreground/60 hover:text-white'
              }`}
            >
              <Wrench className="w-4 h-4" />
              <span className="transform skew-x-8">Sessions Travaux &amp; Bénévoles</span>
            </button>
          )}
        </div>
      </div>

      <FbaDisclaimer />

      {activeMainTab === 'work_sessions' ? (
        <WorkSessionPilotSection />
      ) : selectedEvent ? (
        <EventRegistrationForm
          selectedEvent={selectedEvent}
          editingRegistrationId={editingRegistrationId}
          selectedCategories={selectedCategories}
          mealQuantities={mealQuantities}
          transponderId={transponderId}
          loading={regLoading}
          success={regSuccess}
          error={regError}
          onTransponderChange={setTransponderId}
          onReset={resetRegistration}
          onToggleCategory={toggleCategory}
          onUpdateMealQuantity={updateMealQuantity}
          getEventCategories={getEventCategories}
          getEventMeals={getEventMeals}
          getSelectedMealsArray={getSelectedMealsArray}
          calculateTotal={calculateTotal}
          onSubmit={handleFormSubmit}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <EventsOpenList
            events={events}
            defaultTransponder={profile?.transponder_number}
            getExistingRegistration={getExistingRegistration}
            isWithin48Hours={isWithin48Hours}
            onStartEdit={handleStartEdit}
            onSelectEvent={selectEvent}
          />
          <MemberRegistrationsSidebar registrations={registrations} />
        </div>
      )}
    </div>
  );
}
