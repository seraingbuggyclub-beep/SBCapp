'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { isSuperAdmin, hasPermission } from './permissions';

const lockCodeSchema = z
  .string({ message: 'Code cadenas invalide.' })
  .trim()
  .min(3, 'Le code cadenas doit contenir au moins 3 caractères.')
  .max(20, 'Le code cadenas ne peut pas dépasser 20 caractères.');
import { MemberProfile, ClubConfig, PaymentStatus, ModulePermissionsMap } from '@/types/models';

// Récupérer la liste des membres (sécurisée)
export async function getMembersList(): Promise<{ data: MemberProfile[]; error: string | null }> {
  const supabase = await createClient();
  
  // Vérification de la session utilisateur
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return { data: [], error: 'Non authentifié.' };
  }

  // Récupération du profil de l'appelant pour valider ses droits
  const { data: callerProfile, error: callerError } = await supabase
    .from('sbc_members')
    .select('role, permissions, email')
    .eq('id', user.id)
    .single();

  if (callerError || !callerProfile) {
    return { data: [], error: 'Impossible de charger vos droits d\'accès.' };
  }

  const isSuper = isSuperAdmin(callerProfile.email);
  const isAdmin = callerProfile.role === 'admin';
  const hasViewAccess = hasPermission(
    callerProfile.role,
    callerProfile.permissions as ModulePermissionsMap,
    'members',
    'view',
    callerProfile.email
  );

  if (!isSuper && !isAdmin && !hasViewAccess) {
    return { data: [], error: 'Accès refusé. Droits insuffisants.' };
  }

  // Récupération de tous les membres (y compris rôle et permissions)
  const { data, error } = await supabase
    .from('sbc_members')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    return { data: [], error: error.message };
  }
  return { data: (data as MemberProfile[]) || [], error: null };
}

// Mettre à jour le statut de paiement d'un membre (sécurisée)
export async function updatePaymentStatus(
  memberId: string,
  status: PaymentStatus
): Promise<{ data: MemberProfile | null; error: string | null }> {
  const supabase = await createClient();
  
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return { data: null, error: 'Non authentifié.' };
  }

  // Vérification des privilèges
  const { data: callerProfile } = await supabase
    .from('sbc_members')
    .select('role, permissions, email')
    .eq('id', user.id)
    .single();

  const isAuthorized = hasPermission(
    callerProfile?.role,
    callerProfile?.permissions as ModulePermissionsMap,
    'members',
    'edit',
    callerProfile?.email
  );

  if (!isAuthorized) {
    return { data: null, error: 'Accès refusé. Vous n\'avez pas la permission de modifier les membres.' };
  }

  const { data, error } = await supabase
    .from('sbc_members')
    .update({ payment_status: status, updated_at: new Date().toISOString() })
    .eq('id', memberId)
    .select()
    .single();

  if (error) {
    return { data: null, error: error.message };
  }

  revalidatePath('/');
  revalidatePath('/admin');
  revalidatePath('/dashboard');
  revalidatePath('/check-in');
  return { data: (data as MemberProfile) || null, error: null };
}

// Récupérer la configuration du club (notamment le code cadenas) (sécurisée)
export async function getClubConfig(): Promise<{ data: ClubConfig | null; error: string | null }> {
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return { data: null, error: 'Non authentifié.' };
  }

  // Vérification des droits de lecture de config
  const { data: callerProfile } = await supabase
    .from('sbc_members')
    .select('role, permissions, email')
    .eq('id', user.id)
    .single();

  const isAuthorized = hasPermission(
    callerProfile?.role,
    callerProfile?.permissions as ModulePermissionsMap,
    'config',
    'view',
    callerProfile?.email
  );

  if (!isAuthorized) {
    return { data: null, error: 'Accès refusé. Droits insuffisants pour voir la configuration.' };
  }

  const { data, error } = await supabase
    .from('sbc_club_config')
    .select('*')
    .limit(1)
    .maybeSingle();

  if (error) {
    return { data: null, error: error.message };
  }
  return { data: (data as ClubConfig) || null, error: null };
}

// Mettre à jour le code cadenas du club (sécurisée)
export async function updateLockCode(newCode: string): Promise<{ success: boolean; error: string | null }> {
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return { success: false, error: 'Non authentifié.' };
  }

  // Vérification des droits d'édition de config
  const { data: callerProfile } = await supabase
    .from('sbc_members')
    .select('role, permissions, email')
    .eq('id', user.id)
    .single();

  const isAuthorized = hasPermission(
    callerProfile?.role,
    callerProfile?.permissions as ModulePermissionsMap,
    'config',
    'edit',
    callerProfile?.email
  );

  if (!isAuthorized) {
    return { success: false, error: 'Accès refusé. Vous n\'avez pas la permission de modifier la configuration.' };
  }

  const parsedCode = lockCodeSchema.safeParse(newCode);
  if (!parsedCode.success) {
    return {
      success: false,
      error: parsedCode.error.issues[0]?.message || 'Code cadenas invalide.',
    };
  }

  const { data: config } = await supabase
    .from('sbc_club_config')
    .select('id')
    .limit(1)
    .maybeSingle();

  let error;
  if (config) {
    const { error: updateError } = await supabase
      .from('sbc_club_config')
      .update({ lock_code: parsedCode.data, updated_at: new Date().toISOString() })
      .eq('id', config.id);
    error = updateError;
  } else {
    const { error: insertError } = await supabase
      .from('sbc_club_config')
      .insert({ lock_code: parsedCode.data });
    error = insertError;
  }

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath('/');
  revalidatePath('/admin');
  revalidatePath('/dashboard');
  revalidatePath('/check-in');
  return { success: true, error: null };
}
