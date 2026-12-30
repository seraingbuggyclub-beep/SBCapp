import { NextResponse, type NextRequest } from 'next/server';
import { type EmailOtpType } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';

const ALLOWED_NEXT_PATHS = new Set(['/reset-password']);

function resolveSafeNextPath(rawNext: string | null): string {
  if (!rawNext || !rawNext.startsWith('/')) return '/reset-password';
  const pathOnly = rawNext.split('?')[0];
  return ALLOWED_NEXT_PATHS.has(pathOnly) ? pathOnly : '/reset-password';
}

function parseAllowedOrigin(raw: string | undefined): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    return url.origin;
  } catch {
    return null;
  }
}

function resolveBaseUrl(): string | null {
  const envOrigin = parseAllowedOrigin(process.env.NEXT_PUBLIC_SITE_URL);
  const allowedOrigins = new Set<string>();
  if (envOrigin) allowedOrigins.add(envOrigin);
  if (process.env.NODE_ENV !== 'production') {
    allowedOrigins.add('http://localhost:3000');
  }

  if (envOrigin && allowedOrigins.has(envOrigin)) {
    return envOrigin;
  }
  if (process.env.NODE_ENV !== 'production' && allowedOrigins.has('http://localhost:3000')) {
    return 'http://localhost:3000';
  }
  return null;
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const baseUrl = resolveBaseUrl();
  if (!baseUrl) {
    console.error('[auth/confirm] Configuration serveur invalide : NEXT_PUBLIC_SITE_URL requis.');
    return NextResponse.json(
      { error: 'Configuration serveur indisponible.' },
      { status: 500 }
    );
  }
  const tokenHash = searchParams.get('token_hash');
  const type = searchParams.get('type') as EmailOtpType | null;
  const nextPath = resolveSafeNextPath(searchParams.get('next'));

  const errorUrl = new URL('/reset-password?error=invalid_link', baseUrl);

  if (!tokenHash || type !== 'recovery') {
    return NextResponse.redirect(errorUrl);
  }

  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: 'recovery',
    });

    if (error) {
      return NextResponse.redirect(errorUrl);
    }

    const successUrl = new URL(nextPath, baseUrl);
    successUrl.searchParams.set('recovery', '1');
    return NextResponse.redirect(successUrl);
  } catch {
    return NextResponse.redirect(errorUrl);
  }
}
