import { PaymentStatus } from '@/types/models';

export interface QrThemeConfig {
  isPaid: boolean;
  fgColor: string;
  bgColor: string;
  badgeText: string;
  badgeClass: string;
  containerBorder: string;
  glowClass: string;
  statusLabel: string;
}

/**
 * Génère le payload sécurisé pour le QR code du membre
 */
export function getMemberQrPayload(memberId: string): string {
  if (!memberId) return 'sbc:member:unknown';
  return `sbc:member:${memberId}`;
}

/**
 * Décode et extrait l'ID membre depuis un texte scanné
 */
export function extractMemberIdFromQr(qrText: string): string | null {
  if (!qrText) return null;
  const trimmed = qrText.trim();
  if (trimmed.startsWith('sbc:member:')) {
    return trimmed.replace('sbc:member:', '').trim();
  }
  // Format UUID standard
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (uuidRegex.test(trimmed)) {
    return trimmed;
  }
  return null;
}

/**
 * Calcule les paramètres de thème et rendu du QR code selon l'état de la cotisation
 */
export function getMemberQrTheme(
  paymentStatus?: string | PaymentStatus | null,
  options?: {
    role?: string | null;
    buvetteStatus?: string | null;
    paymentYear?: number | null;
    currentYear?: number | null;
  }
): QrThemeConfig {
  const isNonAnnual = options?.role === 'visitor' || options?.role === 'daily_member';

  if (isNonAnnual) {
    const isBuvetteActive = options?.buvetteStatus === 'active';
    if (isBuvetteActive) {
      return {
        isPaid: true,
        fgColor: '#FFFFFF',
        bgColor: '#0c0c0c',
        badgeText: 'Compte Buvette actif',
        badgeClass: 'bg-green-500/15 text-green-400 border-green-500/30',
        containerBorder: 'border-green-500/30 hover:border-green-500/50',
        glowClass: 'shadow-[0_0_15px_rgba(34,197,94,0.15)]',
        statusLabel: 'Buvette active',
      };
    }

    return {
      isPaid: false,
      fgColor: '#EF4444',
      bgColor: '#180a0a',
      badgeText: 'En attente de validation bureau',
      badgeClass: 'bg-red-500/15 text-red-400 border-red-500/40',
      containerBorder: 'border-red-500/40 hover:border-red-500/60',
      glowClass: 'shadow-[0_0_20px_rgba(239,68,68,0.25)]',
      statusLabel: 'En attente',
    };
  }

  const activeYear = options?.currentYear ?? new Date().getFullYear();
  const hasExplicitYear = typeof options?.paymentYear === 'number';
  const isPaidCurrentYear = hasExplicitYear
    ? paymentStatus === 'paid' && options.paymentYear === activeYear
    : paymentStatus === 'paid';

  if (isPaidCurrentYear) {
    const yearSuffix = hasExplicitYear ? ` (${options.paymentYear})` : '';
    return {
      isPaid: true,
      fgColor: '#FFFFFF',
      bgColor: '#0c0c0c',
      badgeText: `Cotisation en ordre${yearSuffix} - Membre actif`,
      badgeClass: 'bg-green-500/15 text-green-400 border-green-500/30',
      containerBorder: 'border-green-500/30 hover:border-green-500/50',
      glowClass: 'shadow-[0_0_15px_rgba(34,197,94,0.15)]',
      statusLabel: `En ordre${yearSuffix}`,
    };
  }

  const isLegacyPaidWithoutYear = paymentStatus === 'paid' && options?.paymentYear === null;
  if (isLegacyPaidWithoutYear) {
    return {
      isPaid: false,
      fgColor: '#F59E0B',
      bgColor: '#1a1406',
      badgeText: `Cotisation ${activeYear} à régulariser`,
      badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
      containerBorder: 'border-amber-500/40 hover:border-amber-500/60',
      glowClass: 'shadow-[0_0_20px_rgba(245,158,11,0.2)]',
      statusLabel: `À régulariser (${activeYear})`,
    };
  }

  const isExpired =
    paymentStatus === 'expired' ||
    (hasExplicitYear && (options?.paymentYear ?? 0) < activeYear);
  const expiredSuffix =
    isExpired && hasExplicitYear && options?.paymentYear ? ` (${options.paymentYear})` : '';

  return {
    isPaid: false,
    fgColor: '#EF4444',
    bgColor: '#180a0a',
    badgeText: isExpired
      ? `Cotisation expirée${expiredSuffix} - Renouvellement requis`
      : 'Cotisation non réglée - Accès restreint',
    badgeClass: 'bg-red-500/15 text-red-400 border-red-500/40',
    containerBorder: 'border-red-500/40 hover:border-red-500/60',
    glowClass: 'shadow-[0_0_20px_rgba(239,68,68,0.25)]',
    statusLabel: isExpired ? `Expiré${expiredSuffix}` : 'En attente',
  };
}
