export function composeEventTitle(baseTitle: string, roundNumber: number): string {
  const clean = baseTitle.trim();
  if (!clean) return '';
  const n = Math.max(0, Math.floor(Number(roundNumber) || 0));
  if (n >= 1) {
    return `${clean} - Manche ${n}`;
  }
  return clean;
}

export interface ParsedEventTitle {
  baseTitle: string;
  roundNumber: number;
  isCustom: boolean;
}

export function parseEventTitle(fullTitle: string, knownNames: string[]): ParsedEventTitle {
  const trimmed = (fullTitle || '').trim();
  if (!trimmed) {
    return { baseTitle: '', roundNumber: 0, isCustom: false };
  }

  const match = trimmed.match(/^(.*?)\s*-\s*Manche\s+(\d+)$/i);
  const candidateBase = match ? match[1].trim() : trimmed;
  const roundNumber = match ? Math.max(0, parseInt(match[2], 10) || 0) : 0;

  const isKnown = knownNames.some((n) => n.toLowerCase() === candidateBase.toLowerCase());
  return {
    baseTitle: candidateBase,
    roundNumber,
    isCustom: !isKnown,
  };
}
