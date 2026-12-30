'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { 
  ClubEvent, 
  ClubEventInsert, 
  ClubEventUpdate, 
  EventFormData, 
  EventType, 
  RaceCategoryItem, 
  MealOptionItem, 
  SelectedCategoryItem, 
  SelectedMealItem,
  Json
} from '@/types/models';
import { isSuperAdmin } from '@/modules/admin/permissions';
import { assertAdmin } from '@/lib/auth/assert-role';
import { registerForEventSchema, updateEventRegistrationSchema } from './schemas/registration.schema';
import { eventTrackAssignmentSchema } from './schemas/event-params.schema';

export type { RaceCategoryItem, MealOptionItem, EventType, EventFormData, SelectedCategoryItem, SelectedMealItem };
export type EventFormDataWithTrack = EventFormData & { track_id?: string | null };

const optionalHttpsUrlSchema = z
  .string()
  .trim()
  .refine(
    (val) => {
      if (!val) return true;
      try {
        const parsed = new URL(val);
        return parsed.protocol === 'https:';
      } catch {
        return false;
      }
    },
    { message: "L'URL externe doit utiliser le protocole sécurisé https://." }
  )
  .nullable()
  .optional();

const eventAdminPayloadSchema = z.object({
  registration_fee: z
    .number({ message: "Frais d'inscription invalides." })
    .finite("Frais d'inscription invalides.")
    .min(0, "Les frais d'inscription ne peuvent pas être négatifs.")
    .max(5000, "Frais d'inscription excessifs.")
    .optional(),
  max_participants: z
    .number({ message: 'Nombre maximum de participants invalide.' })
    .finite('Nombre maximum de participants invalide.')
    .int('Le nombre maximum de participants doit être un entier.')
    .positive('Le nombre maximum de participants doit être positif.')
    .max(10000, 'Nombre maximum de participants excessif.')
    .nullable()
    .optional(),
  external_link: optionalHttpsUrlSchema,
});

// 1. Récupérer tous les événements ouverts (public / membres)
export async function getActiveEvents(): Promise<{ data: ClubEvent[]; error: string | null }> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('sbc_events')
    .select('*')
    .in('status', ['open'])
    .order('event_date', { ascending: true });

  if (error) {
    // Si la colonne status n'existe pas encore sur une ancienne version du schéma, fallback sur SELECT all
    const fallback = await supabase
      .from('sbc_events')
      .select('*')
      .order('event_date', { ascending: true });
    
    return { data: (fallback.data as ClubEvent[]) || [], error: fallback.error?.message || null };
  }
  return { data: (data as ClubEvent[]) || [], error: null };
}

// 2. Récupérer tous les événements (Backoffice Admin) avec compteur d'inscriptions
export async function getAllEventsAdmin(): Promise<{ data: (ClubEvent & { registrations_count: number })[]; error: string | null }> {
  const supabase = await createClient();
  const auth = await assertAdmin(supabase);
  if (!auth.authorized) {
    return { data: [], error: auth.error || 'Accès réservé aux administrateurs.' };
  }

  const { data: events, error } = await supabase
    .from('sbc_events')
    .select(`
      *,
      sbc_event_registrations (
        id
      )
    `)
    .order('event_date', { ascending: true });

  if (error) {
    return { data: [], error: error.message };
  }

  const formatted = ((events || []) as (ClubEvent & { sbc_event_registrations?: { id: string }[] })[]).map((ev) => ({
    ...ev,
    registrations_count: ev.sbc_event_registrations?.length || 0,
  }));

  return { data: formatted, error: null };
}

// 3. Créer un nouvel événement (Admin)
export async function createEventAdmin(formData: EventFormDataWithTrack): Promise<{ data: ClubEvent | null; error: string | null }> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { data: null, error: 'Non authentifié' };

  const { data: member } = await supabase
    .from('sbc_members')
    .select('role, email')
    .eq('id', user.id)
    .single();

  const isSuper = isSuperAdmin(member?.email || user.email);
  if (!isSuper && member?.role !== 'admin') {
    return { data: null, error: 'Action réservée aux administrateurs.' };
  }

  const parsedTrack = eventTrackAssignmentSchema.safeParse({
    event_type: formData.event_type || 'sbc_race',
    track_id: formData.track_id || null,
  });
  if (!parsedTrack.success) {
    return { data: null, error: parsedTrack.error.issues[0]?.message || 'Piste invalide.' };
  }

  const parsedFields = eventAdminPayloadSchema.safeParse({
    registration_fee: formData.registration_fee !== undefined ? Number(formData.registration_fee) : undefined,
    max_participants:
      formData.max_participants !== undefined && formData.max_participants !== null
        ? Number(formData.max_participants)
        : formData.max_participants,
    external_link: formData.external_link ?? null,
  });
  if (!parsedFields.success) {
    return { data: null, error: parsedFields.error.issues[0]?.message || 'Données événement invalides.' };
  }

  const payload = {
    title: formData.title,
    description: formData.description || null,
    event_date: formData.event_date,
    start_time: formData.start_time || '09:00:00',
    end_time: formData.end_time || '18:00:00',
    category: formData.category || 'Compétition',
    location: formData.location || 'Seraing Buggy Track, Belgium',
    registration_fee: parsedFields.data.registration_fee ?? 0,
    status: formData.status || 'open',
    event_type: (formData.event_type as ClubEventInsert['event_type']) || 'sbc_race',
    has_registration: formData.has_registration ?? true,
    external_link: parsedFields.data.external_link || null,
    categories: (formData.categories as unknown as Json) || null,
    meal_options: (formData.meal_options as unknown as Json) || null,
    max_participants: parsedFields.data.max_participants ?? null,
    track_id: formData.track_id || null,
  } as ClubEventInsert;

  const { data, error } = await supabase
    .from('sbc_events')
    .insert(payload)
    .select()
    .single();

  if (error) {
    return { data: null, error: error.message };
  }

  revalidatePath('/');
  revalidatePath('/events');
  revalidatePath('/admin/events');
  revalidatePath('/admin');
  return { data: (data as ClubEvent) || null, error: null };
}

// 4. Mettre à jour un événement existant (Admin)
export async function updateEventAdmin(eventId: string, formData: Partial<EventFormDataWithTrack>): Promise<{ data: ClubEvent | null; error: string | null }> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { data: null, error: 'Non authentifié' };

  const { data: member } = await supabase
    .from('sbc_members')
    .select('role, email')
    .eq('id', user.id)
    .single();

  const isSuper = isSuperAdmin(member?.email || user.email);
  if (!isSuper && member?.role !== 'admin') {
    return { data: null, error: 'Action réservée aux administrateurs.' };
  }

  const parsedFields = eventAdminPayloadSchema.safeParse({
    registration_fee: formData.registration_fee !== undefined ? Number(formData.registration_fee) : undefined,
    max_participants:
      formData.max_participants !== undefined && formData.max_participants !== null
        ? Number(formData.max_participants)
        : formData.max_participants,
    external_link: formData.external_link !== undefined ? formData.external_link : undefined,
  });
  if (!parsedFields.success) {
    return { data: null, error: parsedFields.error.issues[0]?.message || 'Données événement invalides.' };
  }

  const updatePayload = {
    ...(formData.title ? { title: formData.title } : {}),
    ...(formData.description !== undefined ? { description: formData.description } : {}),
    ...(formData.event_date ? { event_date: formData.event_date } : {}),
    ...(formData.start_time ? { start_time: formData.start_time } : {}),
    ...(formData.end_time ? { end_time: formData.end_time } : {}),
    ...(formData.category ? { category: formData.category } : {}),
    ...(formData.location ? { location: formData.location } : {}),
    ...(parsedFields.data.registration_fee !== undefined ? { registration_fee: parsedFields.data.registration_fee } : {}),
    ...(formData.status ? { status: formData.status } : {}),
    ...(formData.event_type ? { event_type: formData.event_type as ClubEventUpdate['event_type'] } : {}),
    ...(formData.has_registration !== undefined ? { has_registration: formData.has_registration } : {}),
    ...(formData.external_link !== undefined ? { external_link: parsedFields.data.external_link || null } : {}),
    ...(formData.categories ? { categories: formData.categories as unknown as Json } : {}),
    ...(formData.meal_options ? { meal_options: formData.meal_options as unknown as Json } : {}),
    ...(formData.max_participants !== undefined ? { max_participants: parsedFields.data.max_participants ?? null } : {}),
    ...(formData.track_id !== undefined ? { track_id: formData.track_id || null } : {}),
  } as ClubEventUpdate;

  const { data, error } = await supabase
    .from('sbc_events')
    .update(updatePayload)
    .eq('id', eventId)
    .select()
    .single();

  if (error) {
    return { data: null, error: error.message };
  }

  revalidatePath('/');
  revalidatePath('/events');
  revalidatePath('/admin/events');
  revalidatePath('/admin');
  return { data: (data as ClubEvent) || null, error: null };
}

// 5. Supprimer un événement (Admin)
export async function deleteEventAdmin(eventId: string): Promise<{ success: boolean; error: string | null }> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { success: false, error: 'Non authentifié' };

  const { data: member } = await supabase
    .from('sbc_members')
    .select('role, email')
    .eq('id', user.id)
    .single();

  const isSuper = isSuperAdmin(member?.email || user.email);
  if (!isSuper && member?.role !== 'admin') {
    return { success: false, error: 'Action réservée aux administrateurs.' };
  }

  const { error } = await supabase
    .from('sbc_events')
    .delete()
    .eq('id', eventId);

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath('/events');
  revalidatePath('/admin/events');
  revalidatePath('/admin');
  return { success: true, error: null };
}

// 6. Inscrire un pilote à un événement (recalcul serveur strict des tarifs)
export async function registerForEvent(registration: {
  event_id: string;
  member_id: string;
  selected_categories: SelectedCategoryItem[];
  selected_meals: SelectedMealItem[];
  transponder_id: string;
  total_paid: number;
  race_category?: string;
}) {
  const parsed = registerForEventSchema.safeParse(registration);
  if (!parsed.success) {
    return { data: null, error: parsed.error.issues[0]?.message || 'Données inscription invalides.' };
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return { data: null, error: 'Vous devez être connecté pour vous inscrire.' };
  }

  const { data: callerProfile } = await supabase
    .from('sbc_members')
    .select('role')
    .eq('id', user.id)
    .maybeSingle();

  const callerIsAdmin = callerProfile?.role === 'admin';
  if (parsed.data.member_id !== user.id && !callerIsAdmin) {
    return { data: null, error: 'Action non autorisée pour ce compte.' };
  }

  if (!callerIsAdmin && callerProfile?.role === 'visitor') {
    return { data: null, error: 'Les comptes visiteurs ne peuvent pas s’inscrire aux courses.' };
  }

  const { data: eventRow, error: eventErr } = await supabase
    .from('sbc_events')
    .select('categories, meal_options, registration_fee, status')
    .eq('id', parsed.data.event_id)
    .single();

  if (eventErr || !eventRow) {
    return { data: null, error: 'Événement introuvable.' };
  }

  const eventCats = Array.isArray(eventRow.categories) ? (eventRow.categories as unknown as RaceCategoryItem[]) : [];
  const eventMeals = Array.isArray(eventRow.meal_options) ? (eventRow.meal_options as unknown as MealOptionItem[]) : [];

  const activeCategories: SelectedCategoryItem[] = [];
  for (const sel of parsed.data.selected_categories) {
    const dbCat = eventCats.find((c) => c.name === sel.name);
    if (!dbCat) {
      return { data: null, error: `Catégorie non reconnue : ${sel.name}` };
    }
    activeCategories.push({ ...sel, fee: Number(dbCat.fee || 0) });
  }
  const raceCategoryText = parsed.data.race_category || activeCategories.map((c) => c.name).join(', ');

  const activeMeals: SelectedMealItem[] = [];
  for (const sel of (parsed.data.selected_meals || []).filter((m) => (m.quantity || 0) > 0)) {
    const dbMeal = eventMeals.find((m) => m.name === sel.name);
    if (!dbMeal) {
      return { data: null, error: `Option repas non reconnue : ${sel.name}` };
    }
    activeMeals.push({ ...sel, unit_price: Number(dbMeal.price || 0) });
  }
  const food_options_text = activeMeals.map((m) => `${m.name} x${m.quantity}`);

  const serverAmountDue = Number(
    (
      activeCategories.reduce((acc, c) => acc + c.fee, 0) +
      activeMeals.reduce((acc, m) => acc + m.quantity * m.unit_price, 0)
    ).toFixed(2)
  );

  const { data, error } = await supabase
    .from('sbc_event_registrations')
    .insert({
      event_id: parsed.data.event_id,
      member_id: parsed.data.member_id,
      race_category: raceCategoryText,
      food_options: food_options_text,
      selected_meals: activeMeals as unknown as Json,
      selected_categories: activeCategories as unknown as Json,
      transponder_id: parsed.data.transponder_id || null,
      amount_due: serverAmountDue,
      total_paid: 0,
      payment_status: 'pending',
    })
    .select()
    .single();

  if (error) {
    return { data: null, error: error.message };
  }

  revalidatePath('/dashboard');
  revalidatePath('/events');
  revalidatePath('/admin/events');
  return { data, error: null };
}

// 7. Mettre à jour une inscription existante (validation Zod, droits et recalcul serveur strict)
export async function updateEventRegistration(registrationId: string, payload: {
  selected_categories: SelectedCategoryItem[];
  selected_meals: SelectedMealItem[];
  transponder_id: string;
  total_paid?: number;
  race_category?: string;
}) {
  const parsed = updateEventRegistrationSchema.safeParse({
    registrationId,
    selected_categories: payload.selected_categories,
    selected_meals: payload.selected_meals,
    transponder_id: payload.transponder_id,
    race_category: payload.race_category,
  });
  if (!parsed.success) {
    return { data: null, error: parsed.error.issues[0]?.message || 'Données de mise à jour invalides.' };
  }

  const supabase = await createClient();

  // 1. Vérifier l'authentification
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return { data: null, error: 'Vous devez être connecté pour modifier votre inscription.' };
  }

  const { data: callerProfile } = await supabase
    .from('sbc_members')
    .select('role')
    .eq('id', user.id)
    .maybeSingle();
  const callerIsAdmin = callerProfile?.role === 'admin';

  // 2. Récupérer l'inscription existante et l'événement associé
  const { data: existingReg, error: fetchError } = await supabase
    .from('sbc_event_registrations')
    .select(`
      id,
      event_id,
      member_id,
      payment_status,
      sbc_events (
        id,
        event_date,
        start_time,
        categories,
        meal_options
      )
    `)
    .eq('id', parsed.data.registrationId)
    .maybeSingle();

  if (fetchError || !existingReg) {
    return { data: null, error: 'Inscription introuvable.' };
  }

  if (existingReg.member_id !== user.id && !callerIsAdmin) {
    return { data: null, error: 'Action non autorisée pour cette inscription.' };
  }

  if (!callerIsAdmin && existingReg.payment_status !== 'pending') {
    return { data: null, error: 'Impossible de modifier une inscription déjà validée ou annulée.' };
  }

  // 3. Vérification de la règle des 48h (sauf admin)
  const eventInfo = existingReg.sbc_events as unknown as {
    id: string;
    event_date: string;
    start_time?: string;
    categories?: Json;
    meal_options?: Json;
  } | null;
  if (!callerIsAdmin && eventInfo?.event_date) {
    const eventDateTime = new Date(`${eventInfo.event_date}T${eventInfo.start_time || '09:00:00'}`);
    const diffHours = (eventDateTime.getTime() - Date.now()) / (1000 * 60 * 60);
    if (diffHours < 48) {
      return {
        data: null,
        error: 'Les modifications sont verrouillées à moins de 48h du départ. Veuillez contacter la direction de course.',
      };
    }
  }

  // 4. Recalcul strict des tarifs depuis la DB (aucune confiance dans le payload client)
  const eventCats = Array.isArray(eventInfo?.categories) ? (eventInfo.categories as unknown as RaceCategoryItem[]) : [];
  const eventMeals = Array.isArray(eventInfo?.meal_options) ? (eventInfo.meal_options as unknown as MealOptionItem[]) : [];

  const activeCategories: SelectedCategoryItem[] = [];
  for (const sel of parsed.data.selected_categories) {
    const dbCat = eventCats.find((c) => c.name === sel.name);
    if (!dbCat) {
      return { data: null, error: `Catégorie non reconnue : ${sel.name}` };
    }
    activeCategories.push({ ...sel, fee: Number(dbCat.fee || 0) });
  }
  const raceCategoryText = parsed.data.race_category || activeCategories.map((c) => c.name).join(', ');

  const activeMeals: SelectedMealItem[] = [];
  for (const sel of (parsed.data.selected_meals || []).filter((m) => (m.quantity || 0) > 0)) {
    const dbMeal = eventMeals.find((m) => m.name === sel.name);
    if (!dbMeal) {
      return { data: null, error: `Option repas non reconnue : ${sel.name}` };
    }
    activeMeals.push({ ...sel, unit_price: Number(dbMeal.price || 0) });
  }
  const food_options_text = activeMeals.map((m) => `${m.name} x${m.quantity}`);

  const serverAmountDue = Number(
    (
      activeCategories.reduce((acc, c) => acc + c.fee, 0) +
      activeMeals.reduce((acc, m) => acc + m.quantity * m.unit_price, 0)
    ).toFixed(2)
  );

  let updateQuery = supabase
    .from('sbc_event_registrations')
    .update({
      race_category: raceCategoryText,
      food_options: food_options_text,
      selected_meals: activeMeals as unknown as Json,
      selected_categories: activeCategories as unknown as Json,
      transponder_id: parsed.data.transponder_id || null,
      amount_due: serverAmountDue,
    })
    .eq('id', parsed.data.registrationId);

  if (!callerIsAdmin) {
    updateQuery = updateQuery.eq('member_id', user.id).eq('payment_status', 'pending');
  }

  const { data, error } = await updateQuery.select().maybeSingle();

  if (error) {
    return { data: null, error: error.message };
  }

  revalidatePath('/dashboard');
  revalidatePath('/events');
  revalidatePath('/admin/events');
  return { data: data || { id: parsed.data.registrationId }, error: null };
}

// 8. Récupérer toutes les inscriptions d'un membre avec les détails des événements
export async function getMemberRegistrations(memberId: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return { data: [], error: 'Non authentifié.' };
  }
  if (user.id !== memberId) {
    const auth = await assertAdmin(supabase, user);
    if (!auth.authorized) {
      return { data: [], error: 'Action non autorisée pour ce compte.' };
    }
  }
  const { data, error } = await supabase
    .from('sbc_event_registrations')
    .select(`
      id,
      event_id,
      race_category,
      food_options,
      selected_meals,
      selected_categories,
      transponder_id,
      amount_due,
      total_paid,
      payment_status,
      payment_method,
      validated_at,
      created_at,
      sbc_events (
        id,
        title,
        description,
        event_date,
        start_time,
        location
      )
    `)
    .eq('member_id', memberId)
    .order('created_at', { ascending: false });

  if (error) {
    return { data: [], error: error.message };
  }
  return { data: data || [], error: null };
}

// 9. Récupérer la liste des inscrits pour un événement donné (Admin)
export async function getEventRegistrationsAdmin(eventId: string) {
  const supabase = await createClient();
  const auth = await assertAdmin(supabase);
  if (!auth.authorized) {
    return { data: [], error: auth.error || 'Accès refusé.' };
  }
  const { data, error } = await supabase
    .from('sbc_event_registrations')
    .select(`
      id,
      race_category,
      food_options,
      selected_meals,
      selected_categories,
      transponder_id,
      amount_due,
      total_paid,
      payment_status,
      payment_method,
      validated_at,
      created_at,
      sbc_members (
        id,
        first_name,
        last_name,
        email,
        phone,
        license_number
      )
    `)
    .eq('event_id', eventId)
    .order('created_at', { ascending: false });

  if (error) {
    return { data: [], error: error.message };
  }
  return { data: data || [], error: null };
}
