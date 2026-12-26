import { NextResponse, type NextRequest } from 'next/server';
import { type EmailOtpType } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';

const ALLOWED_NEXT_PATHS = new Set(['/reset-password']);

function resolveSafeNextPath(rawNext: string | null): string {
  if (!rawNext || !rawNext.startsWith('/')) return '/reset-password';
  const pathOnly = rawNext.split('?')[0];
  return ALLOWED_NEXT_PATHS.has(pathOnly) ? pathOnly : '/reset-password';
}

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const tokenHash = searchParams.get('token_hash');
  const type = searchParams.get('type') as EmailOtpType | null;
  const nextPath = resolveSafeNextPath(searchParams.get('next'));

  const errorUrl = new URL('/reset-password?error=invalid_link', origin);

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

    const successUrl = new URL(nextPath, origin);
    successUrl.searchParams.set('recovery', '1');
    return NextResponse.redirect(successUrl);
  } catch {
    return NextResponse.redirect(errorUrl);
  }
}
