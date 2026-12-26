import { NextResponse, type NextRequest } from 'next/server';
import { type EmailOtpType } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';

const ALLOWED_NEXT_PATHS = new Set(['/reset-password']);

function resolveSafeNextPath(rawNext: string | null): string {
  if (!rawNext || !rawNext.startsWith('/')) return '/reset-password';
  const pathOnly = rawNext.split('?')[0];
  return ALLOWED_NEXT_PATHS.has(pathOnly) ? pathOnly : '/reset-password';
}

function resolveBaseUrl(request: NextRequest): string {
  const envUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (envUrl) return envUrl.replace(/\/+$/, '');

  const forwardedHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
  const host = forwardedHost || request.headers.get('host')?.split(',')[0]?.trim();
  if (host) {
    const forwardedProto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim();
    const isLocal = host.startsWith('localhost') || host.startsWith('127.0.0.1');
    const proto = forwardedProto || (isLocal ? 'http' : 'https');
    return `${proto}://${host}`.replace(/\/+$/, '');
  }

  return new URL(request.url).origin;
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const baseUrl = resolveBaseUrl(request);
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
