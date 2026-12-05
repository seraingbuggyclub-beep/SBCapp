'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams } from 'next/navigation';
import { ShieldCheck, AlertTriangle, RefreshCw, Loader2 } from 'lucide-react';
import { checkInMember } from '../actions';
import { usePresenceZone } from '../contexts/PresenceZoneContext';
import {
  checkInPayloadSchema,
  GEOFENCE_RADIUS_METERS,
  markCheckedInToday,
  verifyClubGeofence,
} from '../utils/geofence';
import { getCheckInPreferences } from '../utils/preferences';
import { PresenceSession, getErrorMessage } from '@/types/models';

interface AutoScanBannerProps {
  memberId: string;
  onValidated?: (session: PresenceSession | null) => void;
}

type ScanStatus = 'scanning' | 'validated' | 'out_of_zone' | 'error';

export default function AutoScanBanner({ memberId, onValidated }: AutoScanBannerProps) {
  const searchParams = useSearchParams();
  const isAutoScan = searchParams.get('auto') === '1';
  const presenceContext = usePresenceZone();

  const [status, setStatus] = useState<ScanStatus>('scanning');
  const [distance, setDistance] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isMountedRef = useRef(true);
  const runningRef = useRef(false);

  const runScan = useCallback(async () => {
    if (!isAutoScan || runningRef.current) return;
    runningRef.current = true;

    if (isMountedRef.current) {
      setStatus('scanning');
      setErrorMessage(null);
    }

    try {
      const gps = await verifyClubGeofence({
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: 0,
      });

      if (!isMountedRef.current) return;
      setDistance(gps.distance);

      if (!gps.isInZone) {
        setStatus('out_of_zone');
        setErrorMessage(
          `Position détectée à ${gps.distance} m du terrain (rayon autorisé : ${GEOFENCE_RADIUS_METERS} m).`
        );
        return;
      }

      const prefs = getCheckInPreferences(memberId);
      const parsed = checkInPayloadSchema.safeParse({
        member_id: memberId,
        check_in_type: 'auto',
        latitude: gps.latitude,
        longitude: gps.longitude,
        is_public: prefs.isPublic,
      });

      if (!parsed.success) {
        setStatus('error');
        setErrorMessage(parsed.error.issues[0]?.message || 'Données de validation invalides.');
        return;
      }

      const { data, error } = await checkInMember(parsed.data);
      if (!isMountedRef.current) return;

      if (error) {
        setStatus('error');
        setErrorMessage(error);
        return;
      }

      markCheckedInToday();
      setStatus('validated');
      await presenceContext.refreshPresence();
      onValidated?.(data);
    } catch (err: unknown) {
      if (!isMountedRef.current) return;
      setStatus('error');
      setErrorMessage(getErrorMessage(err));
    } finally {
      runningRef.current = false;
    }
  }, [isAutoScan, memberId, onValidated, presenceContext]);

  useEffect(() => {
    isMountedRef.current = true;
    if (isAutoScan) {
      runScan();
    }
    return () => {
      isMountedRef.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAutoScan]);

  if (!isAutoScan) return null;

  if (status === 'scanning') {
    return (
      <div className="p-5 rounded-xl border-2 border-primary/60 bg-primary/10 flex items-center gap-4">
        <Loader2 className="w-7 h-7 text-primary animate-spin shrink-0" />
        <div>
          <p className="font-anybody font-black text-sm uppercase tracking-wide text-white">
            Vérification de sécurité FBA en cours...
          </p>
          <p className="text-xs font-mono text-foreground/70 mt-0.5">
            Acquisition GPS haute précision en cours. Veuillez patienter quelques secondes.
          </p>
        </div>
      </div>
    );
  }

  if (status === 'validated') {
    return (
      <div className="p-5 rounded-xl border-2 border-success bg-success/15 shadow-[0_0_25px_rgba(34,197,94,0.25)] flex items-center gap-4">
        <div className="w-11 h-11 rounded-full bg-success/20 border border-success flex items-center justify-center shrink-0 text-success">
          <ShieldCheck className="w-6 h-6" />
        </div>
        <div>
          <p className="font-anybody font-black text-base md:text-lg uppercase tracking-tight text-success">
            ENREGISTREMENT VALIDÉ — Vous êtes couvert par la FBA
          </p>
          <p className="text-xs font-mono text-white/80 mt-0.5">
            Présence confirmée par scan QR Code{distance !== null ? ` (${distance} m du terrain)` : ''}.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-5 rounded-xl border-2 border-secondary bg-secondary/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="flex items-start gap-3">
        <AlertTriangle className="w-6 h-6 text-secondary shrink-0 mt-0.5" />
        <div>
          <p className="font-anybody font-black text-sm uppercase tracking-wide text-white">
            {status === 'out_of_zone' ? 'Hors zone autorisée (150 m)' : 'Erreur de géolocalisation'}
          </p>
          <p className="text-xs font-mono text-foreground/80 mt-1">
            {errorMessage || 'Impossible de valider votre position GPS.'}
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={runScan}
        className="px-4 py-2.5 bg-primary text-black font-anybody font-extrabold uppercase text-xs tracking-wider border border-black hover:bg-secondary hover:text-white transition-all sport-skew shadow-[3px_3px_0px_#000] cursor-pointer shrink-0"
      >
        <span className="transform skew-x-8 flex items-center gap-1.5">
          <RefreshCw className="w-3.5 h-3.5" />
          Réessayer le scan
        </span>
      </button>
    </div>
  );
}
