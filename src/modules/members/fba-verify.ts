'use server';

import { matchFbaRegistryMember } from './fba/fba-matcher';
import { FbaMemberVerificationStatus } from './fba/fba-schemas';
import { fetchFbaRegistrySnapshot } from './fba/fba-scraper';

export type FbaVerificationOutcome = 'verified' | 'rejected' | 'unavailable';

export interface FbaVerificationResult {
  outcome: FbaVerificationOutcome;
  status: 'verified' | 'unverified_pending_review';
  detailStatus: FbaMemberVerificationStatus;
  licenseNumber?: string | null;
  clubName?: string | null;
  memberType?: string | null;
  errorMessage?: string | null;
}

const GENERIC_REJECT_MESSAGES: Partial<Record<FbaMemberVerificationStatus, string>> = {
  name_mismatch:
    'Ce numéro de licence FBA ne correspond pas à votre nom et prénom. Vérifiez votre saisie ou choisissez la formule avec assurance FBA.',
  license_mismatch:
    'Le numéro de licence FBA saisi ne correspond pas à celui associé à votre identité dans le registre officiel. Vérifiez votre saisie ou choisissez la formule avec assurance FBA.',
  ambiguous:
    'Impossible de confirmer de façon unique cette affiliation FBA (homonymes détectés). Vérifiez votre numéro de licence ou choisissez la formule avec assurance FBA.',
  missing_from_registry:
    'Cette licence FBA n’apparaît plus dans le registre officiel. Vérifiez votre situation ou choisissez la formule avec assurance FBA.',
  not_found:
    'Aucune licence FBA valide trouvée pour ce numéro et cette identité. Vérifiez votre saisie ou choisissez la formule avec assurance FBA.',
};

const UNAVAILABLE_MESSAGE =
  'Le site fba-rc.be ne répond pas actuellement. Votre inscription est enregistrée et votre numéro de licence sera vérifié ultérieurement par le comité.';

/**
 * Vérifie une licence FBA en direct lors du choix de la formule sans assurance (without_fba).
 * - 'verified' : numéro + nom/prénom confirmés (retourne le club réel du pilote lui-même).
 * - 'rejected' : introuvable ou écart -> bloque la formule sans assurance (aucune donnée de tiers exposée).
 * - 'unavailable' : panne réseau / timeout / garde-fou fba-rc.be -> tolère en 'unverified_pending_review'.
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
        outcome: 'unavailable',
        status: 'unverified_pending_review',
        detailStatus: 'unknown',
        errorMessage: UNAVAILABLE_MESSAGE,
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
        outcome: 'verified',
        status: 'verified',
        detailStatus: 'verified',
        licenseNumber: match.matchedMember.licenseNumber,
        clubName: match.matchedMember.club,
        memberType: match.matchedMember.type || null,
        errorMessage: null,
      };
    }

    return {
      outcome: 'rejected',
      status: 'unverified_pending_review',
      detailStatus: match.status,
      errorMessage:
        GENERIC_REJECT_MESSAGES[match.status] ||
        'Licence FBA non valide pour cette identité. Vérifiez votre saisie ou choisissez la formule avec assurance FBA.',
    };
  } catch {
    return {
      outcome: 'unavailable',
      status: 'unverified_pending_review',
      detailStatus: 'unknown',
      errorMessage: UNAVAILABLE_MESSAGE,
    };
  }
}
