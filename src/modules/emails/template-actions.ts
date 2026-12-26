'use server';

import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { assertAdmin } from '@/lib/auth/assert-role';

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
