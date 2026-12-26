const SIMULATOR_TEST_EMAILS = new Set([
  'test.membre@sbc.com',
  'test.admin@sbc.com',
  'test.visiteur@sbc.com',
  'test.unjour@sbc.com',
]);

const SIMULATOR_TEST_LICENSES = new Set([
  'SBC-DAILY',
  'SBC-MEMBER',
  'SBC-REFERENT',
  'SBC-VISITOR',
]);

const SIMULATOR_EMAIL_PATTERN = /^test\.[^@]+@sbc\.com$/i;

export interface TestAccountCandidate {
  email?: string | null;
  license_number?: string | null;
  fba_license_number?: string | null;
}

/**
 * Identifie les comptes de test du simulateur (conservés en base, exclus des synchros FBA,
 * listes/compteurs admin et impressions/exports).
 * Accepte soit un email (rétrocompatibilité), soit un objet membre partiel.
 */
export function isSimulatorTestAccount(
  memberOrEmail?: string | TestAccountCandidate | null
): boolean {
  if (!memberOrEmail) return false;

  if (typeof memberOrEmail === 'string') {
    const email = memberOrEmail.trim().toLowerCase();
    return SIMULATOR_TEST_EMAILS.has(email) || SIMULATOR_EMAIL_PATTERN.test(email);
  }

  const email = (memberOrEmail.email || '').trim().toLowerCase();
  if (email && (SIMULATOR_TEST_EMAILS.has(email) || SIMULATOR_EMAIL_PATTERN.test(email))) {
    return true;
  }

  const license = (memberOrEmail.license_number || '').trim().toUpperCase();
  const fbaLicense = (memberOrEmail.fba_license_number || '').trim().toUpperCase();
  return SIMULATOR_TEST_LICENSES.has(license) || SIMULATOR_TEST_LICENSES.has(fbaLicense);
}
