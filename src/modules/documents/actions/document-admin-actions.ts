'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { assertAdmin } from '@/lib/auth/assert-role';
import {
  AdminOfficialDocument,
  DocumentVersionItem,
  PublishDocumentInput,
  SaveDraftInput,
  publishDocumentSchema,
  saveDraftSchema,
} from '../schemas/document.schema';
import {
  computeDocumentAudience,
  notifyPublishedDocument,
  type DocumentAudienceStats,
} from './document-notify.helper';

export type { DocumentAudienceStats };

export async function getAdminOfficialDocuments(): Promise<{
  data: AdminOfficialDocument[];
  error: string | null;
}> {
  try {
    const supabase = await createClient();
    const auth = await assertAdmin(supabase);
    if (!auth.authorized) return { data: [], error: auth.error || 'Accès refusé.' };

    const { data, error } = await supabase
      .from('official_documents')
      .select('*')
      .order('slug', { ascending: true });

    if (error) return { data: [], error: error.message };
    return { data: (data || []) as AdminOfficialDocument[], error: null };
  } catch (err: unknown) {
    return { data: [], error: err instanceof Error ? err.message : 'Erreur chargement.' };
  }
}

export async function getDocumentVersionHistory(
  documentId: string
): Promise<{ data: DocumentVersionItem[]; error: string | null }> {
  try {
    const supabase = await createClient();
    const auth = await assertAdmin(supabase);
    if (!auth.authorized) return { data: [], error: auth.error || 'Accès refusé.' };

    const { data, error } = await supabase
      .from('official_document_versions')
      .select('*, author:sbc_members!published_by(first_name, last_name)')
      .eq('document_id', documentId)
      .order('version', { ascending: false });

    if (error) return { data: [], error: error.message };

    const items = (data || []).map((row) => {
      const author = row.author as { first_name?: string; last_name?: string } | null;
      const authorName = author
        ? `${author.first_name || ''} ${author.last_name || ''}`.trim() || null
        : null;
      return {
        id: row.id as string,
        document_id: row.document_id as string,
        version: row.version as number,
        title: row.title as string,
        content: row.content as string,
        paper_format: row.paper_format as 'A4' | 'A3',
        orientation: row.orientation as 'portrait' | 'landscape',
        change_summary: row.change_summary as string,
        published_by: row.published_by as string | null,
        published_by_name: authorName,
        published_at: row.published_at as string,
      };
    });

    return { data: items, error: null };
  } catch (err: unknown) {
    return { data: [], error: err instanceof Error ? err.message : 'Erreur historique.' };
  }
}

export async function resolveDocumentAudience(): Promise<DocumentAudienceStats> {
  try {
    const supabase = await createClient();
    const auth = await assertAdmin(supabase);
    if (!auth.authorized) {
      return { count: 0, excludedOneDay: 0, excludedBlacklist: 0, emails: [], error: auth.error };
    }
    return await computeDocumentAudience(supabase);
  } catch (err: unknown) {
    return {
      count: 0,
      excludedOneDay: 0,
      excludedBlacklist: 0,
      emails: [],
      error: err instanceof Error ? err.message : 'Erreur calcul audience.',
    };
  }
}

export async function saveDocumentDraft(
  input: SaveDraftInput
): Promise<{ success: boolean; error: string | null }> {
  const parsed = saveDraftSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || 'Données invalides.' };
  }

  try {
    const supabase = await createClient();
    const auth = await assertAdmin(supabase);
    if (!auth.authorized || !auth.user) {
      return { success: false, error: auth.error || 'Accès refusé.' };
    }

    const { error } = await supabase
      .from('official_documents')
      .update({
        draft_title: parsed.data.title,
        draft_content: parsed.data.content,
        draft_paper_format: parsed.data.paper_format,
        draft_orientation: parsed.data.orientation,
        draft_change_summary: parsed.data.change_summary || null,
        has_draft: true,
        updated_at: new Date().toISOString(),
        updated_by: auth.user.id,
      })
      .eq('id', parsed.data.id);

    if (error) return { success: false, error: error.message };

    revalidatePath('/admin');
    return { success: true, error: null };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'Erreur sauvegarde.' };
  }
}

export async function publishDocumentAndNotify(
  input: PublishDocumentInput
): Promise<{
  success: boolean;
  version?: number;
  sentCount?: number;
  dryRun?: boolean;
  error: string | null;
}> {
  const parsed = publishDocumentSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || 'Données invalides.' };
  }

  try {
    const supabase = await createClient();
    const auth = await assertAdmin(supabase);
    if (!auth.authorized || !auth.user) {
      return { success: false, error: auth.error || 'Accès refusé.' };
    }

    const { data: pubRows, error: pubErr } = await supabase.rpc('publish_official_document', {
      p_document_id: parsed.data.id,
      p_change_summary: parsed.data.change_summary,
    });

    if (pubErr || !pubRows || pubRows.length === 0) {
      return { success: false, error: pubErr?.message || 'Échec de publication.' };
    }

    const pub = pubRows[0] as {
      slug: string;
      title: string;
      version: number;
      change_summary: string;
    };

    const { sentCount, dryRun, batchErrors } = await notifyPublishedDocument(
      supabase,
      pub,
      auth.user.id
    );

    revalidatePath('/admin');
    revalidatePath('/dashboard');
    revalidatePath('/check-in');
    revalidatePath('/events');
    revalidatePath(`/documents/${pub.slug}`);

    if (batchErrors.length > 0) {
      return {
        success: false,
        version: pub.version,
        sentCount,
        dryRun,
        error: `Version v${pub.version} publiée, mais erreur email : ${batchErrors[0]}`,
      };
    }

    return { success: true, version: pub.version, sentCount, dryRun, error: null };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'Erreur publication.' };
  }
}
