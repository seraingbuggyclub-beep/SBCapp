'use server';

import { headers } from 'next/headers';
import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/admin';
import { renderEmailTemplate, sendClubEmail } from '@/lib/email/resend';

const requestResetSchema = z.object({
  email: z.string().trim().email('Veuillez saisir une adresse email valide.'),
});

const NEUTRAL_MESSAGE =
  'Si un compte existe pour cet email, un lien de réinitialisation a été envoyé.';

const FALLBACK_SUBJECT = 'SBC ASBL — Réinitialisation de votre mot de passe';
const FALLBACK_BODY =
  'Bonjour {prenom},\n\nVous avez demandé la réinitialisation de votre mot de passe sur la plateforme Seraing Buggy Club ASBL.\n\nCliquez sur le lien ci-dessous pour choisir un nouveau mot de passe :\n{lien_reset}\n\nSi vous n\'êtes pas à l\'origine de cette demande, vous pouvez ignorer cet email en toute sécurité.\n\nLe Comité — Seraing Buggy Club ASBL';

async function resolveBaseUrl(): Promise<string | null> {
  const envUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (envUrl) return envUrl.replace(/\/+$/, '');

  const h = await headers();
  const forwardedHost = h.get('x-forwarded-host')?.split(',')[0]?.trim();
  const forwardedProto = h.get('x-forwarded-proto')?.split(',')[0]?.trim();
  if (forwardedHost) {
    const proto = forwardedProto || (forwardedHost.startsWith('localhost') ? 'http' : 'https');
    return `${proto}://${forwardedHost}`.replace(/\/+$/, '');
  }

  const origin = h.get('origin')?.trim();
  if (origin) return origin.replace(/\/+$/, '');

  return null;
}

export async function requestPasswordReset(
  rawEmail: string
): Promise<{ success: boolean; message: string; error: string | null }> {
  const parsed = requestResetSchema.safeParse({ email: rawEmail });
  if (!parsed.success) {
    return {
      success: false,
      message: '',
      error: parsed.error.issues[0]?.message || 'Adresse email invalide.',
    };
  }

  const email = parsed.data.email.toLowerCase();

  try {
    const baseUrl = await resolveBaseUrl();
    if (!baseUrl) {
      console.error('[password-reset] Impossible de résoudre l’URL de base (NEXT_PUBLIC_SITE_URL / headers absents).');
      return { success: true, message: NEUTRAL_MESSAGE, error: null };
    }

    const supabaseAdmin = createAdminClient();
    const redirectTo = `${baseUrl}/reset-password`;

    const { data: linkData, error: linkError } = await supabaseAdmin.auth.admin.generateLink({
      type: 'recovery',
      email,
      options: { redirectTo },
    });

    if (linkError || !linkData?.properties?.hashed_token) {
      // Anti-énumération : même message neutre si le compte n'existe pas ou erreur interne
      if (linkError) {
        console.warn('[password-reset] generateLink ignoré:', linkError.message);
      }
      return { success: true, message: NEUTRAL_MESSAGE, error: null };
    }

    const hashedToken = linkData.properties.hashed_token;
    const resetLink = `${baseUrl}/auth/confirm?token_hash=${encodeURIComponent(hashedToken)}&type=recovery&next=${encodeURIComponent('/reset-password')}`;

    // Récupérer le prénom (optionnel) et le modèle éditable
    const [{ data: member }, { data: tpl }] = await Promise.all([
      supabaseAdmin
        .from('sbc_members')
        .select('first_name')
        .eq('email', email)
        .maybeSingle(),
      supabaseAdmin
        .from('email_templates')
        .select('subject, body')
        .eq('template_key', 'password_reset')
        .maybeSingle(),
    ]);

    const vars = {
      prenom: member?.first_name?.trim() || 'Pilote',
      lien_reset: resetLink,
    };

    const subject = renderEmailTemplate(tpl?.subject || FALLBACK_SUBJECT, vars);
    const body = renderEmailTemplate(tpl?.body || FALLBACK_BODY, vars);

    const sendRes = await sendClubEmail({
      recipients: [email],
      subject,
      body,
    });

    if (!sendRes.success) {
      console.error('[password-reset] Échec envoi Resend:', sendRes.error);
    }

    return { success: true, message: NEUTRAL_MESSAGE, error: null };
  } catch (err: unknown) {
    console.error('[password-reset] Exception:', err instanceof Error ? err.message : err);
    return { success: true, message: NEUTRAL_MESSAGE, error: null };
  }
}
