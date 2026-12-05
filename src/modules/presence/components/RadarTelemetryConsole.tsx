'use client';

import React from 'react';
import { SBC_LAT, SBC_LNG } from '../contexts/PresenceZoneContext';

interface RadarTelemetryConsoleProps {
  coords: { lat: number; lng: number } | null;
  distance: number | null;
  insideGeofence: boolean | null;
  statusLog: string[];
}

export default function RadarTelemetryConsole({
  coords,
  distance,
  insideGeofence,
  statusLog,
}: RadarTelemetryConsoleProps) {
  return (
    <div className="premium-card p-5 rounded-lg border border-[#353535]">
      <h4 className="font-anybody font-black text-xs uppercase tracking-wider text-white sport-skew mb-3">
        Console Radar &amp; Télémétrie GPS
      </h4>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
        <div className="p-3 rounded bg-surface-dim border border-[#353535]/65 font-mono text-[11px] space-y-1.5 text-foreground/75">
          <div>
            <span className="text-primary font-bold">Cible Club :</span> {SBC_LAT}, {SBC_LNG}
          </div>
          <div>
            <span className="text-primary font-bold">Votre position :</span>{' '}
            {coords ? `${coords.lat.toFixed(6)}, ${coords.lng.toFixed(6)}` : 'Indéterminée'}
          </div>
          <div>
            <span className="text-primary font-bold">Distance :</span>{' '}
            {distance !== null ? `${distance} mètres` : 'Calcul en cours'}
          </div>
          <div>
            <span className="text-primary font-bold">Zone :</span>{' '}
            {insideGeofence === null ? (
              'Non testé'
            ) : insideGeofence ? (
              <span className="text-success font-bold">DANS LE RAYON (150m)</span>
            ) : (
              <span className="text-secondary font-bold">HORS RAYON</span>
            )}
          </div>
        </div>

        {/* Logs en temps réel */}
        <div className="p-3 rounded bg-surface-dim border border-[#353535]/65 font-mono text-[10px] space-y-1 text-foreground/50 h-25 overflow-y-auto">
          {statusLog.length === 0 ? (
            <div className="italic">Radar passif. En attente d&apos;action...</div>
          ) : (
            statusLog.map((log, idx) => (
              <div key={idx} className="truncate">
                {log}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
