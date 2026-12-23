'use server';

import { cache } from 'react';
import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { MemberProfile, MemberProfileCreateInput, MemberProfileUpdateInput, MemberUpdate } from '@/types/models';
import { createMemberProfileSchema, upgradeToAnnualSchema, UpgradeToAnnualInput } from './schemas/auth.schema';

export const getCurrentUser = cache(async () => {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return null;
  return user;
});

export const getMemberProfile = cache(async (userId: string): Promise<{ data: MemberProfile | null; error: string | null }> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('sbc_members')
    .select('*')
    .eq('id', userId)
    .single();

  if (error) {
    return { data: null, error: error.message };
  }
  return { data: (data as MemberProfile) || null, error: null };
});

export async function createMemberProfile(profile: MemberProfileCreateInput): Promise<{ data: MemberProfile | null; error: string | null }> {
  const parsedResult = createMemberProfileSchema.safeParse({
    ...profile,
    role: profile.role || 'visitor',
  });
  if (!parsedResult.success) {
    return { data: null, error: parsedResult.error.issues[0]?.message || "Données d'inscription invalides." };
  }
  const parsed = parsedResult.data;
  const supabase = await createClient();
  const nowIso = new Date().toISOString();
  const isPilot = parsed.role === 'member' || parsed.role === 'daily_member';

  const { data, error } = await supabase
    .from('sbc_members')
    .upsert({
      id: parsed.id,
      email: parsed.email,
      first_name: parsed.first_name,
      last_name: parsed.last_name,
      role: parsed.role,
      phone: parsed.phone || null,
      license_number: parsed.license_number || null,
      street_number: parsed.street_number || null,
      zip_code: parsed.zip_code || null,
      city: parsed.city || null,
      birth_date: parsed.birth_date || null,
      membership_choice: parsed.role === 'member' ? 'annual' : parsed.role,
      transponder_number: parsed.transponder_number || null,
      roi_accepted: isPilot ? Boolean(parsed.roi_accepted) : false,
      roi_accepted_at: isPilot && parsed.roi_accepted ? (parsed.roi_accepted_at || nowIso) : null,
      insurance_ack: isPilot ? Boolean(parsed.insurance_ack) : false,
      insurance_ack_at: isPilot && parsed.insurance_ack ? (parsed.insurance_ack_at || nowIso) : null,
      guardian_name: parsed.guardian_name || null,
      guardian_email: parsed.guardian_email || null,
      guardian_consent_at: parsed.guardian_consent_at || null,
      consent_email_club_news: Boolean(parsed.consent_email_club_news),
      consent_email_events: Boolean(parsed.consent_email_events),
      consent_image_rights: Boolean(parsed.consent_image_rights),
      consent_whatsapp_group: false,
      consent_updated_at: nowIso,
      payment_status: 'pending',
      buvette_status: parsed.role === 'visitor' || parsed.role === 'daily_member' ? 'active' : 'pending',
      updated_at: nowIso,
    })
    .select()
    .single();

  if (error) {
    return { data: null, error: error.message };
  }

  // Journalisation des consentements explicites dans gdpr_consent_logs
  const consentEntries: Array<{ member_id: string; consent_type: string; granted: boolean; source: string }> = [
    { member_id: parsed.id, consent_type: 'consent_email_club_news', granted: Boolean(parsed.consent_email_club_news), source: 'signup' },
    { member_id: parsed.id, consent_type: 'consent_email_events', granted: Boolean(parsed.consent_email_events), source: 'signup' },
    { member_id: parsed.id, consent_type: 'consent_image_rights', granted: Boolean(parsed.consent_image_rights), source: 'signup' },
  ];
  if (isPilot) {
    consentEntries.push(
      { member_id: parsed.id, consent_type: 'roi_accepted', granted: Boolean(parsed.roi_accepted), source: 'signup' },
      { member_id: parsed.id, consent_type: 'insurance_ack', granted: Boolean(parsed.insurance_ack), source: 'signup' }
    );
  }
  if (parsed.guardian_consent_at) {
    consentEntries.push({
      member_id: parsed.id,
      consent_type: 'guardian_consent',
      granted: true,
      source: 'signup',
    });
  }
  await supabase.from('gdpr_consent_logs').insert(consentEntries);

  revalidatePath('/dashboard');
  return { data: (data as MemberProfile) || null, error: null };
}

export async function submitUpgradeToAnnual(input: UpgradeToAnnualInput): Promise<{ success: boolean; error: string | null }> {
  const parsedResult = upgradeToAnnualSchema.safeParse(input);
  if (!parsedResult.success) {
    return { success: false, error: parsedResult.error.issues[0]?.message || 'Données invalides.' };
  }
  const parsed = parsedResult.data;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user || user.id !== parsed.id) {
    return { success: false, error: 'Action non autorisée.' };
  }

  const nowIso = new Date().toISOString();
  const { error } = await supabase
    .from('sbc_members')
    .update({
      phone: parsed.phone,
      street_number: parsed.street_number,
      zip_code: parsed.zip_code,
      city: parsed.city,
      birth_date: parsed.birth_date,
      transponder_number: parsed.transponder_number || null,
      roi_accepted: true,
      roi_accepted_at: nowIso,
      insurance_ack: true,
      insurance_ack_at: nowIso,
      guardian_name: parsed.guardian_name || null,
      guardian_email: parsed.guardian_email || null,
      guardian_consent_at: parsed.guardian_consent ? nowIso : null,
      updated_at: nowIso,
    })
    .eq('id', parsed.id);

  if (error) {
    return { success: false, error: error.message };
  }

  await supabase.from('gdpr_consent_logs').insert([
    { member_id: parsed.id, consent_type: 'roi_accepted', granted: true, source: 'upgrade_annual' },
    { member_id: parsed.id, consent_type: 'insurance_ack', granted: true, source: 'upgrade_annual' },
  ]);

  revalidatePath('/dashboard');
  return { success: true, error: null };
}

export async function updateMemberProfile(profile: MemberProfileUpdateInput): Promise<{ data: MemberProfile | null; error: string | null }> {
  const supabase = await createClient();
  const nowIso = new Date().toISOString();
  const updateData: MemberUpdate = {
    first_name: profile.first_name,
    last_name: profile.last_name,
    phone: profile.phone || null,
    license_number: profile.license_number || null,
    street_number: profile.street_number || null,
    zip_code: profile.zip_code || null,
    city: profile.city || null,
    birth_date: profile.birth_date || null,
    membership_choice: profile.membership_choice || null,
    transponder_number: profile.transponder_number || null,
    roi_accepted: profile.roi_accepted || false,
    updated_at: nowIso,
  };

  if (profile.roi_accepted) {
    updateData.roi_accepted_at = profile.roi_accepted_at || nowIso;
  }
  if (profile.insurance_ack !== undefined) {
    updateData.insurance_ack = profile.insurance_ack;
    if (profile.insurance_ack) {
      updateData.insurance_ack_at = profile.insurance_ack_at || nowIso;
    }
  }
  if (profile.guardian_name !== undefined) {
    updateData.guardian_name = profile.guardian_name;
  }
  if (profile.guardian_email !== undefined) {
    updateData.guardian_email = profile.guardian_email;
  }
  if (profile.guardian_consent_at !== undefined) {
    updateData.guardian_consent_at = profile.guardian_consent_at;
  }
  if (profile.fba_license_number !== undefined) {
    updateData.fba_license_number = profile.fba_license_number;
  }
  if (profile.fba_synced_at !== undefined) {
    updateData.fba_synced_at = profile.fba_synced_at;
  }

  const { data, error } = await supabase
    .from('sbc_members')
    .update(updateData)
    .eq('id', profile.id)
    .select()
    .single();

  if (error) {
    // Si la colonne insurance_ack n'a pas encore été ajoutée dans Supabase, repli gracieux
    if (error.message.includes('insurance_ack') && updateData.insurance_ack !== undefined) {
      delete updateData.insurance_ack;
      const { data: retryData, error: retryError } = await supabase
        .from('sbc_members')
        .update(updateData)
        .eq('id', profile.id)
        .select()
        .single();

      if (retryError) {
        return { data: null, error: retryError.message };
      }
      revalidatePath('/dashboard');
      return { data: (retryData as MemberProfile) || null, error: null };
    }
    return { data: null, error: error.message };
  }

  revalidatePath('/dashboard');
  return { data: (data as MemberProfile) || null, error: null };
}
