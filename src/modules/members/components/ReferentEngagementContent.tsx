'use client';

import React from 'react';
import { KeyRound } from 'lucide-react';
import { MemberProfile, MemberAssignedKey } from '@/types/models';
import {
  DEFAULT_REFERENT_ENGAGEMENT_CONFIG,
  ReferentEngagementConfig,
  formatEngagementIntro,
} from '../schemas/referent-engagement.schema';

export const REFERENT_ENGAGEMENT_COPY = {
  title: DEFAULT_REFERENT_ENGAGEMENT_CONFIG.title,
  subtitle: `Seraing Buggy Club ASBL • Version ${DEFAULT_REFERENT_ENGAGEMENT_CONFIG.version}`,
  checkboxLabel: DEFAULT_REFERENT_ENGAGEMENT_CONFIG.checkbox_label,
  submitLabel: DEFAULT_REFERENT_ENGAGEMENT_CONFIG.submit_label,
  submittingLabel: 'Validation en cours...',
  emptyKeysLabel: DEFAULT_REFERENT_ENGAGEMENT_CONFIG.keys_empty_label,
  keysErrorLabel: 'Impossible de charger la liste du matériel pour le moment.',
} as const;

interface ReferentEngagementContentProps {
  member: Pick<MemberProfile, 'first_name' | 'last_name'>;
  activeKeys: MemberAssignedKey[];
  loadingKeys?: boolean;
  keysError?: boolean;
  config?: ReferentEngagementConfig;
}

export default function ReferentEngagementContent({
  member,
  activeKeys,
  loadingKeys = false,
  keysError = false,
  config = DEFAULT_REFERENT_ENGAGEMENT_CONFIG,
}: ReferentEngagementContentProps) {
  const introText = formatEngagementIntro(
    config.intro,
    member.first_name,
    member.last_name
  );

  return (
    <div className="space-y-4 text-xs font-mono text-foreground/85 leading-relaxed">
      <p className="text-foreground/90 whitespace-pre-line">{introText}</p>

      <div className="space-y-1.5">
        <h4 className="font-bold text-primary uppercase text-xs">
          {config.section_1_title}
        </h4>
        <p className="whitespace-pre-line">{config.section_1_body}</p>
      </div>

      <div className="space-y-2">
        <h4 className="font-bold text-primary uppercase text-xs">
          {config.section_2_title}
        </h4>
        <p className="whitespace-pre-line">{config.section_2_body}</p>

        <div className="p-3 rounded-lg border border-primary/25 bg-primary/5 space-y-2">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-white uppercase tracking-wider">
            <KeyRound className="w-3.5 h-3.5 text-primary shrink-0" />
            <span>{config.keys_block_title}</span>
          </div>

          {loadingKeys ? (
            <p className="text-[11px] text-foreground/50">Chargement du matériel...</p>
          ) : keysError ? (
            <p className="text-[11px] text-foreground/55 italic">
              {REFERENT_ENGAGEMENT_COPY.keysErrorLabel}
            </p>
          ) : activeKeys.length === 0 ? (
            <p className="text-[11px] text-foreground/55 italic">
              {config.keys_empty_label}
            </p>
          ) : (
            <ul className="space-y-1.5">
              {activeKeys.map((item) => (
                <li
                  key={item.id}
                  className="p-2 rounded bg-black/40 border border-[#353535]/80 text-[11px]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-white">{item.item_name}</span>
                    <span className="text-[10px] text-foreground/55">
                      Remis le {new Date(item.given_at).toLocaleDateString('fr-BE')}
                    </span>
                  </div>
                  {item.notes && (
                    <p className="text-[10px] text-foreground/60 mt-0.5 italic">
                      {item.notes}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="space-y-1.5">
        <h4 className="font-bold text-primary uppercase text-xs">
          {config.section_3_title}
        </h4>
        <p className="whitespace-pre-line">{config.section_3_body}</p>
      </div>

      <div className="space-y-1.5">
        <h4 className="font-bold text-primary uppercase text-xs">
          {config.section_4_title}
        </h4>
        <p className="whitespace-pre-line">{config.section_4_body}</p>
      </div>

      <div className="space-y-1.5">
        <h4 className="font-bold text-primary uppercase text-xs">
          {config.section_5_title}
        </h4>
        <p className="whitespace-pre-line">{config.section_5_body}</p>
      </div>
    </div>
  );
}
