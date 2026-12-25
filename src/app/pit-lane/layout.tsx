import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Pit-Lane',
  description: 'Annonces officielles, informations piste et vie du club pour les pilotes du Seraing Buggy Club ASBL.',
};

export default function PitLaneLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
