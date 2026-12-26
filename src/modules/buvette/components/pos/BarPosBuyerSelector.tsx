'use client';

import React, { useMemo, useState } from 'react';
import { QrCode, Search, User, X } from 'lucide-react';
import { MemberBalanceItem } from '@/types/models';
import { computeNetBarBalance, formatNetBarBalance } from '../../utils/balance';

interface BarPosBuyerSelectorProps {
  membersList: MemberBalanceItem[];
  selectedBuyer: MemberBalanceItem | null;
  onSelectBuyer: (member: MemberBalanceItem | null, notify?: boolean) => void;
  onOpenScanner: () => void;
  onOpenQuickTopUp: () => void;
}

export default function BarPosBuyerSelector({
  membersList,
  selectedBuyer,
  onSelectBuyer,
  onOpenScanner,
  onOpenQuickTopUp,
}: BarPosBuyerSelectorProps) {
  const [memberSearchQuery, setMemberSearchQuery] = useState('');
  const [isMemberDropdownOpen, setIsMemberDropdownOpen] = useState(false);

  const filteredMembers = useMemo(() => {
    if (!memberSearchQuery.trim()) return membersList.slice(0, 10);
    const q = memberSearchQuery.toLowerCase().trim();
    return membersList
      .filter(
        (m) =>
          m.first_name.toLowerCase().includes(q) ||
          m.last_name.toLowerCase().includes(q) ||
          m.email.toLowerCase().includes(q) ||
          (m.phone && m.phone.includes(q))
      )
      .slice(0, 12);
  }, [membersList, memberSearchQuery]);

  if (selectedBuyer) {
    const net = computeNetBarBalance(selectedBuyer.wallet_balance, selectedBuyer.tab_balance);
    return (
      <div className="p-2.5 rounded-xl bg-background border border-primary/40 shadow-[0_0_15px_rgba(255,110,0,0.1)] flex items-center justify-between gap-2 font-mono text-xs animate-fade-in">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <div className="w-8 h-8 rounded-lg bg-primary/10 border border-primary/30 flex items-center justify-center text-primary shrink-0">
            <User className="w-4 h-4" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <strong className="text-white text-xs truncate">
                {selectedBuyer.first_name} {selectedBuyer.last_name}
              </strong>
              <span
                className={`text-[10px] px-1.5 py-0.5 rounded font-bold border ${
                  net > 0
                    ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                    : net < 0
                    ? 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                    : 'bg-surface border-[#353535] text-foreground/60'
                }`}
              >
                {net > 0
                  ? `Portefeuille : ${formatNetBarBalance(net)}`
                  : net < 0
                  ? `Ardoise : ${formatNetBarBalance(net)}`
                  : 'Solde : 0.00 €'}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onOpenQuickTopUp}
            className="px-2 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-[10px] font-bold uppercase transition-colors cursor-pointer"
            title="Recharger le portefeuille ou régler l'ardoise"
          >
            Recharger / Régler
          </button>
          <button
            type="button"
            onClick={onOpenScanner}
            className="p-1.5 rounded-lg bg-surface hover:bg-surface-high border border-[#353535] text-primary hover:text-white transition-colors cursor-pointer"
            title="Changer par scan QR Code"
          >
            <QrCode className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              onSelectBuyer(null);
              setMemberSearchQuery('');
            }}
            className="p-1.5 rounded-lg bg-secondary/15 hover:bg-secondary/30 border border-secondary/30 text-secondary hover:text-white transition-colors cursor-pointer"
            title="Désélectionner (Revenir en Anonyme)"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="relative font-mono text-xs">
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-foreground/40 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input spellCheck={false}
            type="text"
            value={memberSearchQuery}
            onChange={(e) => {
              setMemberSearchQuery(e.target.value);
              setIsMemberDropdownOpen(true);
            }}
            onFocus={() => setIsMemberDropdownOpen(true)}
            placeholder="Rechercher pilote (nom, prénom...)"
            className="w-full bg-background border border-[#353535] focus:border-primary rounded-xl pl-8.5 pr-8 py-2 text-xs text-white placeholder-foreground/40 focus:outline-none transition-colors"
          />
          {memberSearchQuery && (
            <button
              type="button"
              onClick={() => {
                setMemberSearchQuery('');
                setIsMemberDropdownOpen(false);
              }}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-foreground/40 hover:text-white p-0.5"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={onOpenScanner}
          className="px-3 py-2 rounded-xl bg-primary/10 hover:bg-primary/20 border border-primary/30 text-primary text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
          title="Scanner le QR Code membre"
        >
          <QrCode className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Scanner</span>
        </button>
      </div>

      {isMemberDropdownOpen && (
        <>
          <div className="fixed inset-0 z-20" onClick={() => setIsMemberDropdownOpen(false)} />
          <div className="absolute left-0 right-0 top-full mt-1 z-30 bg-[#161616] border border-[#353535] rounded-xl shadow-[0_10px_40px_rgba(0,0,0,0.8)] overflow-hidden max-h-56 overflow-y-auto animate-fade-in divide-y divide-[#252525]">
            {filteredMembers.length === 0 ? (
              <div className="p-3 text-center text-foreground/40 text-[11px]">
                Aucun pilote trouvé
              </div>
            ) : (
              filteredMembers.map((m) => {
                const net = computeNetBarBalance(m.wallet_balance, m.tab_balance);
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      onSelectBuyer(m, true);
                      setIsMemberDropdownOpen(false);
                      setMemberSearchQuery('');
                    }}
                    className="w-full p-2.5 text-left hover:bg-surface flex items-center justify-between gap-2 transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <strong className="text-white block text-xs truncate">
                        {m.first_name} {m.last_name}
                      </strong>
                      <span className="text-[10px] text-foreground/45 block truncate">
                        {m.email}
                      </span>
                    </div>
                    <div className="text-right shrink-0">
                      <span
                        className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                          net < 0
                            ? 'bg-amber-500/15 text-amber-300'
                            : net > 0
                            ? 'bg-emerald-500/15 text-emerald-400'
                            : 'bg-surface text-foreground/50'
                        }`}
                      >
                        {formatNetBarBalance(net)}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </>
      )}
    </div>
  );
}
