'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { assertReferentOrAdmin } from '@/lib/auth/assert-role';
import {
  buildTeamSepaCommunication,
  CreateTeamRegistrationInput,
  createTeamRegistrationSchema,
  MarkTeamPaymentInput,
  markTeamPaymentSchema,
} from '../schemas/team-registration.schema';

type LooseDb = {
  from: (table: string) => any; // eslint-disable-line @typescript-eslint/no-explicit-any
};

export interface CreatedTeamPaymentItem {
  id: string;
  label: string;
  amount: number;
  communication: string;
}

export interface CreatedTeamSummary {
  team_id: string;
  team_name: string;
  category_name: string;
  payment_mode: 'global' | 'individual';
  total_amount: number;
  payments: CreatedTeamPaymentItem[];
}

function extractCategoryFee(rawCategories: unknown, categoryName: string): number {
  if (!Array.isArray(rawCategories)) return 0;
  for (const item of rawCategories) {
    if (typeof item === 'object' && item !== null) {
      const name = String((item as { name?: unknown }).name || '');
      if (name.toLowerCase() === categoryName.toLowerCase()) {
        const fee = Number((item as { fee?: unknown }).fee || 0);
        return Number.isFinite(fee) && fee >= 0 ? fee : 0;
      }
    }
  }
  return 0;
}

export async function createTeamRegistration(
  input: CreateTeamRegistrationInput
): Promise<{ success: boolean; summary?: CreatedTeamSummary; error: string | null }> {
  const parsed = createTeamRegistrationSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || 'Données invalides.' };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return { success: false, error: 'Vous devez être connecté pour inscrire une équipe.' };
    }

    const db = supabase as unknown as LooseDb;
    const [{ data: ev, error: evErr }, { data: captain }] = await Promise.all([
      db.from('sbc_events').select('id, categories, status').eq('id', parsed.data.event_id).maybeSingle(),
      db.from('sbc_members').select('first_name, last_name').eq('id', user.id).maybeSingle(),
    ]);

    if (evErr || !ev) {
      return { success: false, error: 'Événement introuvable.' };
    }

    // Calcul strict côté serveur depuis le tarif officiel de l'événement
    const baseFee = extractCategoryFee(ev.categories, parsed.data.category_name);
    const memberCount = parsed.data.members.length;
    const totalAmount = Number((baseFee).toFixed(2));
    const perPilotAmount =
      parsed.data.payment_mode === 'individual'
        ? Number((totalAmount / memberCount).toFixed(2))
        : 0;

    const { data: team, error: tErr } = await db
      .from('event_teams')
      .insert({
        event_id: parsed.data.event_id,
        category_name: parsed.data.category_name,
        team_name: parsed.data.team_name,
        captain_member_id: user.id,
        payment_mode: parsed.data.payment_mode,
        payment_status: 'pending',
        total_amount: totalAmount,
      })
      .select('id')
      .single();

    if (tErr || !team) {
      return { success: false, error: tErr?.message || 'Erreur création équipe.' };
    }

    const teamId = String(team.id);
    const memberRows = parsed.data.members.map((m) => ({
      team_id: teamId,
      member_id: m.member_id ?? null,
      display_name: m.display_name,
      license_number: m.license_number ?? null,
      payment_status: 'pending',
      amount_due: perPilotAmount,
    }));

    const { data: insertedMembers, error: mErr } = await db
      .from('event_team_members')
      .insert(memberRows)
      .select('id, display_name, amount_due');

    if (mErr) {
      await db.from('event_teams').delete().eq('id', teamId);
      return { success: false, error: mErr.message };
    }

    const captainName =
      `${captain?.last_name || ''} ${captain?.first_name || ''}`.trim() ||
      parsed.data.members[0].display_name;

    const payments: CreatedTeamPaymentItem[] =
      parsed.data.payment_mode === 'global'
        ? [
            {
              id: teamId,
              label: `Paiement global équipe ${parsed.data.team_name}`,
              amount: totalAmount,
              communication: buildTeamSepaCommunication(captainName, parsed.data.team_name),
            },
          ]
        : (insertedMembers || []).map((im: any) => ({ // eslint-disable-line @typescript-eslint/no-explicit-any
            id: String(im.id),
            label: String(im.display_name),
            amount: Number(im.amount_due || 0),
            communication: buildTeamSepaCommunication(String(im.display_name), parsed.data.team_name),
          }));

    revalidatePath('/events');
    revalidatePath('/admin/events');
    return {
      success: true,
      summary: {
        team_id: teamId,
        team_name: parsed.data.team_name,
        category_name: parsed.data.category_name,
        payment_mode: parsed.data.payment_mode,
        total_amount: totalAmount,
        payments,
      },
      error: null,
    };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'Erreur inscription équipe.' };
  }
}

export async function markTeamPaymentStatus(
  input: MarkTeamPaymentInput
): Promise<{ success: boolean; error: string | null }> {
  const parsed = markTeamPaymentSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || 'Données invalides.' };
  }

  try {
    const supabase = await createClient();
    const auth = await assertReferentOrAdmin(supabase, null, 'can_manage_event_registrations');
    if (!auth.authorized) {
      return { success: false, error: auth.error || 'Accès refusé.' };
    }

    const db = supabase as unknown as LooseDb;
    const table = parsed.data.target === 'team' ? 'event_teams' : 'event_team_members';
    const patch =
      parsed.data.target === 'member'
        ? {
            payment_status: parsed.data.status,
            paid_at: parsed.data.status === 'paid' ? new Date().toISOString() : null,
          }
        : { payment_status: parsed.data.status };

    const { error } = await db.from(table).update(patch).eq('id', parsed.data.id);
    if (error) return { success: false, error: error.message };

    revalidatePath('/events');
    revalidatePath('/admin/events');
    return { success: true, error: null };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'Erreur mise à jour paiement.' };
  }
}
