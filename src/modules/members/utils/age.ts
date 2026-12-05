/**
 * Calcule l'âge exact en années à partir d'une date de naissance (YYYY-MM-DD).
 */
export function calculateAge(birthDate?: string | null): number | null {
  if (!birthDate) return null;
  const dob = new Date(birthDate);
  if (Number.isNaN(dob.getTime())) return null;

  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const monthDiff = today.getMonth() - dob.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < dob.getDate())) {
    age--;
  }
  return age >= 0 ? age : null;
}

/**
 * Retourne true si le membre est mineur (< 18 ans).
 */
export function isMinorAge(birthDate?: string | null): boolean {
  const age = calculateAge(birthDate);
  return age !== null && age < 18;
}

/**
 * Retourne true si le membre est sous le seuil belge du consentement numérique (< 13 ans).
 */
export function isUnderDigitalConsentAge(birthDate?: string | null): boolean {
  const age = calculateAge(birthDate);
  return age !== null && age < 13;
}
