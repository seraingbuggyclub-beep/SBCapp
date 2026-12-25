import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Check-in Piste',
  description: 'Enregistrement de présence obligatoire avant de rouler sur les pistes du Seraing Buggy Club ASBL (couverture FBA).',
};

export default function CheckInLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
