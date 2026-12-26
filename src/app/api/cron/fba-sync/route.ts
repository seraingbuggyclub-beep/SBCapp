import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { runFbaGlobalSync } from '@/modules/members/fba/fba-sync-service';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

function isAuthorizedCronRequest(request: NextRequest): boolean {
  const expected = process.env.CRON_SECRET;
  if (!expected || expected.length < 16) {
    return false;
  }
  const authHeader = request.headers.get('authorization') || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const provided = match?.[1]?.trim() || '';
  if (!provided) return false;

  const expectedBuf = Buffer.from(expected, 'utf8');
  const providedBuf = Buffer.from(provided, 'utf8');
  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

export async function POST(request: NextRequest) {
  if (!isAuthorizedCronRequest(request)) {
    return NextResponse.json({ error: 'Non autorisé' }, { status: 401 });
  }

  try {
    const supabase = createAdminClient();
    const result = await runFbaGlobalSync({
      supabase,
      triggerType: 'cron',
      triggeredBy: null,
    });

    if (!result.success) {
      return NextResponse.json(
        { ok: false, runId: result.runId, error: result.error },
        { status: 502 }
      );
    }

    return NextResponse.json({ ok: true, ...result }, { status: 200 });
  } catch (err: unknown) {
    console.error('Erreur route cron FBA:', err);
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Erreur interne' },
      { status: 500 }
    );
  }
}
