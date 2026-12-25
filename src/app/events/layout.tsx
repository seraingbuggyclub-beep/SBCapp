import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Courses et Calendrier',
  description: 'Calendrier des courses, journées de travail et événements officiels du Seraing Buggy Club ASBL.',
};

export default function EventsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
