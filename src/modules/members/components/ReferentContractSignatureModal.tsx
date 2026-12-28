'use client';

import React, { useState, useEffect } from 'react';
import { FileSignature, ShieldCheck, AlertTriangle } from 'lucide-react';
import { MemberProfile, MemberAssignedKey, getErrorMessage } from '@/types/models';
import { signReferentContract } from '@/modules/admin/contract-actions';
import { getMemberAssignedKeys } from '@/modules/admin/keys-actions';
import ModalPortal from '@/components/ui/ModalPortal';
import { getReferentEngagementConfig } from '../actions/referent-engagement-actions';
import {
  DEFAULT_REFERENT_ENGAGEMENT_CONFIG,
  ReferentEngagementConfig,
} from '../schemas/referent-engagement.schema';
import ReferentEngagementContent, {
  REFERENT_ENGAGEMENT_COPY,
} from './ReferentEngagementContent';

interface ReferentContractSignatureModalProps {
  member: MemberProfile | null;
  isOpen: boolean;
  onSigned: () => void;
}

export default function ReferentContractSignatureModal({
  member,
  isOpen,
  onSigned,
}: ReferentContractSignatureModalProps) {
  const [agreed, setAgreed] = useState(false);
  const [signing, setSigning] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeKeys, setActiveKeys] = useState<MemberAssignedKey[]>([]);
  const [loadingKeys, setLoadingKeys] = useState(false);
  const [keysError, setKeysError] = useState(false);
  const [config, setConfig] = useState<ReferentEngagementConfig>(
    DEFAULT_REFERENT_ENGAGEMENT_CONFIG
  );

  const shouldShow = Boolean(
    isOpen && member && member.role === 'referent' && !member.referent_contract_signed_at
  );

  useEffect(() => {
    if (!shouldShow || !member?.id) return;
    let cancelled = false;

    const loadData = async () => {
      setLoadingKeys(true);
      setKeysError(false);

      const [keysResult, configResult] = await Promise.allSettled([
        getMemberAssignedKeys(member.id),
        getReferentEngagementConfig(),
      ]);

      if (cancelled) return;

      if (keysResult.status === 'fulfilled' && !keysResult.value.error) {
        setActiveKeys((keysResult.value.data || []).filter((k) => !k.returned_at));
      } else {
        setKeysError(true);
        setActiveKeys([]);
      }

      if (configResult.status === 'fulfilled' && configResult.value.data) {
        setConfig(configResult.value.data);
      }

      setLoadingKeys(false);
    };

    loadData();
    return () => {
      cancelled = true;
    };
  }, [shouldShow, member?.id]);

  if (!shouldShow || !member) {
    return null;
  }

  const handleSignContract = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agreed) return;

    setSigning(true);
    setErrorMsg(null);

    try {
      const res = await signReferentContract(member.id, undefined, config.version);
      if (!res.success || res.error) {
        setErrorMsg(res.error || "Erreur lors de la validation de l'engagement.");
      } else {
        onSigned();
      }
    } catch (err: unknown) {
      setErrorMsg(getErrorMessage(err));
    } finally {
      setSigning(false);
    }
  };

  return (
    <ModalPortal isOpen={isOpen} overlayClassName="bg-black/90 backdrop-blur-md">
      <div className="w-full max-w-2xl max-h-[92vh] flex flex-col premium-card p-6 md:p-8 rounded-2xl border-2 border-cyan-500/50 relative shadow-[0_0_60px_rgba(6,182,212,0.25)] space-y-4">
        <div className="border-b border-[#353535] pb-4 shrink-0">
          <div className="flex items-center gap-2.5 text-cyan-400">
            <ShieldCheck className="w-6 h-6 shrink-0" />
            <div>
              <h2 className="font-anybody font-black text-xl uppercase tracking-tight sport-skew text-white">
                {config.title}
              </h2>
              <p className="text-[11px] font-mono text-cyan-400 font-bold uppercase tracking-wider">
                Seraing Buggy Club ASBL • Version {config.version}
              </p>
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto pr-2 border border-[#353535] rounded-lg p-4 bg-black/50 max-h-[48vh]">
          <ReferentEngagementContent
            member={member}
            activeKeys={activeKeys}
            loadingKeys={loadingKeys}
            keysError={keysError}
            config={config}
          />
        </div>

        {errorMsg && (
          <div className="p-3 rounded bg-secondary/15 border border-secondary/30 text-secondary text-xs font-mono flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form
          onSubmit={handleSignContract}
          className="space-y-4 shrink-0 pt-2 border-t border-[#353535]"
        >
          <label className="flex items-start gap-3 p-3 rounded-lg border border-cyan-500/30 bg-cyan-500/5 hover:bg-cyan-500/10 transition-colors cursor-pointer select-none">
            <input
              type="checkbox"
              required
              checked={agreed}
              onChange={(e) => setAgreed(e.target.checked)}
              className="mt-0.5 rounded border-[#353535] text-cyan-500 focus:ring-cyan-500 h-4 w-4 shrink-0"
            />
            <span className="text-xs font-mono text-white leading-relaxed">
              {config.checkbox_label} *
            </span>
          </label>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
            <span className="text-[10px] font-mono text-foreground/45">
              Compte : {member.email}
            </span>

            <button
              type="submit"
              disabled={!agreed || signing}
              className="w-full sm:w-auto px-6 py-3 rounded bg-cyan-500 hover:bg-cyan-400 text-black font-anybody font-black uppercase text-xs tracking-wider transition-all sport-skew shadow-[0_0_20px_rgba(6,182,212,0.4)] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              <FileSignature className="w-4 h-4" />
              <span className="transform skew-x-8">
                {signing ? REFERENT_ENGAGEMENT_COPY.submittingLabel : config.submit_label}
              </span>
            </button>
          </div>
        </form>
      </div>
    </ModalPortal>
  );
}
