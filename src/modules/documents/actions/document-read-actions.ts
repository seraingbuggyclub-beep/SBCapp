'use server';

import { createClient } from '@/lib/supabase/server';
import {
  DocumentAcceptanceState,
  DocumentSlug,
  PublishedDocument,
  documentSlugSchema,
} from '../schemas/document.schema';
import {
  DynamicReferentEntry,
  resolveReferentsPlaceholder,
} from '../utils/referents-placeholder';
import { assertAdmin } from '@/lib/auth/assert-role';
import { ReferentPermissions } from '@/types/models';

export async function getDraftDocumentForAdminPrint(
  slug: string
): Promise<{
  document: {
    slug: DocumentSlug;
    title: string;
    paper_format: 'A4' | 'A3';
    orientation: 'portrait' | 'landscape';
    current_version: number;
    published_at: string | null;
  } | null;
  resolvedContent: string;
  error: string | null;
}> {
  const parsed = documentSlugSchema.safeParse(slug);
  if (!parsed.success) {
    return { document: null, resolvedContent: '', error: 'Document inconnu.' };
  }

  try {
    const supabase = await createClient();
    const auth = await assertAdmin(supabase);
    if (!auth.authorized) {
      return { document: null, resolvedContent: '', error: auth.error || 'Accès refusé.' };
    }

    const { data, error } = await supabase
      .from('official_documents')
      .select(
        'slug, title, draft_title, content, draft_content, paper_format, draft_paper_format, orientation, draft_orientation, current_version, published_at'
      )
      .eq('slug', parsed.data)
      .maybeSingle();

    if (error || !data) {
      return { document: null, resolvedContent: '', error: error?.message || null };
    }

    const rawContent = (data.draft_content || data.content || '') as string;
    const referents = data.slug === 'roi' ? await getDynamicReferentsList() : [];

    return {
      document: {
        slug: data.slug as DocumentSlug,
        title: (data.draft_title || data.title) as string,
        paper_format: (data.draft_paper_format || data.paper_format) as 'A4' | 'A3',
        orientation: (data.draft_orientation || data.orientation) as 'portrait' | 'landscape',
        current_version: data.current_version as number,
        published_at: null,
      },
      resolvedContent: resolveReferentsPlaceholder(rawContent, referents),
      error: null,
    };
  } catch (err: unknown) {
    return {
      document: null,
      resolvedContent: '',
      error: err instanceof Error ? err.message : 'Erreur chargement brouillon.',
    };
  }
}

export async function getDynamicReferentsList(): Promise<DynamicReferentEntry[]> {
  try {
    const supabase = await createClient();
    const [{ data: referents }, { data: tracks }] = await Promise.all([
      supabase.rpc('get_public_referents_list'),
      supabase.from('tracks').select('id, name'),
    ]);

    const trackMap = new Map<string, string>();
    for (const t of (tracks || []) as Array<{ id: string; name: string }>) {
      trackMap.set(t.id, t.name);
    }

    const rows = (referents || []) as Array<{
      first_name: string | null;
      last_name: string | null;
      referent_permissions: ReferentPermissions | null;
      roi_reference_title: string | null;
    }>;

    return rows.map((row) => {
      const fullName = `${(row.first_name || '').trim()} ${(row.last_name || '').trim()}`.trim() || 'Référent';
      const perms = row.referent_permissions || null;
      const trackNames: string[] = [];
      const roles: string[] = [];

      if (perms?.allowed_track_ids?.length) {
        const names = perms.allowed_track_ids
          .map((id) => trackMap.get(id))
          .filter((name): name is string => Boolean(name));
        trackNames.push(...names);
      }
      if (perms?.can_manage_bar || perms?.can_pos_bar) roles.push('Buvette');
      if (perms?.can_validate_attendance) roles.push('Présences FBA');
      if (perms?.can_manage_pit_lane) roles.push('Pit-Lane');
      if (perms?.can_create_edit_events || perms?.can_manage_event_registrations) roles.push('Événements');

      return {
        fullName,
        roles,
        trackNames,
        roiReferenceTitle: row.roi_reference_title?.trim() || null,
      };
    });
  } catch {
    return [];
  }
}

export async function getPublishedDocuments(): Promise<PublishedDocument[]> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('public_official_documents')
      .select(
        'id, slug, title, content, paper_format, orientation, current_version, change_summary, requires_revalidation, published_at'
      );

    if (error || !data) return [];
    return data as PublishedDocument[];
  } catch {
    return [];
  }
}

export async function getPublishedDocumentBySlug(
  slug: string
): Promise<{ document: PublishedDocument | null; resolvedContent: string; error: string | null }> {
  const parsed = documentSlugSchema.safeParse(slug);
  if (!parsed.success) {
    return { document: null, resolvedContent: '', error: 'Document inconnu.' };
  }

  try {
    const docs = await getPublishedDocuments();
    const doc = docs.find((d) => d.slug === (parsed.data as DocumentSlug)) || null;
    if (!doc) {
      return { document: null, resolvedContent: '', error: null };
    }

    const referents = doc.slug === 'roi' ? await getDynamicReferentsList() : [];
    return {
      document: doc,
      resolvedContent: resolveReferentsPlaceholder(doc.content, referents),
      error: null,
    };
  } catch (err: unknown) {
    return {
      document: null,
      resolvedContent: '',
      error: err instanceof Error ? err.message : 'Erreur chargement document.',
    };
  }
}

export async function getDocumentAcceptanceState(): Promise<DocumentAcceptanceState> {
  const empty: DocumentAcceptanceState = {
    roiPublished: false,
    roiVersion: null,
    roiAcceptedVersion: null,
    roiNeedsRevalidation: false,
    roiChangeSummary: null,
    chartePublished: false,
    charteVersion: null,
    charteNeedsAck: false,
    charteChangeSummary: null,
  };

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return empty;

    const docs = await getPublishedDocuments();
    if (docs.length === 0) return empty;

    const { data: acceptances } = await supabase
      .from('official_document_acceptances')
      .select('document_id, version')
      .eq('user_id', user.id);

    const acceptedByDoc = new Map<string, Set<number>>();
    for (const row of (acceptances || []) as Array<{ document_id: string; version: number }>) {
      if (!acceptedByDoc.has(row.document_id)) acceptedByDoc.set(row.document_id, new Set());
      acceptedByDoc.get(row.document_id)!.add(row.version);
    }

    const roi = docs.find((d) => d.slug === 'roi');
    const charte = docs.find((d) => d.slug === 'charte_bienveillance');

    const roiAccepted = roi ? acceptedByDoc.get(roi.id)?.has(roi.current_version) === true : false;
    const charteAccepted = charte
      ? acceptedByDoc.get(charte.id)?.has(charte.current_version) === true
      : false;

    const roiMaxVersion = roi
      ? Math.max(...Array.from(acceptedByDoc.get(roi.id) || [0]))
      : 0;

    return {
      roiPublished: Boolean(roi),
      roiVersion: roi?.current_version ?? null,
      roiAcceptedVersion: roiMaxVersion > 0 ? roiMaxVersion : null,
      roiNeedsRevalidation: Boolean(roi && roi.requires_revalidation && !roiAccepted),
      roiChangeSummary: roi?.change_summary ?? null,
      chartePublished: Boolean(charte),
      charteVersion: charte?.current_version ?? null,
      charteNeedsAck: Boolean(charte && !charteAccepted),
      charteChangeSummary: charte?.change_summary ?? null,
    };
  } catch {
    return empty;
  }
}
