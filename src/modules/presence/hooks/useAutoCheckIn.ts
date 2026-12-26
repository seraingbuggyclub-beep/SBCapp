'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { usePresenceZone } from '../contexts/PresenceZoneContext';
import { checkInMember } from '../actions';
import {
  checkInPayloadSchema,
  hasCheckedInToday,
  markCheckedInToday,
  verifyClubGeofence,
} from '../utils/geofence';
import { getCheckInPreferences } from '../utils/preferences';

const TOAST_DURATION_MS = 5000;

export function useAutoCheckIn() {
  const { user, profile, loading: authLoading, hasAcceptedAgreements } = useAuth();
  const { isCheckedIn, loadingPresence, refreshPresence } = usePresenceZone();

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const inFlightRef = useRef(false);
  const isMountedRef = useRef(true);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const dismissToast = useCallback(() => {
    setToastMessage(null);
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
  }, []);

  const showToast = useCallback((message: string) => {
    if (!isMountedRef.current) return;
    setToastMessage(message);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      if (isMountedRef.current) setToastMessage(null);
    }, TOAST_DURATION_MS);
  }, []);

  const runSilentCheckIn = useCallback(async () => {
    if (authLoading || loadingPresence || !user || !profile) return;
    if (profile.payment_status !== 'paid' || !hasAcceptedAgreements) return;
    if (isCheckedIn) {
      markCheckedInToday();
      return;
    }

    const prefs = getCheckInPreferences(user.id);
    if (prefs.mode === 'manual') return;
    if (hasCheckedInToday() || inFlightRef.current) return;

    inFlightRef.current = true;
    try {
      const gps = await verifyClubGeofence({
        enableHighAccuracy: true,
        timeout: 8000,
        maximumAge: 30000,
      });

      if (!isMountedRef.current || !gps.isInZone) return;

      const parsed = checkInPayloadSchema.safeParse({
        member_id: user.id,
        check_in_type: 'auto',
        latitude: gps.latitude,
        longitude: gps.longitude,
        is_public: prefs.isPublic,
      });

      if (!parsed.success) return;

      const { error } = await checkInMember(parsed.data);
      if (!error && isMountedRef.current) {
        markCheckedInToday();
        await refreshPresence();
        showToast('Présence FBA validée automatiquement');
      }
    } catch {
      // Échec silencieux si hors zone, GPS refusé ou indisponible
    } finally {
      inFlightRef.current = false;
    }
  }, [authLoading, loadingPresence, user, profile, hasAcceptedAgreements, isCheckedIn, refreshPresence, showToast]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    runSilentCheckIn();

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        runSilentCheckIn();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [runSilentCheckIn]);

  return { toastMessage, dismissToast };
}
