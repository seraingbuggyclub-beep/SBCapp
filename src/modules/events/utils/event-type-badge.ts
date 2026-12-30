import { Flag, Trophy, PartyPopper, Handshake, type LucideIcon } from 'lucide-react';
import type { ClubEvent } from '@/types/models';

export interface EventTypeBadge {
  label: string;
  Icon: LucideIcon;
  className: string;
}

export function getEventTypeBadge(event: ClubEvent): EventTypeBadge {
  const type = event.event_type || 'sbc_race';
  switch (type) {
    case 'sbc_race':
      return {
        label: event.category || 'Course Club SBC',
        Icon: Flag,
        className: 'bg-primary/15 text-primary border-primary/30',
      };
    case 'belgian_championship':
      return {
        label: event.category || 'Champ. de Belgique / Extérieur',
        Icon: Trophy,
        className: 'bg-blue-500/15 text-blue-400 border-blue-500/30',
      };
    case 'holiday':
      return {
        label: event.category || 'Événement Club',
        Icon: PartyPopper,
        className: 'bg-purple-500/15 text-purple-400 border-purple-500/30',
      };
    case 'club_meeting':
      return {
        label: event.category || 'Réunion Club',
        Icon: Handshake,
        className: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
      };
    default:
      return {
        label: event.category || 'Course',
        Icon: Flag,
        className: 'bg-primary/10 text-primary border-primary/20',
      };
  }
}
