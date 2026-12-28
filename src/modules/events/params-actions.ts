'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { assertAdmin } from '@/lib/auth/assert-role';
import type { MealOptionItem, RaceCategoryItem } from '@/types/models';
import {
  mealOptionParamSchema,
  MealOptionParamRow,
  raceCategoryParamSchema,
  RaceCategoryParamRow,
} from './schemas/event-params.schema';
import type { UpcomingTrackEvent } from '@/modules/tracks/utils/track-reservation';

type LooseDb = {
  from: (table: string) => any; // eslint-disable-line @typescript-eslint/no-explicit-any
};

export async function getRaceCategoryParams(): Promise<{
  data: RaceCategoryParamRow[];
  error: string | null;
}> {
  try {
    const supabase = await createClient();
    const db = supabase as unknown as LooseDb;
    const { data, error } = await db
      .from('sbc_race_categories')
      .select('id, name, default_fee, power_type, display_order, is_active')
      .eq('is_active', true)
      .order('display_order', { ascending: true })
      .order('name', { ascending: true });

    if (error) throw error;
    return {
      data: (data || []).map((r: any) => ({ // eslint-disable-line @typescript-eslint/no-explicit-any
        id: String(r.id),
        name: String(r.name),
        default_fee: Number(r.default_fee || 0),
        power_type: String(r.power_type || 'Electric'),
        display_order: Number(r.display_order || 0),
        is_active: Boolean(r.is_active ?? true),
      })),
      error: null,
    };
  } catch (err: unknown) {
    return { data: [], error: err instanceof Error ? err.message : 'Erreur lecture catégories.' };
  }
}

export async function getMealOptionParams(): Promise<{
  data: MealOptionParamRow[];
  error: string | null;
}> {
  try {
    const supabase = await createClient();
    const db = supabase as unknown as LooseDb;
    const { data, error } = await db
      .from('sbc_meal_options')
      .select('id, name, default_price, description, display_order, is_active')
      .eq('is_active', true)
      .order('display_order', { ascending: true })
      .order('name', { ascending: true });

    if (error) throw error;
    return {
      data: (data || []).map((r: any) => ({ // eslint-disable-line @typescript-eslint/no-explicit-any
        id: String(r.id),
        name: String(r.name),
        default_price: Number(r.default_price || 0),
        description: r.description ? String(r.description) : null,
        display_order: Number(r.display_order || 0),
        is_active: Boolean(r.is_active ?? true),
      })),
      error: null,
    };
  } catch (err: unknown) {
    return { data: [], error: err instanceof Error ? err.message : 'Erreur lecture options repas.' };
  }
}

/**
 * Retourne un snapshot complet (copie fraiche) des parametres globaux pour pre-charger
 * systematiquement le formulaire de creation d'evenement.
 */
export async function getEventDefaultsSnapshot(): Promise<{
  categories: RaceCategoryItem[];
  meals: MealOptionItem[];
}> {
  const [catsRes, mealsRes] = await Promise.all([
    getRaceCategoryParams(),
    getMealOptionParams(),
  ]);

  return {
    categories: (catsRes.data || []).map((c) => ({
      name: c.name,
      fee: c.default_fee,
      type: c.power_type,
    })),
    meals: (mealsRes.data || []).map((m) => ({
      name: m.name,
      price: m.default_price,
      desc: m.description || '',
    })),
  };
}

export async function upsertRaceCategoryParam(input: {
  id?: string;
  name: string;
  default_fee: number;
  power_type: string;
  display_order?: number;
}): Promise<{ success: boolean; error: string | null }> {
  const parsed = raceCategoryParamSchema.safeParse(input);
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
      default_fee: parsed.data.default_fee,
      power_type: parsed.data.power_type,
      display_order: parsed.data.display_order,
      updated_at: new Date().toISOString(),
    };

    const { error } = parsed.data.id
      ? await db.from('sbc_race_categories').update(payload).eq('id', parsed.data.id)
      : await db.from('sbc_race_categories').insert(payload);

    if (error) return { success: false, error: error.message };
    revalidatePath('/admin');
    revalidatePath('/admin/events');
    return { success: true, error: null };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'Erreur sauvegarde catégorie.' };
  }
}

export async function deleteRaceCategoryParam(
  id: string
): Promise<{ success: boolean; error: string | null }> {
  try {
    const supabase = await createClient();
    const auth = await assertAdmin(supabase);
    if (!auth.authorized) return { success: false, error: auth.error };

    const db = supabase as unknown as LooseDb;
    const { error } = await db.from('sbc_race_categories').delete().eq('id', id);
    if (error) return { success: false, error: error.message };
    revalidatePath('/admin');
    revalidatePath('/admin/events');
    return { success: true, error: null };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'Erreur suppression catégorie.' };
  }
}

export async function upsertMealOptionParam(input: {
  id?: string;
  name: string;
  default_price: number;
  description?: string | null;
  display_order?: number;
}): Promise<{ success: boolean; error: string | null }> {
  const parsed = mealOptionParamSchema.safeParse(input);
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
      default_price: parsed.data.default_price,
      description: parsed.data.description || null,
      display_order: parsed.data.display_order,
      updated_at: new Date().toISOString(),
    };

    const { error } = parsed.data.id
      ? await db.from('sbc_meal_options').update(payload).eq('id', parsed.data.id)
      : await db.from('sbc_meal_options').insert(payload);

    if (error) return { success: false, error: error.message };
    revalidatePath('/admin');
    revalidatePath('/admin/events');
    return { success: true, error: null };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'Erreur sauvegarde option repas.' };
  }
}

export async function deleteMealOptionParam(
  id: string
): Promise<{ success: boolean; error: string | null }> {
  try {
    const supabase = await createClient();
    const auth = await assertAdmin(supabase);
    if (!auth.authorized) return { success: false, error: auth.error };

    const db = supabase as unknown as LooseDb;
    const { error } = await db.from('sbc_meal_options').delete().eq('id', id);
    if (error) return { success: false, error: error.message };
    revalidatePath('/admin');
    revalidatePath('/admin/events');
    return { success: true, error: null };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'Erreur suppression option repas.' };
  }
}

/**
 * Evenements ouverts lies a une piste dans la fenetre [J-1 .. J+8] pour calculer
 * le statut dynamique sur Direct Circuit & Meteo SBC.
 */
export async function getUpcomingTrackReservations(): Promise<{
  events: UpcomingTrackEvent[];
  error: string | null;
}> {
  try {
    const supabase = await createClient();
    const now = new Date();
    const start = new Date(now.getTime() - 86400000).toISOString().slice(0, 10);
    const end = new Date(now.getTime() + 9 * 86400000).toISOString().slice(0, 10);

    const db = supabase as unknown as LooseDb;
    const { data, error } = await db
      .from('sbc_events')
      .select('id, title, event_date, track_id')
      .eq('status', 'open')
      .not('track_id', 'is', null)
      .gte('event_date', start)
      .lte('event_date', end)
      .order('event_date', { ascending: true });

    if (error) return { events: [], error: error.message };
    return {
      events: (data || []).map((e: any) => ({ // eslint-disable-line @typescript-eslint/no-explicit-any
        id: String(e.id),
        title: String(e.title),
        event_date: String(e.event_date),
        track_id: e.track_id ? String(e.track_id) : null,
      })),
      error: null,
    };
  } catch (err: unknown) {
    return { events: [], error: err instanceof Error ? err.message : 'Erreur réservations pistes.' };
  }
}
