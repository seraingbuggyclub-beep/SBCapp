'use client';

import React from 'react';
import { FileText, PlusCircle, Wallet } from 'lucide-react';
import { MemberBalanceItem } from '@/types/models';
import { formatNetBarBalance } from '../utils/balance';

export interface MemberNetBalanceEntry {
  member: MemberBalanceItem;
  netBalance: number;
}

interface BarAccountsSplitListsProps {
  debts: MemberNetBalanceEntry[];
  credits: MemberNetBalanceEntry[];
  totalDebts: number;
  totalCredits: number;
  loading: boolean;
  onSelectMember: (member: MemberBalanceItem, netBalance: number) => void;
}

export default function BarAccountsSplitLists({
  debts,
  credits,
  totalDebts,
  totalCredits,
  loading,
  onSelectMember,
}: BarAccountsSplitListsProps) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* 1. Ardoises en cours (solde < 0) */}
      <section className="bg-surface rounded-2xl border border-amber-500/30 overflow-hidden flex flex-col">
        <div className="p-4 border-b border-[#353535] bg-surface-dim flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-300">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-anybody font-black text-sm uppercase text-white sport-skew">
                Ardoises en cours
              </h3>
              <span className="text-[10px] font-mono text-foreground/50">
                {debts.length} compte{debts.length > 1 ? 's' : ''} débiteur{debts.length > 1 ? 's' : ''} (tri décroissant)
              </span>
            </div>
          </div>

          <div className="text-right">
            <span className="text-[10px] font-mono text-amber-300/80 uppercase block">Total ardoises</span>
            <span className="font-anybody font-black text-lg text-amber-300">
              {totalDebts > 0 ? `-${totalDebts.toFixed(2)} €` : '0.00 €'}
            </span>
          </div>
        </div>

        <div className="divide-y divide-[#353535]/50 font-mono text-xs flex-1">
          {loading ? (
            <p className="p-6 text-center text-foreground/40">Chargement des ardoises...</p>
          ) : debts.length === 0 ? (
            <p className="p-6 text-center text-foreground/40">Aucune ardoise en cours.</p>
          ) : (
            debts.map(({ member, netBalance }) => (
              <div
                key={member.id}
                className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-surface-high/30 transition-colors"
              >
                <div className="min-w-0">
                  <strong className="text-white font-sans text-sm block truncate">
                    {member.first_name} {member.last_name}
                  </strong>
                  <span className="text-[10px] text-foreground/45 block truncate">{member.email}</span>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-bold text-amber-300 text-sm">
                    {formatNetBarBalance(netBalance)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onSelectMember(member, netBalance)}
                    className="px-2.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-200 text-[10px] font-bold uppercase inline-flex items-center gap-1 cursor-pointer"
                  >
                    <PlusCircle className="w-3.5 h-3.5" />
                    <span>Régler</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {/* 2. Portefeuilles SBC (solde > 0) */}
      <section className="bg-surface rounded-2xl border border-emerald-500/30 overflow-hidden flex flex-col">
        <div className="p-4 border-b border-[#353535] bg-surface-dim flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <Wallet className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-anybody font-black text-sm uppercase text-white sport-skew">
                Portefeuilles SBC
              </h3>
              <span className="text-[10px] font-mono text-foreground/50">
                {credits.length} compte{credits.length > 1 ? 's' : ''} créditeur{credits.length > 1 ? 's' : ''} (tri décroissant)
              </span>
            </div>
          </div>

          <div className="text-right">
            <span className="text-[10px] font-mono text-emerald-400/80 uppercase block">Total portefeuilles</span>
            <span className="font-anybody font-black text-lg text-emerald-400">
              {totalCredits > 0 ? `+${totalCredits.toFixed(2)} €` : '0.00 €'}
            </span>
          </div>
        </div>

        <div className="divide-y divide-[#353535]/50 font-mono text-xs flex-1">
          {loading ? (
            <p className="p-6 text-center text-foreground/40">Chargement des portefeuilles...</p>
          ) : credits.length === 0 ? (
            <p className="p-6 text-center text-foreground/40">Aucun portefeuille créditeur.</p>
          ) : (
            credits.map(({ member, netBalance }) => (
              <div
                key={member.id}
                className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-surface-high/30 transition-colors"
              >
                <div className="min-w-0">
                  <strong className="text-white font-sans text-sm block truncate">
                    {member.first_name} {member.last_name}
                  </strong>
                  <span className="text-[10px] text-foreground/45 block truncate">{member.email}</span>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-bold text-emerald-400 text-sm">
                    {formatNetBarBalance(netBalance)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onSelectMember(member, netBalance)}
                    className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-[10px] font-bold uppercase inline-flex items-center gap-1 cursor-pointer"
                  >
                    <PlusCircle className="w-3.5 h-3.5" />
                    <span>Créditer</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
