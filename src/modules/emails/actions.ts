'use server';

import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { assertAdmin } from '@/lib/auth/assert-role';
import { isValidEmail, sendClubEmail } from '@/lib/email/resend';

export type EmailAudienceTarget = 'members' | 'all' | 'single';

export interface EmailTemplateItem {
  id: string;
  template_key: string;
  name: string;
  subject: string;
  body: string;
  available_variables: string[];
  is_active: boolean;
  updated_at: string;
}

const upsertTemplateSchema = z.object({
  id: z.string().uuid().optional(),
  template_key: z.string().trim().min(2).max(60),
  name: z.string().trim().min(2, 'Nom requis.').max(120),
  subject: z.string().trim().min(2, 'Objet requis.').max(200),
  body: z.string().trim().min(2, 'Contenu requis.').max(8000),
  available_variables: z.array(z.string()).default([]),
  is_active: z.boolean().default(true),
});

const sendEmailSchema = z.object({
  audience: z.enum(['members', 'all', 'single']),
  memberId: z.string().uuid().optional().nullable(),
  subject: z.string().trim().min(2, 'Objet requis.').max(200),
  body: z.string().trim().min(2, 'Contenu requis.').max(8000),
});

type AnyTemplateClient = {
  from: (table: string) => {
    select: (cols: string) => {
      order: (col: string, opts: { ascending: boolean }) => Promise<{ data: EmailTemplateItem[] | null; error: { message: string } | null }>;
      eq: (col: string, val: string) => {
        maybeSingle: () => Promise<{ data: EmailTemplateItem | null; error: { message: string } | null }>;
      };
    };
    upsert: (payload: Record<string, unknown>, opts: { onConflict: string }) => Promise<{ error: { message: string } | null }>;
  };
};

export async function getEmailTemplates(): Promise<{ data: EmailTemplateItem[]; error: string | null }> {
  try {
    const raw = await createClient();
    const auth = await assertAdmin(raw);
    if (!auth.authorized) return { data: [], error: auth.error || 'Accès refusé.' };

    const sb = raw as unknown as AnyTemplateClient;
    const { data, error } = await sb.from('email_templates').select('*').order('name', { ascending: true });
    if (error) return { data: [], error: error.message };
    return { data: data || [], error: null };
  } catch (err: unknown) {
    return { data: [], error: err instanceof Error ? err.message : 'Erreur chargement modèles' };
  }
}

export async function getEmailTemplateByKey(templateKey: string): Promise<EmailTemplateItem | null> {
  try {
    const raw = await createClient();
    const auth = await assertAdmin(raw);
    if (!auth.authorized) return null;

    const sb = raw as unknown as AnyTemplateClient;
    const { data } = await sb.from('email_templates').select('*').eq('template_key', templateKey).maybeSingle();
    return data || null;
  } catch {
    return null;
  }
}

export async function upsertEmailTemplate(
  input: z.infer<typeof upsertTemplateSchema>
): Promise<{ success: boolean; error: string | null }> {
  const parsed = upsertTemplateSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || 'Modèle invalide.' };
  }
  try {
    const raw = await createClient();
    const auth = await assertAdmin(raw);
    if (!auth.authorized) return { success: false, error: auth.error || 'Accès refusé.' };

    const sb = raw as unknown as AnyTemplateClient;
    const { error } = await sb.from('email_templates').upsert(
      {
        template_key: parsed.data.template_key,
        name: parsed.data.name,
        subject: parsed.data.subject,
        body: parsed.data.body,
        available_variables: parsed.data.available_variables,
        is_active: parsed.data.is_active,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'template_key' }
    );
    if (error) return { success: false, error: error.message };
    revalidatePath('/admin');
    return { success: true, error: null };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'Erreur sauvegarde modèle' };
  }
}

/**
 * Résout la liste d'adresses emails selon le public cible.
 * Garde-fou : exclut d'office adresses vides/invalides et entrées blacklist.
 */
export async function resolveAudienceEmails(
  audience: EmailAudienceTarget,
  memberId?: string | null
): Promise<{ emails: string[]; error: string | null }> {
  try {
    const supabase = await createClient();
    const auth = await assertAdmin(supabase);
    if (!auth.authorized) return { emails: [], error: auth.error || 'Accès refusé.' };

    if (audience === 'single') {
      const parsedId = z.string().uuid().safeParse(memberId);
      if (!parsedId.success) return { emails: [], error: 'Sélectionnez un pilote valide.' };
      const { data, error } = await supabase.from('sbc_members').select('email').eq('id', parsedId.data).maybeSingle();
      if (error || !data?.email || !isValidEmail(data.email)) {
        return { emails: [], error: 'Adresse email introuvable ou invalide.' };
      }
      return { emails: [data.email.trim().toLowerCase()], error: null };
    }

    const [{ data: members, error: memErr }, { data: blacklisted }] = await Promise.all([
      audience === 'members'
        ? supabase.from('sbc_members').select('email, role, payment_status').in('role', ['member', 'referent', 'admin'])
        : supabase.from('sbc_members').select('email'),
      supabase.from('blacklist').select('email'),
    ]);

    if (memErr) return { emails: [], error: memErr.message };

    const blocked = new Set(
      (blacklisted || [])
        .map((b) => (b.email || '').trim().toLowerCase())
        .filter(Boolean)
    );

    const emails = Array.from(
      new Set(
        (members || [])
          .map((m) => (m.email || '').trim().toLowerCase())
          .filter((e) => e.length > 0 && isValidEmail(e) && !blocked.has(e))
      )
    );

    return { emails, error: null };
  } catch (err: unknown) {
    return { emails: [], error: err instanceof Error ? err.message : 'Erreur résolution destinataires' };
  }
}

export async function sendAdminEmail(
  input: z.infer<typeof sendEmailSchema>
): Promise<{ success: boolean; dryRun?: boolean; sentCount?: number; usedBcc?: boolean; error: string | null }> {
  const parsed = sendEmailSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || 'Contenu email invalide.' };
  }

  const audienceRes = await resolveAudienceEmails(parsed.data.audience, parsed.data.memberId);
  if (audienceRes.error || audienceRes.emails.length === 0) {
    return { success: false, error: audienceRes.error || 'Aucun destinataire valide.' };
  }

  const sendRes = await sendClubEmail({
    recipients: audienceRes.emails,
    subject: parsed.data.subject,
    body: parsed.data.body,
  });

  return sendRes;
}
