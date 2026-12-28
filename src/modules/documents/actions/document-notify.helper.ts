import type { SupabaseClient } from '@supabase/supabase-js';
import { isValidEmail, sendClubEmail } from '@/lib/email/resend';
import {
  buildClubEmailHtml,
  buildClubEmailText,
  DEFAULT_CLUB_SITE_URL,
} from '@/lib/email/html-template';

const BCC_BATCH_SIZE = 50;

export interface DocumentAudienceStats {
  count: number;
  excludedOneDay: number;
  excludedBlacklist: number;
  emails: string[];
  error: string | null;
}

export async function computeDocumentAudience(
  supabase: SupabaseClient
): Promise<DocumentAudienceStats> {
  const [{ data: members, error: mErr }, { data: blacklisted }] = await Promise.all([
    supabase.from('sbc_members').select('email, role'),
    supabase.from('blacklist').select('email'),
  ]);

  if (mErr) {
    return { count: 0, excludedOneDay: 0, excludedBlacklist: 0, emails: [], error: mErr.message };
  }

  const blocked = new Set(
    (blacklisted || []).map((b) => (b.email || '').trim().toLowerCase()).filter(Boolean)
  );
  const unique = new Set<string>();
  let excludedOneDay = 0;
  let excludedBlacklist = 0;

  for (const m of (members || []) as Array<{ email: string | null; role: string | null }>) {
    if (m.role === 'daily_member') {
      excludedOneDay++;
      continue;
    }
    const email = (m.email || '').trim().toLowerCase();
    if (!email || !isValidEmail(email)) continue;
    if (blocked.has(email)) {
      excludedBlacklist++;
      continue;
    }
    unique.add(email);
  }

  const emails = Array.from(unique);
  return { count: emails.length, excludedOneDay, excludedBlacklist, emails, error: null };
}

export async function notifyPublishedDocument(
  supabase: SupabaseClient,
  pub: {
    slug: string;
    title: string;
    version: number;
    change_summary: string;
  },
  sentByUserId: string
): Promise<{ sentCount: number; dryRun: boolean; batchErrors: string[] }> {
  const audience = await computeDocumentAudience(supabase);
  const docUrl = `${DEFAULT_CLUB_SITE_URL}/documents/${pub.slug}`;
  const subject = `Mise à jour officielle : ${pub.title} (v${pub.version})`;
  const rawBody = [
    `Bonjour,`,
    ``,
    `Une nouvelle version du document "${pub.title}" (version ${pub.version}) a été publiée.`,
    ``,
    `Résumé des modifications :`,
    pub.change_summary,
    ``,
    pub.slug === 'roi'
      ? `Merci de consulter et de revalider cette version depuis votre espace : ${docUrl}`
      : `Vous pouvez consulter ce document et confirmer votre prise de connaissance ici : ${docUrl}`,
  ].join('\n');

  const html = buildClubEmailHtml({ subject, body: rawBody, category: 'URGENT_INFO' });
  const text = buildClubEmailText({ subject, body: rawBody, category: 'URGENT_INFO' });

  let sentCount = 0;
  let dryRun = false;
  const batchErrors: string[] = [];

  for (let i = 0; i < audience.emails.length; i += BCC_BATCH_SIZE) {
    const batch = audience.emails.slice(i, i + BCC_BATCH_SIZE);
    const res = await sendClubEmail({ recipients: batch, subject, body: text, html });
    if (res.success) {
      sentCount += res.sentCount;
      if (res.dryRun) dryRun = true;
    } else {
      batchErrors.push(res.error || 'Échec envoi d’un lot email.');
    }
  }

  if (sentCount > 0) {
    await supabase.from('email_logs').insert({
      subject,
      body: rawBody,
      category: 'URGENT_INFO',
      recipient_count: sentCount,
      sent_by: sentByUserId,
    });
  }

  return { sentCount, dryRun, batchErrors };
}
