'use server';

import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { assertAdmin } from '@/lib/auth/assert-role';
import { isValidEmail, sendClubEmail } from '@/lib/email/resend';
import {
  buildClubEmailHtml,
  buildClubEmailText,
  DEFAULT_CLUB_SITE_URL,
} from '@/lib/email/html-template';
import { EmailCategory, EmailLogItem } from '@/types/models';

export type EmailAudienceTarget = 'members' | 'all' | 'single';

export interface EmailAudienceStats {
  count: number;
  excludedOptOut: number;
  excludedBlacklist: number;
  invalidCount: number;
  emails: string[];
  singleUnsubscribeToken: string | null;
  category: EmailCategory;
  error: string | null;
}

const categorySchema = z.enum(['CLUB_NEWS', 'EVENTS', 'URGENT_INFO']);

const audienceSchema = z.object({
  audience: z.enum(['members', 'all', 'single']),
  category: categorySchema,
  memberId: z.string().uuid().optional().nullable(),
});

const sendEmailSchema = z.object({
  audience: z.enum(['members', 'all', 'single']),
  category: categorySchema,
  memberId: z.string().uuid().optional().nullable(),
  subject: z.string().trim().min(2, 'Objet requis.').max(200),
  body: z.string().trim().min(2, 'Contenu requis.').max(8000),
});

interface MemberRow {
  email: string | null;
  consent_email_club_news: boolean | null;
  consent_email_events: boolean | null;
  unsubscribe_token?: string | null;
}

function emptyStats(category: EmailCategory, error: string | null): EmailAudienceStats {
  return { count: 0, excludedOptOut: 0, excludedBlacklist: 0, invalidCount: 0, emails: [], singleUnsubscribeToken: null, category, error };
}

function hasConsentForCategory(m: MemberRow, category: EmailCategory): boolean {
  if (category === 'URGENT_INFO') return true;
  return category === 'EVENTS' ? m.consent_email_events === true : m.consent_email_club_news === true;
}

export async function resolveAudienceStats(
  input: z.infer<typeof audienceSchema>
): Promise<EmailAudienceStats> {
  const parsed = audienceSchema.safeParse(input);
  if (!parsed.success) return emptyStats(input.category, parsed.error.issues[0]?.message || 'Paramètres invalides.');

  try {
    const supabase = await createClient();
    const auth = await assertAdmin(supabase);
    if (!auth.authorized) return emptyStats(parsed.data.category, auth.error || 'Accès refusé.');

    const { data: blacklisted } = await supabase.from('blacklist').select('email');
    const blocked = new Set(
      (blacklisted || []).map((b) => (b.email || '').trim().toLowerCase()).filter(Boolean)
    );

    if (parsed.data.audience === 'single') {
      if (!parsed.data.memberId) return emptyStats(parsed.data.category, 'Sélectionnez un pilote valide.');
      const { data: member, error } = await supabase
        .from('sbc_members')
        .select('email, consent_email_club_news, consent_email_events, unsubscribe_token')
        .eq('id', parsed.data.memberId)
        .maybeSingle();

      if (error || !member) return emptyStats(parsed.data.category, 'Membre introuvable.');
      const email = (member.email || '').trim().toLowerCase();
      if (!email || !isValidEmail(email)) return { ...emptyStats(parsed.data.category, 'Adresse email invalide.'), invalidCount: 1 };
      if (blocked.has(email)) return { ...emptyStats(parsed.data.category, 'Ce membre est sur la liste noire.'), excludedBlacklist: 1 };
      if (!hasConsentForCategory(member, parsed.data.category)) {
        return { ...emptyStats(parsed.data.category, 'Ce membre a désactivé ce type de communication (opt-out).'), excludedOptOut: 1 };
      }
      return {
        count: 1, excludedOptOut: 0, excludedBlacklist: 0, invalidCount: 0,
        emails: [email], singleUnsubscribeToken: member.unsubscribe_token || null,
        category: parsed.data.category, error: null,
      };
    }

    const baseQuery = supabase.from('sbc_members').select('email, consent_email_club_news, consent_email_events');
    const { data: members, error } = parsed.data.audience === 'members'
      ? await baseQuery.in('role', ['member', 'referent', 'admin'])
      : await baseQuery;

    if (error) return emptyStats(parsed.data.category, error.message);

    const unique = new Set<string>();
    let excludedBlacklist = 0;
    let excludedOptOut = 0;
    let invalidCount = 0;

    for (const m of (members || []) as MemberRow[]) {
      const email = (m.email || '').trim().toLowerCase();
      if (!email || !isValidEmail(email)) { invalidCount++; continue; }
      if (blocked.has(email)) { excludedBlacklist++; continue; }
      if (!hasConsentForCategory(m, parsed.data.category)) { excludedOptOut++; continue; }
      unique.add(email);
    }

    const emails = Array.from(unique);
    return {
      count: emails.length, excludedOptOut, excludedBlacklist, invalidCount,
      emails, singleUnsubscribeToken: null, category: parsed.data.category, error: null,
    };
  } catch (err: unknown) {
    return emptyStats(parsed.data.category, err instanceof Error ? err.message : 'Erreur calcul audience.');
  }
}

export async function sendAdminEmail(
  input: z.infer<typeof sendEmailSchema>
): Promise<{ success: boolean; dryRun?: boolean; sentCount?: number; usedBcc?: boolean; error: string | null }> {
  const parsed = sendEmailSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || 'Contenu email invalide.' };
  }

  const supabase = await createClient();
  const auth = await assertAdmin(supabase);
  if (!auth.authorized || !auth.user) return { success: false, error: auth.error || 'Accès refusé.' };

  const stats = await resolveAudienceStats({
    audience: parsed.data.audience,
    category: parsed.data.category,
    memberId: parsed.data.memberId,
  });
  if (stats.error || stats.emails.length === 0) {
    return { success: false, error: stats.error || 'Aucun destinataire éligible.' };
  }

  const baseUrl = (process.env.NEXT_PUBLIC_SITE_URL?.trim() || DEFAULT_CLUB_SITE_URL).replace(/\/+$/, '');
  const templateInput = {
    subject: parsed.data.subject,
    body: parsed.data.body,
    category: parsed.data.category,
    baseUrl,
    logoUrl: `${baseUrl}/logo-sbc.png`,
    unsubscribeToken: stats.singleUnsubscribeToken,
  };

  const sendRes = await sendClubEmail({
    recipients: stats.emails,
    subject: parsed.data.subject,
    body: buildClubEmailText(templateInput),
    html: buildClubEmailHtml(templateInput),
  });

  if (!sendRes.success) return sendRes;

  const loggedSubject = sendRes.dryRun ? `[DRY-RUN] ${parsed.data.subject.trim()}` : parsed.data.subject.trim();
  await supabase.from('email_logs').insert({
    sender_id: auth.user.id,
    subject: loggedSubject,
    category: parsed.data.category,
    recipients_count: sendRes.sentCount,
    sent_at: new Date().toISOString(),
  });

  revalidatePath('/admin');
  revalidatePath('/admin/rgpd');
  return sendRes;
}

export async function getEmailLogs(): Promise<{ data: EmailLogItem[]; error: string | null }> {
  try {
    const supabase = await createClient();
    const auth = await assertAdmin(supabase);
    if (!auth.authorized) return { data: [], error: auth.error || 'Accès refusé.' };

    const { data, error } = await supabase
      .from('email_logs')
      .select('*, sender:sender_id (first_name, last_name)')
      .order('sent_at', { ascending: false })
      .limit(20);

    if (error) throw error;
    return { data: (data || []) as unknown as EmailLogItem[], error: null };
  } catch (err: unknown) {
    return { data: [], error: err instanceof Error ? err.message : 'Erreur logs email' };
  }
}
