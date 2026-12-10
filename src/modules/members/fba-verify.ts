'use server';

import { fetchAllFbaMembers, FbaScrapedMember } from './fba-sync';

export interface FbaVerificationResult {
  status: 'verified' | 'unverified_pending_review';
  matchedMember: FbaScrapedMember | null;
}

function normalizeLicense(value: string): string {
  return value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function normalizeName(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

/**
 * Vérifie une licence FBA par numéro de licence OU par Prénom + Nom.
 * Ne bloque jamais le flux en cas de timeout ou d'indisponibilité de fba-rc.be.
 */
export async function verifyFbaLicenseCandidate(params: {
  licenseNumber?: string | null;
  firstName?: string | null;
  lastName?: string | null;
}): Promise<FbaVerificationResult> {
  try {
    const allMembers = await fetchAllFbaMembers();
    if (!allMembers.length) {
      return { status: 'unverified_pending_review', matchedMember: null };
    }

    const targetLicense = params.licenseNumber ? normalizeLicense(params.licenseNumber) : '';
    if (targetLicense) {
      const byLicense = allMembers.find(
        (m) => m.licenseNumber && normalizeLicense(m.licenseNumber) === targetLicense
      );
      if (byLicense) {
        return { status: 'verified', matchedMember: byLicense };
      }
    }

    const normFirst = params.firstName ? normalizeName(params.firstName) : '';
    const normLast = params.lastName ? normalizeName(params.lastName) : '';
    if (normFirst && normLast) {
      const byName = allMembers.find((m) => {
        const f = normalizeName(m.firstName);
        const l = normalizeName(m.lastName);
        return (f === normFirst && l === normLast) || (f === normLast && l === normFirst);
      });
      if (byName) {
        return { status: 'verified', matchedMember: byName };
      }
    }

    return { status: 'unverified_pending_review', matchedMember: null };
  } catch {
    return { status: 'unverified_pending_review', matchedMember: null };
  }
}
