'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { checkInMember, checkOutMember } from '../actions';
import { usePresenceZone } from '../contexts/PresenceZoneContext';
import { markCheckedInToday, verifyClubGeofence } from '../utils/geofence';
import { getCheckInPreferences, saveCheckInPreferences } from '../utils/preferences';
import { PresenceSession, getErrorMessage } from '@/types/models';

export function useCheckInControls(
  memberId: string,
  initialPresence: PresenceSession | null
) {
  const presenceContext = usePresenceZone();
  const [presence, setPresence] = useState<PresenceSession | null>(initialPresence);
  const [checkInType, setCheckInType] = useState<'auto' | 'manual'>(
    () => getCheckInPreferences(memberId).mode
  );
  const [isPublic, setIsPublic] = useState<boolean>(
    () => getCheckInPreferences(memberId).isPublic
  );
  const [loading, setLoading] = useState(false);
  const [geolocating, setGeolocating] = useState(false);
  const [statusLog, setStatusLog] = useState<string[]>([]);
  const [distance, setDistance] = useState<number | null>(null);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [insideGeofence, setInsideGeofence] = useState<boolean | null>(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (presenceContext.activePresence !== undefined) {
      setPresence(presenceContext.activePresence);
    }
  }, [presenceContext.activePresence]);

  const logStatus = (msg: string) => {
    if (isMountedRef.current) {
      setStatusLog((prev) => [
        `[${new Date().toLocaleTimeString('fr-BE')}] ${msg}`,
        ...prev.slice(0, 4),
      ]);
    }
  };

  const verifyLocation = useCallback(async () => {
    if (isMountedRef.current) setGeolocating(true);
    logStatus('Recherche des coordonnées GPS...');
    try {
      const gps = await verifyClubGeofence({
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0,
      });
      if (!isMountedRef.current) return null;

      setCoords({ lat: gps.latitude, lng: gps.longitude });
      setDistance(gps.distance);
      setInsideGeofence(gps.isInZone);
      logStatus(`GPS trouvé. Distance du club : ${gps.distance}m.`);
      logStatus(
        gps.isInZone
          ? '[OK] Vous êtes dans la zone autorisée (Seraing Buggy Club).'
          : '[HORS ZONE] Vous êtes hors zone (limite 150m).'
      );
      return { lat: gps.latitude, lng: gps.longitude, inside: gps.isInZone };
    } catch (err: unknown) {
      logStatus(`Erreur GPS : ${getErrorMessage(err)}`);
      return null;
    } finally {
      if (isMountedRef.current) setGeolocating(false);
    }
  }, []);

  const handleCheckIn = useCallback(
    async (latitude?: number, longitude?: number, typeOverride?: 'manual' | 'auto') => {
      setLoading(true);
      const finalType = typeOverride || checkInType;
      try {
        const { data, error } = await checkInMember({
          member_id: memberId,
          check_in_type: finalType,
          latitude,
          longitude,
          is_public: isPublic,
        });
        if (error) {
          logStatus(`Erreur d'enregistrement : ${error}`);
        } else {
          markCheckedInToday();
          setPresence((data as PresenceSession) || null);
          logStatus(`[OK] Présence validée en mode ${finalType === 'auto' ? 'Automatique' : 'Manuel'}.`);
          await presenceContext.refreshPresence();
        }
      } catch (err: unknown) {
        logStatus(`Erreur système : ${getErrorMessage(err)}`);
      } finally {
        if (isMountedRef.current) setLoading(false);
      }
    },
    [checkInType, memberId, isPublic, presenceContext]
  );

  useEffect(() => {
    if (checkInType === 'auto' && !presence) {
      logStatus('Mode Auto actif. Lancement du radar de zone...');
      verifyLocation().then((loc) => {
        if (loc?.inside) {
          logStatus('Validation radar positive. Enregistrement automatique...');
          handleCheckIn(loc.lat, loc.lng, 'auto');
        }
      });
    }
  }, [checkInType, presence, verifyLocation, handleCheckIn]);

  const handleModeChange = (nextMode: 'auto' | 'manual') => {
    setCheckInType(nextMode);
    saveCheckInPreferences({ mode: nextMode, isPublic }, memberId);
  };

  const handleVisibilityToggle = () => {
    const nextPublic = !isPublic;
    setIsPublic(nextPublic);
    saveCheckInPreferences({ mode: checkInType, isPublic: nextPublic }, memberId);
  };

  const triggerManualCheckIn = async () => {
    logStatus('Lancement du check-in manuel...');
    const loc = await verifyLocation();
    if (loc?.inside) {
      await handleCheckIn(loc.lat, loc.lng, 'manual');
    } else if (loc) {
      logStatus('Check-in manuel bloqué : Vous devez être sur place (rayon 150m).');
    } else {
      logStatus('GPS indisponible. Autorisation exceptionnelle sans coordonnées.');
      await handleCheckIn(undefined, undefined, 'manual');
    }
  };

  const handleCheckOut = async () => {
    if (!presence) return;
    setLoading(true);
    logStatus('Déconnexion du site...');
    try {
      const { error } = await checkOutMember(presence.id);
      if (error) {
        logStatus(`Erreur check-out : ${error}`);
      } else {
        setPresence(null);
        setDistance(null);
        setCoords(null);
        setInsideGeofence(null);
        logStatus("[CHECK-OUT] Check-out effectué. Vous n'êtes plus encodé sur le site.");
        await presenceContext.refreshPresence();
      }
    } catch (err: unknown) {
      logStatus(`Erreur système : ${getErrorMessage(err)}`);
    } finally {
      if (isMountedRef.current) setLoading(false);
    }
  };

  return {
    presence,
    checkInType,
    isPublic,
    loading,
    geolocating,
    statusLog,
    distance,
    coords,
    insideGeofence,
    verifyLocation,
    handleModeChange,
    handleVisibilityToggle,
    triggerManualCheckIn,
    handleCheckOut,
  };
}
