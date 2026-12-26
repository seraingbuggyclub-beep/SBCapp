import React from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, Printer } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { getPublishedDocumentBySlug } from '@/modules/documents/actions/document-read-actions';
import DocumentContentRenderer from '@/modules/documents/utils/render-content';
import DocumentValidationButton from '@/modules/documents/components/DocumentValidationButton';

export const dynamic = 'force-dynamic';

export default async function OfficialDocumentPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ from?: string }>;
}) {
  const { slug } = await params;
  const { from } = await searchParams;
  const isFromAdmin = from === 'admin';
  const backHref = isFromAdmin ? '/admin' : '/dashboard';
  const backLabel = isFromAdmin ? "Retour à l'administration" : 'Retour au tableau de bord';
  const printHref = isFromAdmin
    ? `/documents/${slug}/print?from=admin`
    : `/documents/${slug}/print`;
  const { document, resolvedContent, error } = await getPublishedDocumentBySlug(slug);

  if (error === 'Document inconnu.') {
    notFound();
  }

  if (!document) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-4">
        <Link
          href={backHref}
          className="min-h-[44px] inline-flex items-center gap-2 text-xs font-bold uppercase text-slate-300 hover:text-white transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{backLabel}</span>
        </Link>
        <div className="p-6 rounded-xl border border-slate-200 bg-white text-slate-800 space-y-2">
          <h1 className="text-lg font-bold">Document non encore publié</h1>
          <p className="text-sm text-slate-600">
            Ce document est en cours de relecture par le comité et sera bientôt disponible ici.
          </p>
        </div>
      </div>
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let alreadyAccepted = false;
  if (user) {
    const { data: acc } = await supabase
      .from('official_document_acceptances')
      .select('id')
      .eq('user_id', user.id)
      .eq('document_id', document.id)
      .eq('version', document.current_version)
      .maybeSingle();
    alreadyAccepted = Boolean(acc);
  }

  const publishedDate = document.published_at
    ? new Date(document.published_at).toLocaleDateString('fr-BE', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      })
    : null;

  return (
    <div className="max-w-4xl mx-auto px-4 py-6 sm:py-10 space-y-5 text-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={backHref}
          className="min-h-[44px] px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 text-slate-900"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{backLabel}</span>
        </Link>

        <Link
          href={printHref}
          className="min-h-[44px] px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 text-slate-900"
        >
          <Printer className="w-4 h-4" />
          <span>Imprimer / Exporter PDF ({document.paper_format})</span>
        </Link>
      </div>

      {document.change_summary && (
        <div className="p-4 rounded-xl border border-primary/40 bg-primary/10 text-sm text-slate-900 space-y-1">
          <div className="font-bold text-xs uppercase tracking-wider">
            Résumé des changements (version {document.current_version})
          </div>
          <p className="text-xs leading-relaxed text-slate-700 break-words">
            {document.change_summary}
          </p>
        </div>
      )}

      <article className="rounded-xl border border-slate-200 bg-white p-5 sm:p-8 shadow-sm space-y-5">
        <header className="border-b border-slate-200 pb-4">
          <h1 className="text-xl sm:text-2xl font-black uppercase tracking-tight text-slate-900">
            {document.title}
          </h1>
          <p className="text-xs text-slate-600 mt-1">
            Version {document.current_version}
            {publishedDate ? ` · Publié le ${publishedDate}` : ''}
            {` · Format ${document.paper_format} ${document.orientation === 'portrait' ? 'portrait' : 'paysage'}`}
          </p>
        </header>

        <DocumentContentRenderer content={resolvedContent} className="text-slate-800" />

        {user && (
          <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <DocumentValidationButton
              documentId={document.id}
              version={document.current_version}
              requiresRevalidation={document.requires_revalidation}
              alreadyAccepted={alreadyAccepted}
            />
          </div>
        )}
      </article>
    </div>
  );
}
