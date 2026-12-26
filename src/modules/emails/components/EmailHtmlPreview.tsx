'use client';

import React, { useMemo } from 'react';
import { EmailCategory } from '@/types/models';
import { buildClubEmailHtml, DEFAULT_CLUB_SITE_URL } from '@/lib/email/html-template';

interface EmailHtmlPreviewProps {
  subject: string;
  body: string;
  category?: EmailCategory;
  heightClassName?: string;
}

export default function EmailHtmlPreview({
  subject,
  body,
  category = 'CLUB_NEWS',
  heightClassName = 'h-[480px]',
}: EmailHtmlPreviewProps) {
  const html = useMemo(
    () =>
      buildClubEmailHtml({
        subject,
        body,
        category,
        logoUrl: '/logo-sbc.png',
        baseUrl: DEFAULT_CLUB_SITE_URL,
      }),
    [subject, body, category]
  );

  return (
    <iframe
      title="Apercu HTML email SBC"
      sandbox=""
      srcDoc={html}
      className={`w-full ${heightClassName} rounded-xl border border-[#353535] bg-[#f2f2ef]`}
    />
  );
}
