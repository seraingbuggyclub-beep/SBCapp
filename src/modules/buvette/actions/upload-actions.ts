'use server';

import { createClient } from '@/lib/supabase/server';
import { assertReferentOrAdmin } from '@/lib/auth/assert-role';
import {
  ALLOWED_BAR_IMAGE_MIME_TYPES,
  barImageFileSchema,
  hasValidImageMagicBytes,
} from '../schemas/buvette.schema';

function getExtensionFromMime(mime: (typeof ALLOWED_BAR_IMAGE_MIME_TYPES)[number]): string {
  switch (mime) {
    case 'image/jpeg':
      return 'jpg';
    case 'image/png':
      return 'png';
    case 'image/webp':
      return 'webp';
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

    const parsed = barImageFileSchema.safeParse({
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

    const arrayBuffer = await file.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);
    if (!hasValidImageMagicBytes(bytes, parsed.data.type)) {
      return {
        url: null,
        error: 'Contenu de fichier non conforme au format déclaré (JPG, PNG ou WebP requis).',
      };
    }

    const ext = getExtensionFromMime(parsed.data.type);
    const safeBase = (parsed.data.name || 'visuel')
      .replace(/\.[^/.]+$/, '')
      .toLowerCase()
      .replace(/[^a-z0-9-_]/g, '-')
      .slice(0, 32);
    const objectPath = `items/${Date.now()}-${safeBase || 'visuel'}.${ext}`;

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
