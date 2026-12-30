'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { getActiveEvents, getMemberRegistrations } from '@/modules/events/actions';
import type { ClubEvent, EventRegistration } from '@/types/models';

export interface RegistrationWithEvent extends EventRegistration {
  sbc_events?: {
    id: string;
    title: string;
    description: string | null;
    event_date: string;
    start_time?: string;
    location: string;
  } | null;
}

export function useEventsData(userId?: string | null) {
  const [events, setEvents] = useState<ClubEvent[]>([]);
  const [registrations, setRegistrations] = useState<RegistrationWithEvent[]>([]);
  const [eventsLoading, setEventsLoading] = useState(true);
  const [activeMainTab, setActiveMainTab] = useState<'events' | 'work_sessions'>('events');

  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const loadMemberRegs = useCallback(async (uid: string) => {
    const { data: regsData } = await getMemberRegistrations(uid);
    if (isMountedRef.current) {
      setRegistrations((regsData as RegistrationWithEvent[]) || []);
    }
  }, []);

  useEffect(() => {
    let isMounted = true;

    async function fetchEvents() {
      setEventsLoading(true);
      const { data: eventsData } = await getActiveEvents();
      if (isMounted) {
        setEvents(eventsData || []);
        setEventsLoading(false);
      }
    }

    fetchEvents();

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const tabParam = params.get('tab');
      const hash = window.location.hash;
      if (tabParam === 'work_sessions' || hash === '#work_sessions' || hash === '#travaux') {
        setActiveMainTab('work_sessions');
      }
    }
  }, []);

  useEffect(() => {
    if (userId) {
      loadMemberRegs(userId);
    } else {
      setRegistrations([]);
    }
  }, [userId, loadMemberRegs]);

  const getExistingRegistration = useCallback(
    (eventId: string) => {
      return registrations.find((r) => r.event_id === eventId || r.sbc_events?.id === eventId);
    },
    [registrations]
  );

  return {
    events,
    registrations,
    eventsLoading,
    activeMainTab,
    setActiveMainTab,
    loadMemberRegs,
    getExistingRegistration,
  };
}
