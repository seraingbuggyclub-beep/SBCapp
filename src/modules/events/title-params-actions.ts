'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { assertAdmin } from '@/lib/auth/assert-role';
import { eventTitleParamSchema, EventTitleParamRow } from './schemas/event-params.schema';

type LooseDb = {
  from: (table: string) => any; // eslint-disable-line @typescript-eslint/no-explicit-any
};

export async function getEventTitleParams(): Promise<{
  data: EventTitleParamRow[];
  error: string | null;
}> {
  try {
    const supabase = await createClient();
    const db = supabase as unknown as LooseDb;
    const { data, error } = await db
      .from('sbc_event_titles')
      .select('id, name, event_type, has_round, display_order, is_active')
      .eq('is_active', true)
      .order('display_order', { ascending: true })
      .order('name', { ascending: true });

    if (error) return { data: [], error: error.message };
    return {
      data: (data || []).map((r: any) => ({ // eslint-disable-line @typescript-eslint/no-explicit-any
        id: String(r.id),
        name: String(r.name),
        event_type: r.event_type || null,
        has_round: Boolean(r.has_round),
        display_order: Number(r.display_order || 0),
        is_active: Boolean(r.is_active ?? true),
      })),
      error: null,
    };
  } catch (err: unknown) {
    return { data: [], error: err instanceof Error ? err.message : 'Erreur lecture modèles titres.' };
  }
}

export async function upsertEventTitleParam(input: {
  id?: string;
  name: string;
  event_type?: 'sbc_race' | 'belgian_championship' | 'holiday' | 'club_meeting' | null;
  has_round?: boolean;
  display_order?: number;
}): Promise<{ success: boolean; error: string | null }> {
  const parsed = eventTitleParamSchema.safeParse({
    ...input,
    event_type: input.event_type || null,
    has_round: Boolean(input.has_round),
  });
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || 'Données invalides.' };
  }
  try {
    const supabase = await createClient();
    const auth = await assertAdmin(supabase);
    if (!auth.authorized) return { success: false, error: auth.error };

    const db = supabase as unknown as LooseDb;
    const payload = {
      name: parsed.data.name,
      event_type: parsed.data.event_type ?? null,
      has_round: parsed.data.has_round,
      display_order: parsed.data.display_order,
      updated_at: new Date().toISOString(),
    };

    const { error } = parsed.data.id
      ? await db.from('sbc_event_titles').update(payload).eq('id', parsed.data.id)
      : await db.from('sbc_event_titles').insert(payload);

    if (error) return { success: false, error: error.message };
    revalidatePath('/admin');
    revalidatePath('/admin/events');
    return { success: true, error: null };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'Erreur sauvegarde modèle.' };
  }
}

export async function deleteEventTitleParam(
  id: string
): Promise<{ success: boolean; error: string | null }> {
  try {
    const supabase = await createClient();
    const auth = await assertAdmin(supabase);
    if (!auth.authorized) return { success: false, error: auth.error };

    const db = supabase as unknown as LooseDb;
    const { error } = await db.from('sbc_event_titles').delete().eq('id', id);
    if (error) return { success: false, error: error.message };
    revalidatePath('/admin');
    revalidatePath('/admin/events');
    return { success: true, error: null };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'Erreur suppression modèle.' };
  }
}
