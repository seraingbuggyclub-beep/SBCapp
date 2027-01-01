import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { assertReferentOrAdmin } from '@/lib/auth/assert-role';
import {
  ALLOWED_RECEIPT_MIME_TYPES,
  MAX_RECEIPT_BYTES,
  saveReceipt,
} from '@/lib/storage/receipts-storage';

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const auth = await assertReferentOrAdmin(supabase, null);
    if (!auth.authorized || !auth.profile) {
      return NextResponse.json(
        { error: auth.error || 'Accès réservé aux administrateurs et référents.' },
        { status: 403 }
      );
    }

    const formData = await request.formData();
    const file = formData.get('file');
    const yearRaw = formData.get('year');

    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'Aucun fichier fourni.' }, { status: 400 });
    }

    if (!ALLOWED_RECEIPT_MIME_TYPES.has(file.type)) {
      return NextResponse.json(
        { error: 'Format non supporté (JPG, PNG, WebP ou PDF uniquement).' },
        { status: 400 }
      );
    }

    if (file.size === 0 || file.size > MAX_RECEIPT_BYTES) {
      return NextResponse.json(
        { error: 'Le fichier doit faire entre 1 octet et 10 Mo.' },
        { status: 400 }
      );
    }

    const parsedYear = Number(yearRaw);
    const year =
      Number.isInteger(parsedYear) && parsedYear >= 2020 && parsedYear <= 2100
        ? parsedYear
        : new Date().getFullYear();

    const buffer = Buffer.from(await file.arrayBuffer());
    const saved = await saveReceipt({
      buffer,
      mimeType: file.type,
      year,
    });

    const safeFilename = file.name.replace(/[^\w.\- ]+/g, '_').slice(0, 120) || 'justificatif';

    return NextResponse.json({
      storageKey: saved.key,
      filename: safeFilename,
      mimeType: saved.mimeType,
      url: `/api/accounting/receipts/${saved.key}`,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erreur upload justificatif.' },
      { status: 500 }
    );
  }
}
