'use server';

import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { assertAdmin } from '@/lib/auth/assert-role';
import { ReferentSeasonConfirmationStatus } from '@/modules/members/utils/membership-season';

const referentSeasonSchema = z.object({
  memberId: z.string().uuid('Identifiant référent invalide.'),
  seasonYear: z.number().int().min(2020).max(2100),
});

type AnyTableClient = {
  from: (table: string) => {
    select: (cols: string) => {
      eq: (col: string, val: unknown) => Promise<{
        data: Array<{ member_id: string; status: ReferentSeasonConfirmationStatus }> | null;
        error: { message: string } | null;
      }>;
    };
    upsert: (
      payload: Record<string, unknown>,
      opts: { onConflict: string }
    ) => Promise<{ error: { message: string } | null }>;
    insert: (payload: Record<string, unknown>) => Promise<{ error: { message: string } | null }>;
  };
};

/**
 * Charge les confirmations manuelles de référents pour une saison donnée.
 */
export async function getReferentSeasonConfirmations(
  seasonYear: number = new Date().getFullYear()
): Promise<Record<string, ReferentSeasonConfirmationStatus>> {
  try {
    const supabase = await createClient();
    const auth = await assertAdmin(supabase);
    if (!auth.authorized) return {};

    const sb = supabase as unknown as AnyTableClient;
    const { data, error } = await sb
      .from('membership_referent_confirmations')
      .select('member_id, status')
      .eq('season_year', seasonYear);

    if (error || !data) return {};

    const map: Record<string, ReferentSeasonConfirmationStatus> = {};
    for (const row of data) {
      map[row.member_id] = row.status;
    }
    return map;
  } catch {
    return {};
  }
}

/**
 * Confirme manuellement le maintien d'un référent pour la saison indiquée.
 */
export async function confirmReferentForSeason(
  memberId: string,
  seasonYear: number = new Date().getFullYear()
): Promise<{ success: boolean; error: string | null }> {
  const parsed = referentSeasonSchema.safeParse({ memberId, seasonYear });
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || 'Paramètres invalides.' };
  }

  try {
    const supabase = await createClient();
    const auth = await assertAdmin(supabase);
    if (!auth.authorized || !auth.user) {
      return { success: false, error: auth.error || 'Action réservée aux administrateurs.' };
    }

    const sb = supabase as unknown as AnyTableClient;
    const { error } = await sb.from('membership_referent_confirmations').upsert(
      {
        member_id: parsed.data.memberId,
        season_year: parsed.data.seasonYear,
        status: 'confirmed',
        confirmed_by: auth.user.id,
        confirmed_at: new Date().toISOString(),
      },
      { onConflict: 'member_id,season_year' }
    );

    if (error) return { success: false, error: error.message };

    revalidatePath('/admin');
    revalidatePath('/dashboard');
    return { success: true, error: null };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'Erreur confirmation référent' };
  }
}

/**
 * Retire manuellement le rôle référent -> visitor sans toucher à la buvette ni aux soldes.
 */
export async function revokeReferentToVisitor(
  memberId: string,
  seasonYear: number = new Date().getFullYear()
): Promise<{ success: boolean; error: string | null }> {
  const parsed = referentSeasonSchema.safeParse({ memberId, seasonYear });
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || 'Paramètres invalides.' };
  }

  try {
    const supabase = await createClient();
    const auth = await assertAdmin(supabase);
    if (!auth.authorized || !auth.user) {
      return { success: false, error: auth.error || 'Action réservée aux administrateurs.' };
    }

    const { data: target, error: targetErr } = await supabase
      .from('sbc_members')
      .select('id, role, payment_status')
      .eq('id', parsed.data.memberId)
      .single();

    if (targetErr || !target) return { success: false, error: 'Référent introuvable.' };
    if (target.role !== 'referent') {
      return { success: false, error: 'Ce membre n\'a pas le rôle référent.' };
    }

    const { error: updateErr } = await (supabase as unknown as {
      from: (t: string) => {
        update: (p: Record<string, unknown>) => {
          eq: (c: string, v: string) => Promise<{ error: { message: string } | null }>;
        };
      };
    })
      .from('sbc_members')
      .update({
        role: 'visitor',
        referent_permissions: null,
        assigned_register_id: null,
        roi_reference_title: null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', parsed.data.memberId);

    if (updateErr) return { success: false, error: updateErr.message };

    const sb = supabase as unknown as AnyTableClient;
    await sb.from('membership_referent_confirmations').upsert(
      {
        member_id: parsed.data.memberId,
        season_year: parsed.data.seasonYear,
        status: 'revoked',
        confirmed_by: auth.user.id,
        confirmed_at: new Date().toISOString(),
      },
      { onConflict: 'member_id,season_year' }
    );

    await sb.from('membership_season_rollover_logs').insert({
      season_year: parsed.data.seasonYear,
      member_id: parsed.data.memberId,
      previous_role: 'referent',
      new_role: 'visitor',
      previous_payment_status: target.payment_status,
      new_payment_status: target.payment_status,
      reason: 'retrait_referent_manuel_admin',
    });

    revalidatePath('/admin');
    revalidatePath('/admin/presences');
    revalidatePath('/admin/events');
    revalidatePath('/admin/buvette');
    revalidatePath('/dashboard');
    return { success: true, error: null };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'Erreur retrait référent' };
  }
}
