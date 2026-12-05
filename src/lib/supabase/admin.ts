import { createClient as createSupabaseClient } from '@supabase/supabase-js';

/**
 * Client Supabase Admin (Service Role) réservé exclusivement aux Server Actions / serveur.
 * Ne JAMAIS importer dans un composant client ('use client').
 */
export function createAdminClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('Configuration serveur manquante : SUPABASE_SERVICE_ROLE_KEY requis.');
  }

  return createSupabaseClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
