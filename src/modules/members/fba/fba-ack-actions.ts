'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { assertAdmin } from '@/lib/auth/assert-role';
import {
  FbaSyncRunSummary,
  fbaAckWarningSchema,
  fbaSyncRunSummarySchema,
} from './fba-schemas';

export async function acknowledgeFbaWarning(
  status: string
): Promise<{ success: boolean; error: string | null }> {
  try {
    const parsed = fbaAckWarningSchema.safeParse({ status });
    if (!parsed.success) {
      return { success: false, error: 'Statut FBA invalide.' };
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { success: false, error: 'Non authentifié.' };
    }

    const adminClient = createAdminClient();
    const nowIso = new Date().toISOString();

    const { error } = await adminClient
      .from('sbc_members')
      .update({
        fba_warning_ack_at: nowIso,
        fba_warning_ack_status: parsed.data.status,
        updated_at: nowIso,
      })
      .eq('id', user.id);

    if (error) {
      return { success: false, error: error.message };
    }

    await adminClient.from('gdpr_consent_logs').insert({
      member_id: user.id,
      consent_type: 'fba_missing_warning_ack',
      granted: true,
      source: 'dashboard_banner',
      created_at: nowIso,
    });

    revalidatePath('/dashboard');
    return { success: true, error: null };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Erreur lors de la prise de connaissance.',
    };
  }
}

export async function getLatestSuccessfulFbaSyncAt(): Promise<string | null> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return null;

    const { data, error } = await supabase.rpc('get_latest_fba_sync_at');
    if (error || typeof data !== 'string') return null;
    return data;
  } catch {
    return null;
  }
}

export async function getLatestFbaSyncRunAdmin(): Promise<FbaSyncRunSummary | null> {
  try {
    const supabase = await createClient();
    const auth = await assertAdmin(supabase);
    if (!auth.authorized) return null;

    const { data, error } = await supabase
      .from('fba_sync_runs')
      .select('*')
      .order('started_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error || !data) return null;
    const parsed = fbaSyncRunSummarySchema.safeParse(data);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
