export interface SepaQrParams {
  beneficiaryName: string;
  iban: string;
  amount: number;
  communication: string;
  bic?: string;
}

/**
 * Genere une charge utile standardisee EPC (European Payments Council) QR-Code.
 * Reconnu par l'ensemble des applications bancaires europeennes et belges compatibles EPC.
 * L'IBAN doit toujours provenir de la table public.sbc_club_settings (aucun IBAN fige en dur).
 */
export function generateSepaQrPayload({
  beneficiaryName,
  iban,
  amount,
  communication,
  bic = '',
}: SepaQrParams): string {
  const cleanIban = iban.replace(/\s+/g, '').toUpperCase();
  if (!cleanIban) return '';

  const formattedAmount = `EUR${Number(amount || 0).toFixed(2)}`;
  const cleanName = beneficiaryName.substring(0, 70);
  const cleanComm = communication.substring(0, 140);
  const cleanBic = bic.replace(/\s+/g, '').toUpperCase();

  // Specification officielle EPC069-12 Quick Response Code Guidelines
  // Sans ligne 12 vide pour éviter le '\n' final superflu sur certains parseurs bancaires belges
  return [
    'BCD',
    '002',
    '1',
    'SCT',
    cleanBic,
    cleanName,
    cleanIban,
    formattedAmount,
    '',
    '',
    cleanComm,
  ].join('\n');
}
