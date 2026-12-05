'use server';

import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { assertReferentOrAdmin } from '@/lib/auth/assert-role';

const MAX_FILE_SIZE_BYTES = 2 * 1024 * 1024; // 2 Mo
const ALLOWED_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/svg+xml',
] as const;

const uploadFileSchema = z.object({
  size: z
    .number()
    .positive('Fichier vide.')
    .max(MAX_FILE_SIZE_BYTES, 'Fichier trop volumineux (max 2 Mo).'),
  type: z.enum(ALLOWED_MIME_TYPES, {
    message: 'Format non supporté (JPG, PNG, WebP ou SVG uniquement).',
  }),
  name: z.string().min(1),
});

function getExtensionFromMime(mime: (typeof ALLOWED_MIME_TYPES)[number]): string {
  switch (mime) {
    case 'image/jpeg':
      return 'jpg';
    case 'image/png':
      return 'png';
    case 'image/webp':
      return 'webp';
    case 'image/svg+xml':
      return 'svg';
  }
}

export async function uploadBarItemImage(formData: FormData): Promise<{
  url: string | null;
  error: string | null;
}> {
  try {
    const supabase = await createClient();
    const { authorized, error: authErr } = await assertReferentOrAdmin(
      supabase,
      null,
      'can_manage_bar'
    );
    if (!authorized) {
      return { url: null, error: authErr || 'Accès refusé.' };
    }

    const file = formData.get('file');
    if (!(file instanceof File)) {
      return { url: null, error: 'Aucun fichier valide reçu.' };
    }

    const parsed = uploadFileSchema.safeParse({
      size: file.size,
      type: file.type,
      name: file.name,
    });

    if (!parsed.success) {
      return {
        url: null,
        error: parsed.error.issues[0]?.message || 'Fichier image invalide.',
      };
    }

    const ext = getExtensionFromMime(parsed.data.type);
    const safeBase = parsed.data.name
      .replace(/\.[^/.]+$/, '')
      .toLowerCase()
      .replace(/[^a-z0-9-_]/g, '-')
      .slice(0, 32);
    const objectPath = `items/${Date.now()}-${safeBase || 'visuel'}.${ext}`;

    const arrayBuffer = await file.arrayBuffer();
    const { error: uploadError } = await supabase.storage
      .from('bar-images')
      .upload(objectPath, arrayBuffer, {
        contentType: parsed.data.type,
        upsert: false,
      });

    if (uploadError) {
      return {
        url: null,
        error: `Erreur Storage (${uploadError.message}). Vérifiez que le bucket "bar-images" est créé.`,
      };
    }

    const { data: publicUrlData } = supabase.storage
      .from('bar-images')
      .getPublicUrl(objectPath);

    return { url: publicUrlData.publicUrl, error: null };
  } catch (err) {
    console.error('[uploadBarItemImage] Erreur:', err);
    return { url: null, error: "Erreur inattendue lors de l'envoi de l'image." };
  }
}
