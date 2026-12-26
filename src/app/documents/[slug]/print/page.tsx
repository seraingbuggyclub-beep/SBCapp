import React from 'react';
import { notFound } from 'next/navigation';
import {
  getDraftDocumentForAdminPrint,
  getPublishedDocumentBySlug,
} from '@/modules/documents/actions/document-read-actions';
import DocumentPrintView from '@/modules/documents/components/DocumentPrintView';

export const dynamic = 'force-dynamic';

export default async function OfficialDocumentPrintPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ mode?: string; from?: string }>;
}) {
  const { slug } = await params;
  const { mode, from } = await searchParams;
  const isDraftMode = mode === 'draft';

  const result = isDraftMode
    ? await getDraftDocumentForAdminPrint(slug)
    : await getPublishedDocumentBySlug(slug);

  if (result.error === 'Document inconnu.' || !result.document) {
    notFound();
  }

  return (
    <DocumentPrintView
      slug={result.document.slug}
      title={result.document.title}
      content={result.resolvedContent}
      version={result.document.current_version}
      paperFormat={result.document.paper_format}
      orientation={result.document.orientation}
      publishedAt={result.document.published_at}
      fromAdmin={from === 'admin'}
    />
  );
}
