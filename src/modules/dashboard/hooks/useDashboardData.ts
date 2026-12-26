'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { getActiveEvents, getMemberRegistrations } from '@/modules/events/actions';
import {
  getActivePublicMembershipPricing,
  getClubMembershipPricing,
  getMemberClubLockCode,
  getMemberMembershipPayment,
} from '@/modules/payments/actions';
import {
  ClubEvent,
  MemberProfile,
  MembershipPaymentItem,
  MembershipPricing,
  getErrorMessage,
} from '@/types/models';
import { getLatestSuccessfulFbaSyncAt } from '@/modules/members/fba/fba-ack-actions';
import { MemberRegistrationItem } from '../components/DashboardEventsAndDocs';

interface UseDashboardDataParams {
  activeUserId: string | undefined;
  isSimulated: boolean;
  isPaid: boolean;
  canSeeLockCode: boolean;
  effectiveProfile: MemberProfile | null;
}

export function useDashboardData({
  activeUserId,
  isSimulated,
  isPaid,
  canSeeLockCode,
  effectiveProfile,
}: UseDashboardDataParams) {
  const [registrations, setRegistrations] = useState<MemberRegistrationItem[]>([]);
  const [, setUpcomingEvents] = useState<ClubEvent[]>([]);
  const [lockCode, setLockCode] = useState<string | null>(null);
  const [, setDataLoading] = useState(false);

  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [paymentTargetYear, setPaymentTargetYear] = useState<number>(new Date().getFullYear());
  const [activePublicYear, setActivePublicYear] = useState<number>(new Date().getFullYear());
  const [memberPayment, setMemberPayment] = useState<MembershipPaymentItem | null>(null);
  const [nextYearPayment, setNextYearPayment] = useState<MembershipPaymentItem | null>(null);
  const [nextYearPricing, setNextYearPricing] = useState<MembershipPricing | null>(null);
  const [latestFbaSyncAt, setLatestFbaSyncAt] = useState<string | null>(null);

  const isMountedRef = useRef(true);
  const autoOpenedPaymentRef = useRef(false);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const loadMemberData = useCallback(
    async (userId: string) => {
      setDataLoading(true);
      try {
        const [{ data: regsData }, { data: eventsData }, lockRes] = await Promise.all([
          getMemberRegistrations(userId),
          getActiveEvents(),
          canSeeLockCode
            ? getMemberClubLockCode()
            : Promise.resolve({ lockCode: null, error: null }),
        ]);

        if (isMountedRef.current) {
          setRegistrations((regsData || []) as unknown as MemberRegistrationItem[]);
          const regs = (regsData || []) as unknown as Array<{ event_id: string }>;
          const registeredEventIds = regs.map((r) => r.event_id);
          setUpcomingEvents((eventsData || []).filter((e) => !registeredEventIds.includes(e.id)));
          setLockCode(lockRes.lockCode || null);
        }
      } catch (err: unknown) {
        console.error('Erreur chargement dashboard:', getErrorMessage(err));
      } finally {
        if (isMountedRef.current) {
          setDataLoading(false);
        }
      }
    },
    [canSeeLockCode]
  );

  useEffect(() => {
    if (!activeUserId) {
      setMemberPayment(null);
      setNextYearPayment(null);
      setNextYearPricing(null);
      return;
    }

    const currentYear = new Date().getFullYear();
    const renewParam =
      typeof window !== 'undefined'
        ? Number(new URLSearchParams(window.location.search).get('renew'))
        : NaN;
    const hasRenewParam = Number.isInteger(renewParam) && renewParam >= currentYear;

    Promise.all([
      getMemberMembershipPayment(activeUserId, currentYear),
      getMemberMembershipPayment(activeUserId, currentYear + 1),
      getClubMembershipPricing(currentYear + 1),
      getActivePublicMembershipPricing(),
      getLatestSuccessfulFbaSyncAt(),
    ]).then(([curRes, nextRes, nextPricingRes, activePublicRes, fbaSyncAt]) => {
      if (!isMountedRef.current) return;
      setMemberPayment(curRes.data);
      setNextYearPayment(nextRes.data);
      setNextYearPricing(nextPricingRes.data);
      setLatestFbaSyncAt(fbaSyncAt);
      const targetActiveYear = activePublicRes.data?.year || currentYear;
      setActivePublicYear(targetActiveYear);
      setPaymentTargetYear(targetActiveYear);

      if (hasRenewParam && !autoOpenedPaymentRef.current) {
        autoOpenedPaymentRef.current = true;
        setPaymentTargetYear(renewParam);
        setPaymentModalOpen(true);
        return;
      }

      if (
        !curRes.data &&
        !nextRes.data &&
        !isSimulated &&
        effectiveProfile?.payment_status === 'pending' &&
        (effectiveProfile?.role === 'member' || effectiveProfile?.membership_choice === 'annual') &&
        !autoOpenedPaymentRef.current
      ) {
        autoOpenedPaymentRef.current = true;
        setPaymentTargetYear(targetActiveYear);
        setPaymentModalOpen(true);
      }
    });
  }, [
    activeUserId,
    isSimulated,
    effectiveProfile?.payment_status,
    effectiveProfile?.membership_choice,
    effectiveProfile?.role,
  ]);

  useEffect(() => {
    if (activeUserId && isPaid) {
      if (isSimulated) setLockCode(null);
      loadMemberData(activeUserId);
    } else {
      setRegistrations([]);
      setUpcomingEvents([]);
      setLockCode(null);
    }
  }, [activeUserId, isSimulated, isPaid, loadMemberData]);

  return {
    registrations,
    lockCode,
    paymentModalOpen,
    setPaymentModalOpen,
    paymentTargetYear,
    setPaymentTargetYear,
    activePublicYear,
    memberPayment,
    nextYearPayment,
    nextYearPricing,
    latestFbaSyncAt,
  };
}
