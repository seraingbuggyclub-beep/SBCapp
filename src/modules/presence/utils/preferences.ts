import { z } from 'zod';

export const checkInPreferencesSchema = z.object({
  mode: z.enum(['auto', 'manual']),
  isPublic: z.boolean(),
});

export type CheckInPreferences = z.infer<typeof checkInPreferencesSchema>;

export const DEFAULT_CHECKIN_PREFERENCES: CheckInPreferences = {
  mode: 'auto',
  isPublic: true,
};

function getPreferencesStorageKey(memberId?: string): string {
  return memberId ? `sbc_checkin_prefs_${memberId}` : 'sbc_checkin_prefs';
}

/**
 * Lit les préférences de check-in depuis localStorage avec validation Zod.
 * Retourne { mode: 'auto', isPublic: true } par défaut.
 */
export function getCheckInPreferences(memberId?: string): CheckInPreferences {
  if (typeof window === 'undefined') return DEFAULT_CHECKIN_PREFERENCES;

  try {
    const raw = window.localStorage.getItem(getPreferencesStorageKey(memberId));
    if (!raw) return DEFAULT_CHECKIN_PREFERENCES;

    const parsed = checkInPreferencesSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : DEFAULT_CHECKIN_PREFERENCES;
  } catch {
    return DEFAULT_CHECKIN_PREFERENCES;
  }
}

/**
 * Sauvegarde les préférences de check-in dans localStorage après validation Zod.
 */
export function saveCheckInPreferences(
  prefs: CheckInPreferences,
  memberId?: string
): void {
  if (typeof window === 'undefined') return;

  const parsed = checkInPreferencesSchema.safeParse(prefs);
  if (!parsed.success) return;

  try {
    window.localStorage.setItem(
      getPreferencesStorageKey(memberId),
      JSON.stringify(parsed.data)
    );
  } catch {
    // Silencieux si localStorage indisponible
  }
}
