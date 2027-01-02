'use client';

import React from 'react';
import { useSimulation } from '@/modules/admin/contexts/SimulationContext';
import BecomeMemberBanner from '@/modules/payments/components/BecomeMemberBanner';
import PendingMembershipBanner from '@/modules/payments/components/PendingMembershipBanner';
import MembershipPromoBanner from '@/modules/payments/components/MembershipPromoBanner';

interface HomeMembershipBannersProps {
  currentYear: number;
  isAuthenticated: boolean;
  isPaidServer: boolean;
  isPendingServer: boolean;
  pricingYear: number;
  priceWithFba: number;
  priceWithoutFba: number;
  isPreregistration: boolean;
}

export default function HomeMembershipBanners({
  currentYear,
  isAuthenticated,
  isPaidServer,
  isPendingServer,
  pricingYear,
  priceWithFba,
  priceWithoutFba,
  isPreregistration,
}: HomeMembershipBannersProps) {
  const { simulatedProfile } = useSimulation();

  let isPaid = isPaidServer;
  let isPending = isPendingServer;

  if (simulatedProfile) {
    if (simulatedProfile.role === 'visitor' || simulatedProfile.role === 'daily_member') {
      isPaid = false;
      isPending = simulatedProfile.payment_status === 'pending' && simulatedProfile.membership_choice === 'annual';
    } else if (simulatedProfile.payment_status === 'paid') {
      isPaid = true;
      isPending = false;
    } else if (simulatedProfile.payment_status === 'pending') {
      isPaid = false;
      isPending = true;
    } else {
      isPaid = false;
      isPending = false;
    }
  }

  if (isPending) {
    return <PendingMembershipBanner year={currentYear} />;
  }

  if (!isPaid) {
    return (
      <>
        <BecomeMemberBanner year={currentYear} isAuthenticated={isAuthenticated || Boolean(simulatedProfile)} />
        <MembershipPromoBanner
          year={pricingYear}
          priceWithFba={priceWithFba}
          priceWithoutFba={priceWithoutFba}
          isPreregistration={isPreregistration}
        />
      </>
    );
  }

  return null;
}
