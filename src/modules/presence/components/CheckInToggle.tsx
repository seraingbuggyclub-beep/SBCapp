'use client';

import React from 'react';
import { ToggleLeft, ToggleRight, Radio, Compass, Navigation, LogOut } from 'lucide-react';
import { useCheckInControls } from '../hooks/useCheckInControls';
import RadarTelemetryConsole from './RadarTelemetryConsole';
import { PresenceSession } from '@/types/models';

interface CheckInToggleProps {
  memberId: string;
  initialPresence: PresenceSession | null;
}

export default function CheckInToggle({ memberId, initialPresence }: CheckInToggleProps) {
  const {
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
  } = useCheckInControls(memberId, initialPresence);

  return (
    <div className="w-full space-y-6">
      {/* Statut principal et commandes */}
      <div className="premium-card p-6 rounded-lg border border-[#353535]">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-full flex items-center justify-center ${
                presence
                  ? 'bg-success/15 text-success border border-success/30'
                  : 'bg-primary/10 text-primary border border-primary/20'
              }`}
            >
              {presence ? (
                <Radio className="w-5 h-5 animate-pulse" />
              ) : (
                <Compass className={`w-5 h-5 ${geolocating ? 'animate-spin' : ''}`} />
              )}
            </div>
            <div>
              <h3 className="font-anybody font-black text-base text-white uppercase tracking-tight sport-skew">
                {presence ? 'Statut : Sur Site' : 'Statut : Hors Site'}
              </h3>
              <p className="text-[11px] text-foreground/50 font-mono">
                {presence
                  ? `Check-in enregistré à ${new Date(presence.check_in_time).toLocaleTimeString('fr-BE', { hour: '2-digit', minute: '2-digit' })}`
                  : 'Enregistrez votre présence pour être couvert par la FBA'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 font-mono text-xs w-full md:w-auto justify-end">
            <span className="text-foreground/40">Visibilité publique :</span>
            <button
              onClick={handleVisibilityToggle}
              disabled={loading || !!presence}
              className="flex items-center text-primary disabled:opacity-50 cursor-pointer"
            >
              {isPublic ? (
                <ToggleRight className="w-8 h-8 text-primary" />
              ) : (
                <ToggleLeft className="w-8 h-8 text-foreground/30" />
              )}
              <span className="ml-1 text-[11px] font-bold">
                {isPublic ? 'Visible' : 'Masqué'}
              </span>
            </button>
          </div>
        </div>

        {/* Boutons d'actions */}
        <div className="mt-6 flex flex-col sm:flex-row gap-4 items-center">
          {presence ? (
            <button
              onClick={handleCheckOut}
              disabled={loading}
              className="w-full sm:w-auto px-6 py-2.5 bg-secondary text-white font-anybody font-extrabold uppercase text-xs tracking-wider border border-black hover:bg-red-700 transition-all sport-skew shadow-[3px_3px_0px_#000] cursor-pointer"
            >
              <span className="transform skew-x-8 flex items-center gap-1.5 justify-center">
                <LogOut className="w-4 h-4" />
                Signaler mon départ (Check-out)
              </span>
            </button>
          ) : (
            <div className="flex flex-col sm:flex-row gap-3 w-full">
              <div className="grid grid-cols-2 p-1 bg-surface-dim rounded border border-[#353535] sm:max-w-70">
                <button
                  onClick={() => handleModeChange('auto')}
                  className={`px-3 py-1.5 text-xs font-mono rounded font-bold uppercase transition-all ${
                    checkInType === 'auto'
                      ? 'bg-primary text-black'
                      : 'text-foreground/50 hover:text-white'
                  }`}
                >
                  Automatique
                </button>
                <button
                  onClick={() => handleModeChange('manual')}
                  className={`px-3 py-1.5 text-xs font-mono rounded font-bold uppercase transition-all ${
                    checkInType === 'manual'
                      ? 'bg-primary text-black'
                      : 'text-foreground/50 hover:text-white'
                  }`}
                >
                  Manuel
                </button>
              </div>

              {checkInType === 'manual' ? (
                <button
                  onClick={triggerManualCheckIn}
                  disabled={loading || geolocating}
                  className="w-full sm:w-auto px-6 py-2.5 bg-primary text-black font-anybody font-extrabold uppercase text-xs tracking-wider border border-black hover:bg-secondary hover:text-white transition-all sport-skew shadow-[3px_3px_0px_#000] cursor-pointer disabled:opacity-50"
                >
                  <span className="transform skew-x-8 flex items-center gap-1.5 justify-center">
                    <Navigation className="w-4 h-4" />
                    Valider ma présence (150m)
                  </span>
                </button>
              ) : (
                <button
                  onClick={() => verifyLocation()}
                  disabled={loading || geolocating}
                  className="w-full sm:w-auto px-6 py-2.5 bg-[#222] text-white font-anybody font-extrabold uppercase text-xs tracking-wider border border-[#353535] hover:bg-[#333] transition-all sport-skew shadow-[3px_3px_0px_#000] cursor-pointer disabled:opacity-50"
                >
                  <span className="transform skew-x-8 flex items-center gap-1.5 justify-center">
                    <Navigation className={`w-4 h-4 ${geolocating ? 'animate-spin' : ''}`} />
                    Relancer le Radar Auto
                  </span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      <RadarTelemetryConsole
        coords={coords}
        distance={distance}
        insideGeofence={insideGeofence}
        statusLog={statusLog}
      />
    </div>
  );
}
