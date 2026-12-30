import { FbaMemberVerificationStatus, FbaScrapedMember } from './fba-schemas';

export interface FbaMatchResult {
  status: FbaMemberVerificationStatus;
  matchedMember: FbaScrapedMember | null;
  detail: string | null;
}

export function normalizeFbaLicense(value?: string | null): string {
  if (!value) return '';
  return value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function normalizeFbaName(value?: string | null): string {
  if (!value) return '';
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

export function isVisitorRole(role?: string | null): boolean {
  const normalized = (role || '').trim().toLowerCase();
  return normalized === 'visitor' || normalized === 'visiteur';
}

export function isPlaceholderLicense(license?: string | null): boolean {
  const upper = (license || '').trim().toUpperCase();
  if (!upper) return true;
  return (
    upper.startsWith('SBC-') ||
    upper === 'FBA-VISITOR' ||
    upper === 'FBA-MEMBER' ||
    upper === 'FBA-DAILY' ||
    upper === 'FBA-ADMIN-SEC' ||
    upper === 'FBA-REFERENT'
  );
}

function namesMatch(
  aFirst: string,
  aLast: string,
  bFirst: string,
  bLast: string
): boolean {
  const nfA = normalizeFbaName(aFirst);
  const nlA = normalizeFbaName(aLast);
  const nfB = normalizeFbaName(bFirst);
  const nlB = normalizeFbaName(bLast);
  if (!nfA || !nlA || !nfB || !nlB) return false;

  const fullA1 = `${nfA} ${nlA}`;
  const fullA2 = `${nlA} ${nfA}`;
  const fullB1 = `${nfB} ${nlB}`;
  const fullB2 = `${nlB} ${nfB}`;

  return (
    (nfA === nfB && nlA === nlB) ||
    (nfA === nlB && nlA === nfB) ||
    fullA1 === fullB1 ||
    fullA1 === fullB2 ||
    fullA2 === fullB1 ||
    fullA2 === fullB2
  );
}

function formatCandidate(m: FbaScrapedMember): string {
  return `${m.firstName} ${m.lastName} (${m.licenseNumber} - ${m.club})`;
}

/**
 * Moteur unique de rapprochement FBA (zéro préfixe de club codé en dur).
 * Croise systématiquement le numéro de licence ET le nom/prénom.
 */
export function matchFbaRegistryMember(
  registry: FbaScrapedMember[],
  params: {
    firstName?: string | null;
    lastName?: string | null;
    licenseNumber?: string | null;
    previouslyVerified?: boolean;
  }
): FbaMatchResult {
  const hasRealLicense = !isPlaceholderLicense(params.licenseNumber);
  const targetLicense = hasRealLicense ? normalizeFbaLicense(params.licenseNumber) : '';
  const hasName = Boolean(
    normalizeFbaName(params.firstName) && normalizeFbaName(params.lastName)
  );

  // 1. Recherche par numéro de licence exact
  if (targetLicense) {
    const byLicense = registry.filter(
      (m) => normalizeFbaLicense(m.licenseNumber) === targetLicense
    );

    if (byLicense.length === 1) {
      const candidate = byLicense[0];
      if (!hasName || namesMatch(params.firstName || '', params.lastName || '', candidate.firstName, candidate.lastName)) {
        return { status: 'verified', matchedMember: candidate, detail: null };
      }
      return {
        status: 'name_mismatch',
        matchedMember: candidate,
        detail: `Numéro attribué à ${formatCandidate(candidate)} sur fba-rc.be.`,
      };
    }

    if (byLicense.length > 1) {
      const exactBoth = byLicense.find((m) =>
        namesMatch(params.firstName || '', params.lastName || '', m.firstName, m.lastName)
      );
      if (exactBoth) {
        return { status: 'verified', matchedMember: exactBoth, detail: null };
      }
      return {
        status: 'ambiguous',
        matchedMember: null,
        detail: `Plusieurs entrées pour ce numéro : ${byLicense.slice(0, 3).map(formatCandidate).join(', ')}.`,
      };
    }
  }

  // 2. Recherche par prénom + nom exacts
  if (hasName) {
    const byName = registry.filter((m) =>
      namesMatch(params.firstName || '', params.lastName || '', m.firstName, m.lastName)
    );

    if (byName.length === 1) {
      const candidate = byName[0];
      if (!hasRealLicense) {
        return { status: 'verified', matchedMember: candidate, detail: null };
      }
      return {
        status: 'license_mismatch',
        matchedMember: candidate,
        detail: `Déclaré ${params.licenseNumber?.trim()} mais trouvé sous ${candidate.licenseNumber} (${candidate.club}).`,
      };
    }

    if (byName.length > 1) {
      return {
        status: 'ambiguous',
        matchedMember: null,
        detail: `Homonymes trouvés (${byName.length}) : ${byName.slice(0, 3).map(formatCandidate).join(', ')}.`,
      };
    }
  }

  // 3. Aucun résultat : distinguer disparition d'un ancien validé vs introuvable initial
  if (params.previouslyVerified) {
    return {
      status: 'missing_from_registry',
      matchedMember: null,
      detail: hasRealLicense
        ? `Licence ${params.licenseNumber?.trim()} absente du registre fba-rc.be.`
        : `Pilote absent du registre fba-rc.be.`,
    };
  }

  return {
    status: 'not_found',
    matchedMember: null,
    detail: hasRealLicense
      ? `Licence ${params.licenseNumber?.trim()} introuvable sur fba-rc.be.`
      : 'Aucune affiliation correspondante sur fba-rc.be.',
  };
}
