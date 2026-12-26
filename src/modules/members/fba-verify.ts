'use server';

import { matchFbaRegistryMember } from './fba/fba-matcher';
import { FbaMemberVerificationStatus, FbaScrapedMember } from './fba/fba-schemas';
import { fetchFbaRegistrySnapshot } from './fba/fba-scraper';

export interface FbaVerificationResult {
  status: 'verified' | 'unverified_pending_review';
  detailStatus?: FbaMemberVerificationStatus;
  detail?: string | null;
  matchedMember: FbaScrapedMember | null;
}

/**
 * Vérifie une licence FBA lors du parcours d'adhésion via le moteur unique
 * (croisement numéro + nom/prénom, résolution dynamique de tous les clubs).
 * Ne bloque jamais le flux en cas de timeout ou d'indisponibilité de fba-rc.be.
 */
export async function verifyFbaLicenseCandidate(params: {
  licenseNumber?: string | null;
  firstName?: string | null;
  lastName?: string | null;
}): Promise<FbaVerificationResult> {
  try {
    const snapshot = await fetchFbaRegistrySnapshot();
    if (snapshot.error || !snapshot.members.length) {
      return {
        status: 'unverified_pending_review',
        detailStatus: 'unknown',
        detail: snapshot.error || 'Registre FBA indisponible.',
        matchedMember: null,
      };
    }

    const match = matchFbaRegistryMember(snapshot.members, {
      licenseNumber: params.licenseNumber,
      firstName: params.firstName,
      lastName: params.lastName,
      previouslyVerified: false,
    });

    if (match.status === 'verified' && match.matchedMember) {
      return {
        status: 'verified',
        detailStatus: 'verified',
        detail: null,
        matchedMember: match.matchedMember,
      };
    }

    return {
      status: 'unverified_pending_review',
      detailStatus: match.status,
      detail: match.detail,
      matchedMember: match.matchedMember,
    };
  } catch {
    return {
      status: 'unverified_pending_review',
      detailStatus: 'unknown',
      detail: 'Erreur lors de la vérification FBA.',
      matchedMember: null,
    };
  }
}
