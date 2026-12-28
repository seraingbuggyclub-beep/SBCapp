'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { isSuperAdmin } from '@/modules/admin/permissions';
import { getErrorMessage } from '@/types/models';
import {
  DEFAULT_REFERENT_ENGAGEMENT_CONFIG,
  ReferentEngagementConfig,
  ReferentEngagementConfigInput,
  referentEngagementConfigSchema,
} from '../schemas/referent-engagement.schema';

const SELECT_COLUMNS = [
  'title',
  'version',
  'intro',
  'section_1_title',
  'section_1_body',
  'section_2_title',
  'section_2_body',
  'keys_block_title',
  'keys_empty_label',
  'section_3_title',
  'section_3_body',
  'section_4_title',
  'section_4_body',
  'section_5_title',
  'section_5_body',
  'checkbox_label',
  'submit_label',
  'updated_at',
].join(', ');

async function assertAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { supabase, user: null, error: 'Non authentifié.' };
  }

  const { data: caller } = await supabase
    .from('sbc_members')
    .select('role, email')
    .eq('id', user.id)
    .single();

  if (!isSuperAdmin(caller?.email || user.email) && caller?.role !== 'admin') {
    return { supabase, user: null, error: 'Action réservée aux administrateurs.' };
  }

  return { supabase, user, error: null };
}

/**
 * Récupère le texte de l'Engagement Référent SBC depuis Supabase.
 * Repli automatique sur DEFAULT_REFERENT_ENGAGEMENT_CONFIG (2026-V1)
 * si la table n'existe pas encore, est vide ou inaccessible.
 */
export async function getReferentEngagementConfig(): Promise<{
  data: ReferentEngagementConfig;
  isFallback: boolean;
}> {
  try {
    const supabase = await createClient();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data, error } = await (supabase as any)
      .from('referent_engagement_config')
      .select(SELECT_COLUMNS)
      .eq('id', 'default')
      .maybeSingle();

    if (error || !data) {
      return { data: DEFAULT_REFERENT_ENGAGEMENT_CONFIG, isFallback: true };
    }

    const parsed = referentEngagementConfigSchema.safeParse(data);
    if (!parsed.success) {
      return { data: DEFAULT_REFERENT_ENGAGEMENT_CONFIG, isFallback: true };
    }

    return {
      data: { ...parsed.data, updated_at: data.updated_at || null },
      isFallback: false,
    };
  } catch {
    return { data: DEFAULT_REFERENT_ENGAGEMENT_CONFIG, isFallback: true };
  }
}

/**
 * Met à jour le texte de l'Engagement Référent SBC (admin uniquement).
 * Ne force pas la revalidation des référents existants.
 */
export async function updateReferentEngagementConfig(
  input: ReferentEngagementConfigInput
): Promise<{ success: boolean; data?: ReferentEngagementConfig; error: string | null }> {
  try {
    const { supabase, user, error: authError } = await assertAdmin();
    if (authError || !user) {
      return { success: false, error: authError || 'Accès refusé.' };
    }

    const parsed = referentEngagementConfigSchema.safeParse(input);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      return {
        success: false,
        error: firstIssue?.message || 'Données de formulaire invalides.',
      };
    }

    const nowIso = new Date().toISOString();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data, error } = await (supabase as any)
      .from('referent_engagement_config')
      .upsert(
        {
          id: 'default',
          ...parsed.data,
          updated_at: nowIso,
          updated_by: user.id,
        },
        { onConflict: 'id' }
      )
      .select(SELECT_COLUMNS)
      .single();

    if (error) throw error;

    revalidatePath('/dashboard');
    revalidatePath('/admin');
    return {
      success: true,
      data: { ...parsed.data, updated_at: data?.updated_at || nowIso },
      error: null,
    };
  } catch (err: unknown) {
    return { success: false, error: getErrorMessage(err) };
  }
}

/**
 * Réinitialise la validation de tous les référents pour demander une revalidation.
 * Action admin explicite.
 */
export async function resetAllReferentsEngagement(
  version?: string
): Promise<{ success: boolean; count?: number; error: string | null }> {
  try {
    const { supabase, user, error: authError } = await assertAdmin();
    if (authError || !user) {
      return { success: false, error: authError || 'Accès refusé.' };
    }

    const cleanVersion =
      version?.trim() || DEFAULT_REFERENT_ENGAGEMENT_CONFIG.version;

    const { data, error } = await supabase
      .from('sbc_members')
      .update({
        referent_contract_signed_at: null,
        referent_contract_ip: null,
        referent_contract_version: cleanVersion,
        updated_at: new Date().toISOString(),
      })
      .eq('role', 'referent')
      .not('referent_contract_signed_at', 'is', null)
      .select('id');

    if (error) throw error;

    revalidatePath('/dashboard');
    revalidatePath('/admin');
    return { success: true, count: data?.length ?? 0, error: null };
  } catch (err: unknown) {
    return { success: false, error: getErrorMessage(err) };
  }
}
