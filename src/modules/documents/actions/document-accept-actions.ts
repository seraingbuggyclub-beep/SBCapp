'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { acceptDocumentSchema } from '../schemas/document.schema';

export async function acceptOfficialDocument(input: {
  document_id: string;
  version: number;
}): Promise<{ success: boolean; error: string | null }> {
  const parsed = acceptDocumentSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || 'Requête invalide.' };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { success: false, error: 'Vous devez être connecté pour valider ce document.' };
    }

    const { data: doc } = await supabase
      .from('public_official_documents')
      .select('id, slug, current_version')
      .eq('id', parsed.data.document_id)
      .maybeSingle();

    if (!doc || doc.current_version !== parsed.data.version) {
      return { success: false, error: 'Version du document obsolète ou introuvable.' };
    }

    const { error: insErr } = await supabase
      .from('official_document_acceptances')
      .upsert(
        {
          user_id: user.id,
          document_id: doc.id,
          version: doc.current_version,
          accepted_at: new Date().toISOString(),
        },
        { onConflict: 'user_id,document_id,version', ignoreDuplicates: true }
      );

    if (insErr) {
      return { success: false, error: insErr.message };
    }

    const consentType =
      doc.slug === 'roi' ? 'roi_revalidation' : 'charte_bienveillance_ack';

    if (doc.slug === 'roi') {
      const now = new Date().toISOString();
      const { error: memberUpdateErr } = await supabase
        .from('sbc_members')
        .update({
          roi_accepted: true,
          roi_accepted_at: now,
          updated_at: now,
        })
        .eq('id', user.id);

      if (memberUpdateErr) {
        return {
          success: false,
          error: `Validation enregistrée, mais la mise à jour du profil a échoué : ${memberUpdateErr.message}`,
        };
      }
    }

    const { error: logErr } = await supabase.from('gdpr_consent_logs').insert({
      member_id: user.id,
      consent_type: consentType,
      granted: true,
      source: `official_document_v${doc.current_version}`,
    });

    if (logErr) {
      return {
        success: false,
        error: `Validation enregistrée, mais la journalisation RGPD a échoué : ${logErr.message}`,
      };
    }

    revalidatePath('/dashboard');
    revalidatePath('/check-in');
    revalidatePath('/events');
    revalidatePath(`/documents/${doc.slug}`);

    return { success: true, error: null };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'Erreur validation.' };
  }
}
