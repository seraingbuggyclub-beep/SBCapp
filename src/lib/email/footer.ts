import { CLUB_CONFIG } from '@/config/club';
import { EmailCategory } from '@/types/models';

export interface LegalFooterOptions {
  baseUrl?: string | null;
  unsubscribeToken?: string | null;
}

export interface LegalFooterData {
  orgLine: string;
  websiteUrl: string;
  contactLine: string;
  noticeLine: string;
  links: Array<{ label: string; url: string }>;
}

export function getLegalFooterData(
  category: EmailCategory,
  options: LegalFooterOptions = {}
): LegalFooterData {
  const orgLine = `${CLUB_CONFIG.name} (${CLUB_CONFIG.bce})`;
  const websiteUrl = 'https://seraingbuggyclub.cloud';
  const contactLine = `Contact : ${CLUB_CONFIG.contact.email}`;

  if (category === 'URGENT_INFO') {
    return {
      orgLine,
      websiteUrl,
      contactLine,
      noticeLine:
        'Vous recevez cet e-mail en tant que membre du Seraing Buggy Club ASBL (infos importantes et gestion du club).',
      links: [],
    };
  }

  const cleanBase = options.baseUrl?.replace(/\/+$/, '') || '';
  const links: Array<{ label: string; url: string }> = [];

  if (options.unsubscribeToken && cleanBase) {
    links.push({
      label: 'Se desinscrire en 1 clic',
      url: `${cleanBase}/unsubscribe?token=${encodeURIComponent(options.unsubscribeToken)}`,
    });
  } else if (cleanBase) {
    links.push({
      label: 'Gerer mes preferences / Me desinscrire',
      url: `${cleanBase}/unsubscribe`,
    });
    links.push({
      label: 'Centre de confidentialite',
      url: `${cleanBase}/dashboard/privacy`,
    });
  }

  return {
    orgLine,
    websiteUrl,
    contactLine,
    noticeLine:
      links.length > 0
        ? 'Vous recevez cet email suite a votre consentement explicite (RGPD / APD Belgique).'
        : `Vous recevez cet email suite a votre consentement explicite. Pour vous desinscrire, repondez a ${CLUB_CONFIG.contact.email} ou utilisez votre espace membre.`,
    links,
  };
}

export function buildLegalFooter(
  category: EmailCategory,
  options: LegalFooterOptions = {}
): string {
  const data = getLegalFooterData(category, options);
  const lines = [
    '',
    '------------------------------------------------------------',
    data.orgLine,
    data.websiteUrl,
    data.contactLine,
    data.noticeLine,
  ];
  for (const link of data.links) {
    lines.push(`${link.label} : ${link.url}`);
  }
  return lines.join('\n');
}
