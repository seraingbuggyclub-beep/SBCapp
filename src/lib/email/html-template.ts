import { CLUB_CONFIG } from '@/config/club';
import { EmailCategory } from '@/types/models';
import { buildLegalFooter, getLegalFooterData, LegalFooterOptions } from './footer';

export const DEFAULT_CLUB_SITE_URL = 'https://seraingbuggyclub.cloud';

export interface ClubEmailTemplateInput extends LegalFooterOptions {
  subject: string;
  body: string;
  category: EmailCategory;
  logoUrl?: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatBodyHtml(body: string): string {
  const normalized = body.replace(/\r\n/g, '\n').trim();
  if (!normalized) return '';
  return normalized
    .split(/\n{2,}/)
    .map((paragraph) => {
      const inner = escapeHtml(paragraph).replace(/\n/g, '<br />');
      return `<p style="margin:0 0 14px 0;font-size:15px;line-height:1.6;color:#1f1f1f;">${inner}</p>`;
    })
    .join('');
}

export function buildClubEmailText(input: ClubEmailTemplateInput): string {
  const footer = buildLegalFooter(input.category, {
    baseUrl: input.baseUrl,
    unsubscribeToken: input.unsubscribeToken,
  });
  return `${input.body.trim()}\n${footer}`;
}

export function buildClubEmailHtml(input: ClubEmailTemplateInput): string {
  const footer = getLegalFooterData(input.category, {
    baseUrl: input.baseUrl,
    unsubscribeToken: input.unsubscribeToken,
  });
  const logoSrc = input.logoUrl || `${DEFAULT_CLUB_SITE_URL}/logo-sbc.png`;
  const subjectText = escapeHtml(input.subject.trim() || CLUB_CONFIG.name);
  const bodyHtml = formatBodyHtml(input.body);
  const linksHtml = footer.links
    .map(
      (link) =>
        `<a href="${escapeHtml(link.url)}" style="color:#ff6e00;text-decoration:underline;font-weight:bold;margin:0 8px;">${escapeHtml(link.label)}</a>`
    )
    .join(' | ');

  return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <title>${subjectText}</title>
</head>
<body style="margin:0;padding:0;background-color:#f2f2ef;font-family:Arial,Helvetica,sans-serif;color:#1f1f1f;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f2f2ef;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;background-color:#ffffff;border:1px solid #deded8;border-radius:8px;overflow:hidden;">
          <tr>
            <td style="background-color:#ffffff;padding:26px 24px 22px 24px;text-align:center;">
              <img src="${escapeHtml(logoSrc)}" alt="${escapeHtml(CLUB_CONFIG.name)}" width="180" style="display:block;margin:0 auto;max-width:180px;height:auto;border:0;" />
            </td>
          </tr>
          <tr>
            <td style="background-color:#ff6e00;height:4px;line-height:4px;font-size:4px;">&nbsp;</td>
          </tr>
          <tr>
            <td style="padding:28px 28px 18px 28px;background-color:#ffffff;">
              <h1 style="margin:0 0 18px 0;font-size:19px;line-height:1.35;color:#131313;font-weight:bold;">
                ${subjectText}
              </h1>
              ${bodyHtml}
            </td>
          </tr>
          <tr>
            <td style="padding:18px 28px 22px 28px;background-color:#1a1a19;border-top:1px solid #2e2e2c;font-size:12px;line-height:1.55;color:#b8b5b2;text-align:center;">
              <div style="color:#e5e2e1;font-weight:bold;margin-bottom:4px;">${escapeHtml(footer.orgLine)}</div>
              <div style="margin-bottom:2px;">
                <a href="${escapeHtml(footer.websiteUrl)}" style="color:#ff6e00;text-decoration:underline;font-weight:bold;">${escapeHtml(footer.websiteUrl)}</a>
              </div>
              <div style="margin-bottom:10px;">${escapeHtml(footer.contactLine)}</div>
              <div style="font-size:11px;color:#9a9794;margin-bottom:8px;">${escapeHtml(footer.noticeLine)}</div>
              ${linksHtml ? `<div style="font-size:11px;">${linksHtml}</div>` : ''}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}
