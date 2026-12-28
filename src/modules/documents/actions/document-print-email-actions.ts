'use server';

import { createClient } from '@/lib/supabase/server';
import { assertAdmin } from '@/lib/auth/assert-role';
import { sendClubEmail } from '@/lib/email/resend';
import { buildClubEmailHtml, buildClubEmailText } from '@/lib/email/html-template';
import {
  DocumentSlug,
  SavePrintShopEmailInput,
  SendDocumentsForPrintInput,
  savePrintShopEmailSchema,
  sendDocumentsForPrintSchema,
} from '../schemas/document.schema';
import { getPublishedDocumentBySlug } from './document-read-actions';
import { generateOfficialDocumentPdf } from '../utils/generate-document-pdf';

const PDF_FILENAMES: Record<DocumentSlug, (version: number) => string> = {
  roi: (v) => `ROI-SBC-v${v}.pdf`,
  charte_bienveillance: (v) => `Charte-Bienveillance-SBC-v${v}.pdf`,
};

export async function getPrintShopEmail(): Promise<{
  email: string;
  error: string | null;
}> {
  try {
    const supabase = await createClient();
    const auth = await assertAdmin(supabase);
    if (!auth.authorized) return { email: '', error: auth.error || 'Accès refusé.' };

    const { data, error } = await supabase
      .from('sbc_club_config')
      .select('print_shop_email')
      .order('id', { ascending: true })
      .limit(1)
      .maybeSingle();

    if (error) return { email: '', error: error.message };
    return { email: (data?.print_shop_email as string | null) || '', error: null };
  } catch (err: unknown) {
    return { email: '', error: err instanceof Error ? err.message : 'Erreur chargement email.' };
  }
}

export async function savePrintShopEmail(
  input: SavePrintShopEmailInput
): Promise<{ success: boolean; error: string | null }> {
  const parsed = savePrintShopEmailSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || 'Email invalide.' };
  }

  try {
    const supabase = await createClient();
    const auth = await assertAdmin(supabase);
    if (!auth.authorized) return { success: false, error: auth.error || 'Accès refusé.' };

    const { data: row } = await supabase
      .from('sbc_club_config')
      .select('id')
      .order('id', { ascending: true })
      .limit(1)
      .maybeSingle();

    if (!row) {
      return { success: false, error: 'Configuration club introuvable.' };
    }

    const { error } = await supabase
      .from('sbc_club_config')
      .update({ print_shop_email: parsed.data.email || null })
      .eq('id', row.id);

    if (error) return { success: false, error: error.message };
    return { success: true, error: null };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'Erreur sauvegarde.' };
  }
}

export async function sendPublishedDocumentsForPrint(
  input: SendDocumentsForPrintInput
): Promise<{
  success: boolean;
  dryRun?: boolean;
  sentFiles?: string[];
  error: string | null;
}> {
  const parsed = sendDocumentsForPrintSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || 'Données invalides.' };
  }

  try {
    const supabase = await createClient();
    const auth = await assertAdmin(supabase);
    if (!auth.authorized || !auth.user) {
      return { success: false, error: auth.error || 'Accès refusé.' };
    }

    const uniqueSlugs = Array.from(new Set(parsed.data.slugs));
    const attachments: Array<{ filename: string; content: Buffer; contentType: string }> = [];
    const docLines: string[] = [];

    for (const slug of uniqueSlugs) {
      const { document, resolvedContent } = await getPublishedDocumentBySlug(slug);
      if (!document) {
        return {
          success: false,
          error: `Le document "${slug === 'roi' ? 'ROI' : 'Charte de Bienveillance'}" n'est pas encore publié.`,
        };
      }

      const pdfBuffer = await generateOfficialDocumentPdf({
        slug: document.slug,
        title: document.title,
        content: resolvedContent,
        version: document.current_version,
        paperFormat: document.paper_format,
        orientation: document.orientation,
        publishedAt: document.published_at,
      });

      const filename = PDF_FILENAMES[document.slug](document.current_version);
      const orientLabel = document.orientation === 'portrait' ? 'Portrait' : 'Paysage';
      attachments.push({ filename, content: pdfBuffer, contentType: 'application/pdf' });
      docLines.push(`- ${document.title} (v${document.current_version}) — ${document.paper_format} ${orientLabel} — ${filename}`);
    }

    const subject = `Impression documents officiels SBC ASBL (${attachments.length} PDF)`;
    const rawBody = [
      `Bonjour,`,
      ``,
      `Veuillez trouver en pièce(s) jointe(s) la/les dernière(s) version(s) publiée(s) des documents officiels du Seraing Buggy Club ASBL pour impression :`,
      ``,
      ...docLines,
      ``,
      `Merci d'avance.`,
    ].join('\n');

    const res = await sendClubEmail({
      recipients: [parsed.data.email],
      subject,
      body: buildClubEmailText({ subject, body: rawBody, category: 'CLUB_NEWS' }),
      html: buildClubEmailHtml({ subject, body: rawBody, category: 'CLUB_NEWS' }),
      attachments,
    });

    if (!res.success) {
      return { success: false, error: res.error || 'Échec de l’envoi email.' };
    }

    await supabase.from('email_logs').insert({
      subject,
      body: rawBody,
      category: 'CLUB_NEWS',
      recipient_count: 1,
      sent_by: auth.user.id,
    });

    return {
      success: true,
      dryRun: res.dryRun,
      sentFiles: attachments.map((a) => a.filename),
      error: null,
    };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'Erreur envoi impression.' };
  }
}
