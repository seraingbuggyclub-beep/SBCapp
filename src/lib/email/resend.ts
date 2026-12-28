import { Resend } from 'resend';
import { CLUB_CONFIG } from '@/config/club';

export type EmailVariables = Record<string, string | number | null | undefined>;

export function renderEmailTemplate(template: string, vars: EmailVariables): string {
  return template.replace(/\{([a-z0-9_]+)\}/gi, (_, key: string) => {
    const val = vars[key.toLowerCase()] ?? vars[key];
    return val !== undefined && val !== null ? String(val) : '';
  });
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export interface EmailAttachment {
  filename: string;
  content: Buffer | string;
  contentType?: string;
}

export interface SendClubEmailInput {
  recipients: string[];
  subject: string;
  body: string;
  html?: string;
  attachments?: EmailAttachment[];
}

export interface SendClubEmailResult {
  success: boolean;
  dryRun: boolean;
  sentCount: number;
  usedBcc: boolean;
  error: string | null;
}

/**
 * Helper unique Resend pour le SBC ASBL.
 * - Mode dry-run explicite si RESEND_API_KEY ou RESEND_FROM_EMAIL est absent.
 * - RGPD : dès qu'il y a plusieurs destinataires (> 1), envoi strictement en CCI (bcc).
 */
export async function sendClubEmail(input: SendClubEmailInput): Promise<SendClubEmailResult> {
  const uniqueRecipients = Array.from(
    new Set(
      input.recipients
        .map((r) => r.trim().toLowerCase())
        .filter((r) => r.length > 0 && isValidEmail(r))
    )
  );

  if (uniqueRecipients.length === 0) {
    return {
      success: false,
      dryRun: false,
      sentCount: 0,
      usedBcc: false,
      error: 'Aucun destinataire valide trouvé.',
    };
  }

  const usedBcc = uniqueRecipients.length > 1;
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const fromEmail = process.env.RESEND_FROM_EMAIL?.trim();

  if (!apiKey || !fromEmail) {
    return {
      success: true,
      dryRun: true,
      sentCount: uniqueRecipients.length,
      usedBcc,
      error: null,
    };
  }

  try {
    const resend = new Resend(apiKey);
    const attachmentsPayload =
      input.attachments && input.attachments.length > 0
        ? {
            attachments: input.attachments.map((att) => ({
              filename: att.filename,
              content: att.content,
              ...(att.contentType ? { contentType: att.contentType } : {}),
            })),
          }
        : {};
    const { error } = await resend.emails.send(
      usedBcc
        ? {
            from: fromEmail,
            to: [CLUB_CONFIG.contact.email],
            bcc: uniqueRecipients,
            subject: input.subject.trim(),
            text: input.body,
            ...(input.html ? { html: input.html } : {}),
            ...attachmentsPayload,
          }
        : {
            from: fromEmail,
            to: [uniqueRecipients[0]],
            subject: input.subject.trim(),
            text: input.body,
            ...(input.html ? { html: input.html } : {}),
            ...attachmentsPayload,
          }
    );

    if (error) {
      return {
        success: false,
        dryRun: false,
        sentCount: 0,
        usedBcc,
        error: error.message || 'Erreur Resend lors de l’envoi.',
      };
    }

    return {
      success: true,
      dryRun: false,
      sentCount: uniqueRecipients.length,
      usedBcc,
      error: null,
    };
  } catch (err: unknown) {
    return {
      success: false,
      dryRun: false,
      sentCount: 0,
      usedBcc,
      error: err instanceof Error ? err.message : 'Erreur réseau Resend.',
    };
  }
}
