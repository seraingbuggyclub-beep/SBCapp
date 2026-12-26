'use server';

import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { isSuperAdmin } from '@/modules/admin/permissions';
import { isSimulatorTestAccount } from '@/modules/members/utils/test-accounts';

export interface NewRegisteredMember {
  id: string;
  first_name: string;
  last_name: string;
  role: string;
  created_at: string;
}

export interface NewMembersResult {
  count: number;
  latestMembers: NewRegisteredMember[];
  lastSeenAt: string | null;
  error: string | null;
}

const markSeenSchema = z.object({
  seenAt: z.string().datetime().optional(),
});

async function resolveMembersViewer() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { supabase, user: null, allowed: false };

  const { data: profile } = await supabase
    .from('sbc_members')
    .select('role, email, referent_permissions')
    .eq('id', user.id)
    .single();

  if (!profile) return { supabase, user, allowed: false };

  const isAdmin = isSuperAdmin(profile.email || user.email) || profile.role === 'admin';
  const isReferent = profile.role === 'referent';
  const refPerms = (profile.referent_permissions || {}) as Record<string, unknown>;
  const allowed = isAdmin || (isReferent && Boolean(refPerms.can_view_members_registry));

  return { supabase, user, allowed };
}

/**
 * Récupère les nouveaux inscrits depuis le dernier clic sur "Vu" de l'utilisateur courant.
 * Initialise la ligne à now() s'il s'agit du premier accès d'un admin/référent nouvellement promu.
 */
export async function getNewRegisteredMembers(): Promise<NewMembersResult> {
  try {
    const { supabase, user, allowed } = await resolveMembersViewer();
    if (!user || !allowed) {
      return { count: 0, latestMembers: [], lastSeenAt: null, error: null };
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const seenTable = (supabase as any).from('sbc_admin_seen_state');
    const { data: seenRow, error: seenErr } = await seenTable
      .select('last_seen_members_at')
      .eq('user_id', user.id)
      .maybeSingle();

    if (seenErr) {
      return { count: 0, latestMembers: [], lastSeenAt: null, error: seenErr.message };
    }

    if (!seenRow?.last_seen_members_at) {
      const nowIso = new Date().toISOString();
      await seenTable.upsert({
        user_id: user.id,
        last_seen_members_at: nowIso,
        updated_at: nowIso,
      });
      return { count: 0, latestMembers: [], lastSeenAt: nowIso, error: null };
    }

    const lastSeenAt: string = seenRow.last_seen_members_at;
    const { data: candidates, error: membersErr } = await supabase
      .from('sbc_members')
      .select('id, first_name, last_name, email, license_number, fba_license_number, role, created_at')
      .gt('created_at', lastSeenAt)
      .neq('id', user.id)
      .order('created_at', { ascending: false });

    if (membersErr) {
      return { count: 0, latestMembers: [], lastSeenAt, error: membersErr.message };
    }

    const latestMembers: NewRegisteredMember[] = (candidates || [])
      .filter((m) => !isSimulatorTestAccount(m))
      .map((m) => ({
        id: m.id,
        first_name: m.first_name || '',
        last_name: m.last_name || '',
        role: m.role || 'visitor',
        created_at: m.created_at || '',
      }));

    return {
      count: latestMembers.length,
      latestMembers,
      lastSeenAt,
      error: null,
    };
  } catch (err: unknown) {
    return {
      count: 0,
      latestMembers: [],
      lastSeenAt: null,
      error: err instanceof Error ? err.message : 'Erreur chargement nouveaux inscrits',
    };
  }
}

/**
 * Met à jour last_seen_members_at à now() pour l'admin/référent courant.
 */
export async function markNewMembersSeen(
  input?: { seenAt?: string }
): Promise<{ success: boolean; error: string | null }> {
  try {
    const parsed = markSeenSchema.safeParse(input ?? {});
    if (!parsed.success) {
      return { success: false, error: 'Parametre invalide.' };
    }

    const { supabase, user, allowed } = await resolveMembersViewer();
    if (!user || !allowed) {
      return { success: false, error: 'Acces refuse.' };
    }

    const nowMs = Date.now();
    const candidateMs = parsed.data.seenAt ? new Date(parsed.data.seenAt).getTime() : nowMs;
    const effectiveIso = new Date(Math.min(candidateMs, nowMs)).toISOString();

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (supabase as any).from('sbc_admin_seen_state').upsert({
      user_id: user.id,
      last_seen_members_at: effectiveIso,
      updated_at: new Date(nowMs).toISOString(),
    });

    if (error) {
      return { success: false, error: error.message };
    }

    revalidatePath('/admin');
    return { success: true, error: null };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Erreur mise a jour horodatage',
    };
  }
}
