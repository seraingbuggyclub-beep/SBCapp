const SIMULATOR_TEST_EMAILS = new Set([
  'test.membre@sbc.com',
  'test.admin@sbc.com',
  'test.visiteur@sbc.com',
  'test.unjour@sbc.com',
]);

/**
 * Identifie les comptes de test du simulateur (conservés en base, exclus des impressions/exports).
 */
export function isSimulatorTestAccount(email?: string | null): boolean {
  if (!email) return false;
  return SIMULATOR_TEST_EMAILS.has(email.trim().toLowerCase());
}
