import { z } from 'zod';

// Coordonnées du terrain Seraing Buggy Club
export const SBC_LAT = 50.599627;
export const SBC_LNG = 5.529321;
export const GEOFENCE_RADIUS_METERS = 150;

export const gpsCoordsSchema = z.object({
  latitude: z.number().finite().min(-90).max(90),
  longitude: z.number().finite().min(-180).max(180),
});

export const checkInPayloadSchema = z.object({
  member_id: z.string().uuid('Identifiant membre invalide'),
  check_in_type: z.enum(['auto', 'manual']).optional(),
  latitude: z.number().finite().min(-90).max(90).optional(),
  longitude: z.number().finite().min(-180).max(180).optional(),
  is_public: z.boolean(),
});

export type GpsCoords = z.infer<typeof gpsCoordsSchema>;
export type CheckInPayload = z.infer<typeof checkInPayloadSchema>;

export interface GpsVerificationResult {
  latitude: number;
  longitude: number;
  distance: number;
  isInZone: boolean;
}

/**
 * Formule de Haversine : distance en mètres entre deux points GPS.
 */
export function calculateHaversineDistance(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371e3;
  const phi1 = (lat1 * Math.PI) / 180;
  const phi2 = (lat2 * Math.PI) / 180;
  const deltaPhi = ((lat2 - lat1) * Math.PI) / 180;
  const deltaLambda = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c;
}

/**
 * Clé localStorage datée du jour (ex: sbc_checkin_2026-12-05).
 */
export function getTodayCheckInStorageKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `sbc_checkin_${year}-${month}-${day}`;
}

export function hasCheckedInToday(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(getTodayCheckInStorageKey()) === '1';
  } catch {
    return false;
  }
}

export function markCheckedInToday(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getTodayCheckInStorageKey(), '1');
  } catch {
    // Silencieux si localStorage bloqué
  }
}

/**
 * Récupère la position GPS, la valide avec Zod et calcule la distance au terrain SBC.
 */
export function verifyClubGeofence(
  options: PositionOptions = { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
): Promise<GpsVerificationResult> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !navigator.geolocation) {
      reject(new Error('Géolocalisation non supportée par ce navigateur.'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const parsed = gpsCoordsSchema.safeParse({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        });

        if (!parsed.success) {
          reject(new Error('Coordonnées GPS invalides.'));
          return;
        }

        const { latitude, longitude } = parsed.data;
        const rawDistance = calculateHaversineDistance(latitude, longitude, SBC_LAT, SBC_LNG);
        const distance = Math.round(rawDistance);

        resolve({
          latitude,
          longitude,
          distance,
          isInZone: rawDistance <= GEOFENCE_RADIUS_METERS,
        });
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          reject(new Error('Accès GPS refusé. Autorisez la localisation dans votre navigateur.'));
        } else if (err.code === err.TIMEOUT) {
          reject(new Error('Délai dépassé lors de la recherche du signal GPS.'));
        } else {
          reject(new Error('Position GPS indisponible pour le moment.'));
        }
      },
      options
    );
  });
}
