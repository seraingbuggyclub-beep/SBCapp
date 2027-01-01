import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { getPublicActivePresences } from '@/modules/presence/actions';
import { getPinnedAnnouncement } from '@/modules/announcements/actions';
import { getTracks } from '@/modules/tracks/actions';
import { getUpcomingTrackReservations } from '@/modules/events/params-actions';
import PinnedBriefBanner from '@/modules/announcements/components/PinnedBriefBanner';
import PresenceList from '@/modules/presence/components/PresenceList';
import FbaDisclaimer from '@/modules/presence/components/FbaDisclaimer';
import { Trophy, Shield, MapPin, Key, Radio, Navigation, UserCheck, LockOpen } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { getActivePublicMembershipPricing, getClubMembershipPricing, getMemberMembershipPayment } from '@/modules/payments/actions';
import LockCodeWidget from '@/modules/admin/components/LockCodeWidget';
import EventsCalendarView from '@/modules/events/components/EventsCalendarView';
import TracksLiveStatus from '@/modules/tracks/components/TracksLiveStatus';
import MemberQrCodeCard from '@/modules/members/components/MemberQrCodeCard';
import MembershipPromoBanner from '@/modules/payments/components/MembershipPromoBanner';
import BecomeMemberBanner from '@/modules/payments/components/BecomeMemberBanner';
import PendingMembershipBanner from '@/modules/payments/components/PendingMembershipBanner';
import { getHomePodiumSlides } from '@/modules/podium/actions/podium-public-actions';
import HomePodiumCarousel from '@/modules/podium/components/HomePodiumCarousel';

export const revalidate = 0; // Force SSR

export default async function LandingPage() {
  const supabase = await createClient();

  const [
    { data: activePresences },
    { data: pinnedAnnouncement },
    { data: { user } },
    { data: pricing, isPreregistration },
    { data: initialTracks },
    { events: initialUpcomingEvents },
    podiumSlides,
  ] = await Promise.all([
    getPublicActivePresences(),
    getPinnedAnnouncement(),
    supabase.auth.getUser(),
    getActivePublicMembershipPricing(),
    getTracks(),
    getUpcomingTrackReservations(),
    getHomePodiumSlides(),
  ]);

  const currentYear = new Date().getFullYear();
  const nextYear = currentYear + 1;

  let profile = null;
  let currentYearPayment = null;
  let nextYearPricing = null;
  let nextYearPayment = null;

  if (user) {
    const [profileRes, curPaymentRes, nextPricingRes, nextPaymentRes] = await Promise.all([
      supabase.from('sbc_members').select('*').eq('id', user.id).single(),
      getMemberMembershipPayment(user.id, currentYear),
      getClubMembershipPricing(nextYear),
      getMemberMembershipPayment(user.id, nextYear),
    ]);

    profile = profileRes.data;
    currentYearPayment = curPaymentRes.data;
    nextYearPricing = nextPricingRes.data;
    nextYearPayment = nextPaymentRes.data;
  }

  const isPaidCurrentYear = currentYearPayment?.status === 'paid';
  const isPendingCurrentYear = currentYearPayment?.status === 'pending';

  return (
    <div className="w-full min-h-screen bg-background relative flex flex-col pb-16">
      {/* Background Carbon Overlay (CSS pur local, sans CDN externe) */}
      <div
        className="absolute inset-0 opacity-[0.04] pointer-events-none z-0"
        style={{
          backgroundImage:
            'radial-gradient(#ffffff 0.75px, transparent 0.75px), radial-gradient(#ffffff 0.75px, #131313 0.75px)',
          backgroundSize: '8px 8px',
          backgroundPosition: '0 0, 4px 4px',
        }}
      />

      {/* Hero Full-Width Immersive Section */}
      <section className="relative w-full h-130 flex items-center overflow-hidden border-b border-[#353535] z-10 bg-black">
        {/* Immersive background action photo */}
        <Image
          src="/hero-bg.webp"
          alt="Piste du Seraing Buggy Club"
          fill
          priority
          sizes="100vw"
          className="object-cover object-[20%_center] md:object-center"
        />
        {/* Darkening overlay gradient so the text on the right pops */}
        <div className="absolute inset-0 bg-linear-to-r from-black/35 via-black/60 to-black/95 md:bg-linear-to-r md:from-transparent md:via-black/50 md:to-black/95" />

        {/* Content Container (Right-aligned text) */}
        <div className="relative w-full max-w-6xl mx-auto px-6 flex flex-col items-end text-right z-20">
          <div className="max-w-xl space-y-4 md:space-y-6">
            {/* Badge */}
            <div>
              <span className="inline-block bg-primary text-black font-anybody font-black text-[11px] px-3.5 py-1.5 uppercase tracking-wider sport-skew shadow-[3px_3px_0px_#000]">
                <span className="transform skew-x-8 block font-black">Seraing Buggy Club</span>
              </span>
            </div>

            {/* Title */}
            <h1 className="font-anybody font-black text-4xl md:text-6xl uppercase tracking-tighter sport-skew leading-none text-white select-none">
              PISTE TOUT-TERRAIN <br />
              <span className="text-primary font-black">SERAING BUGGY CLUB</span>
            </h1>

            {/* Description */}
            <p className="text-xs md:text-sm text-foreground/80 leading-relaxed font-sans max-w-md ml-auto">
              Bienvenue sur l&apos;appli officielle du SBC. Pense à pointer ta présence avant de prendre la piste pour rouler en toute sécurité et être couvert par l&apos;assurance FBA.
            </p>

            {/* Lock code fetched on demand via protected server action */}
            <LockCodeWidget realUserProfile={profile} />

            {/* CTA Buttons */}
            <div className="pt-2 flex gap-3 justify-end">
              <Link
                href="/check-in"
                className="px-5 py-3 bg-primary text-black font-anybody font-black uppercase text-xs tracking-wider border border-black hover:bg-secondary hover:text-white transition-all sport-skew flex items-center gap-2 shadow-[4px_4px_0px_#000] cursor-pointer"
              >
                <span className="transform skew-x-8 flex items-center gap-1.5">
                  <Navigation className="w-4 h-4" />
                  S'enregistrer sur le terrain
                </span>
              </Link>
              <Link
                href="/dashboard"
                className="px-5 py-3 bg-surface border-2 border-primary/20 text-white font-anybody font-black uppercase text-xs tracking-wider hover:border-primary transition-all sport-skew flex items-center gap-2 shadow-[4px_4px_0px_#000] cursor-pointer"
              >
                <span className="transform skew-x-8 flex items-center gap-1.5">
                  <UserCheck className="w-4 h-4 text-primary" />
                  Espace Pilote
                </span>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Pinned Brief Announcement Banner */}
      <PinnedBriefBanner announcement={pinnedAnnouncement} />

      {/* Main content in a centered container */}
      <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8 relative z-10">
        
        {/* Live Track Status & Weather */}
        <section>
          <TracksLiveStatus
            initialTracks={initialTracks}
            initialUpcomingEvents={initialUpcomingEvents}
          />
        </section>

        {/* Podium Top 3 Carousel (auto-masqué si aucun classement publié) */}
        {podiumSlides.length > 0 && (
          <section>
            <HomePodiumCarousel slides={podiumSlides} />
          </section>
        )}

        {/* Encart Devenir Membre / Demande en attente (basé sur membership_payments currentYear) */}
        {isPendingCurrentYear ? (
          <PendingMembershipBanner year={currentYear} />
        ) : !isPaidCurrentYear ? (
          <>
            <BecomeMemberBanner year={currentYear} isAuthenticated={Boolean(user)} />
            <MembershipPromoBanner
              year={pricing.year}
              priceWithFba={pricing.price_with_fba}
              priceWithoutFba={pricing.price_without_fba}
              isPreregistration={isPreregistration}
            />
          </>
        ) : null}

        {/* Pilote Pass & Pilotes en Piste (Grille 50/50) */}
        <section className={profile ? "grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch" : "max-w-3xl mx-auto"}>
          {profile && (
            <MemberQrCodeCard
              member={profile}
              nextYear={nextYear}
              nextYearPricing={nextYearPricing}
              nextYearPayment={nextYearPayment}
            />
          )}
          <PresenceList presences={activePresences || []} />
        </section>

        {/* FBA Insurance Warning */}
        <section>
          <FbaDisclaimer />
        </section>

        {/* Interactive Club Events & Belgian Holidays Calendar */}
        <section className="w-full pt-4">
          <EventsCalendarView initialTracks={initialTracks} />
        </section>
      </div>
    </div>
  );
}
