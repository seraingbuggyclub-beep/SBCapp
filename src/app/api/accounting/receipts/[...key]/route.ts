import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { isValidReceiptStorageKey, readReceipt } from '@/lib/storage/receipts-storage';

export async function GET(
  _request: Request,
  context: { params: Promise<{ key: string[] }> }
) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });
    }

    const { key: keyParts } = await context.params;
    const key = (keyParts || []).join('/');

    if (!isValidReceiptStorageKey(key)) {
      return NextResponse.json({ error: 'Justificatif invalide.' }, { status: 400 });
    }

    const { data: profile } = await supabase
      .from('sbc_members')
      .select('role')
      .eq('id', user.id)
      .maybeSingle();

    const isAdmin = profile?.role === 'admin';
    if (!isAdmin) {
      const db = supabase as unknown as {
        from: (t: string) => {
          select: (cols: string) => {
            eq: (c: string, v: string) => {
              eq: (c2: string, v2: string) => {
                maybeSingle: () => Promise<{ data: { id: string } | null }>;
              };
            };
          };
        };
      };
      const { data: owned } = await db
        .from('accounting_purchases')
        .select('id')
        .eq('receipt_storage_key', key)
        .eq('submitted_by', user.id)
        .maybeSingle();

      if (!owned) {
        return NextResponse.json({ error: 'Accès refusé à ce justificatif.' }, { status: 403 });
      }
    }

    const receipt = await readReceipt(key);
    if (!receipt) {
      return NextResponse.json({ error: 'Justificatif introuvable.' }, { status: 404 });
    }

    return new NextResponse(new Uint8Array(receipt.buffer), {
      status: 200,
      headers: {
        'Content-Type': receipt.mimeType,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, max-age=3600',
        'Content-Disposition': 'inline',
      },
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erreur lecture justificatif.' },
      { status: 500 }
    );
  }
}
