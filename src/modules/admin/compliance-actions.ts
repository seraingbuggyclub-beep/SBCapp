'use server';

import { createClient } from '@/lib/supabase/server';
import { assertAdmin } from '@/lib/auth/assert-role';

export interface MemberComplianceEntry {
  roiAccepted: boolean;
  charteAccepted: boolean;
}

/**
 * Charge l'état d'acceptation des versions publiées du ROI et de la Charte
 * pour tous les membres (réservé aux administrateurs).
 */
export async function getMembersComplianceMap(): Promise<{
  byMember: Record<string, MemberComplianceEntry>;
  hasPublishedRoi: boolean;
  hasPublishedCharte: boolean;
}> {
  const empty = { byMember: {}, hasPublishedRoi: false, hasPublishedCharte: false };
  try {
    const supabase = await createClient();
    const auth = await assertAdmin(supabase);
    if (!auth.authorized) return empty;

    const [{ data: docs }, { data: acceptances }] = await Promise.all([
      supabase
        .from('public_official_documents')
        .select('id, slug, current_version'),
      supabase
        .from('official_document_acceptances')
        .select('user_id, document_id, version'),
    ]);

    const roiDoc = (docs || []).find((d) => d.slug === 'roi');
    const charteDoc = (docs || []).find((d) => d.slug === 'charte_bienveillance');

    const byMember: Record<string, MemberComplianceEntry> = {};

    for (const acc of acceptances || []) {
      const uid = acc.user_id;
      if (!byMember[uid]) {
        byMember[uid] = { roiAccepted: false, charteAccepted: false };
      }
      if (roiDoc && acc.document_id === roiDoc.id && acc.version === roiDoc.current_version) {
        byMember[uid].roiAccepted = true;
      }
      if (
        charteDoc &&
        acc.document_id === charteDoc.id &&
        acc.version === charteDoc.current_version
      ) {
        byMember[uid].charteAccepted = true;
      }
    }

    return {
      byMember,
      hasPublishedRoi: Boolean(roiDoc),
      hasPublishedCharte: Boolean(charteDoc),
    };
  } catch {
    return empty;
  }
}
