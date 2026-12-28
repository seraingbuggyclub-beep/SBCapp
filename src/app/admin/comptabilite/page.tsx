'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import { usePermissions } from '@/modules/admin/hooks/usePermissions';
import AccountingDashboard from '@/modules/accounting/components/AccountingDashboard';
import AccountingLedgerTable from '@/modules/accounting/components/AccountingLedgerTable';
import AccountingTransactionModal from '@/modules/accounting/components/AccountingTransactionModal';
import AccountingAgReportModal from '@/modules/accounting/components/AccountingAgReportModal';
import CashBookView from '@/modules/accounting/components/CashBookView';
import PendingPaymentsPanel from '@/modules/accounting/components/PendingPaymentsPanel';
import BankOpeningBalanceBar from '@/modules/accounting/components/BankOpeningBalanceBar';
import AccountingRegistersTab from '@/modules/accounting/components/AccountingRegistersTab';
import { useAdminAlerts } from '@/hooks/useAdminAlerts';
import { useClubSettings } from '@/hooks/useClubSettings';
import {
  AccountingTransaction,
  AccountingMetrics,
  AccountingType,
  AccountingCategory,
  AccountingPaymentMethod,
} from '@/types/models';
import {
  getAccountingLedger,
  getAccountingMetrics,
} from '@/modules/accounting/actions';
import {
  Scale,
  Plus,
  RefreshCw,
  Printer,
  ShieldAlert,
  ArrowLeft,
  Coins,
  FileSpreadsheet,
  Clock,
} from 'lucide-react';
import Link from 'next/link';

export default function AdminComptabilitePage() {
  const { user, profile } = useAuth();
  const permissions = usePermissions(user, profile);

  const isFullAdmin = Boolean(permissions.isAdmin || permissions.isSuperAdmin);
  const isBarReferentOnly =
    !isFullAdmin &&
    profile?.role === 'referent' &&
    Boolean(
      profile?.referent_permissions?.can_pos_bar ||
        profile?.referent_permissions?.can_manage_bar
    );

  const currentYear = new Date().getFullYear();
  const searchParams = useSearchParams();
  const { settings: clubSettings } = useClubSettings();
  const initialTab = searchParams.get('tab') === 'registers' ? 'registers' : 'ledger';
  const [activeTab, setActiveTab] = useState<'ledger' | 'cashbook' | 'registers' | 'pending'>(initialTab);
  const { pendingPaymentsCount } = useAdminAlerts(Boolean(user && isFullAdmin));
  const [cashBookRefreshKey, setCashBookRefreshKey] = useState<number>(0);
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [typeFilter, setTypeFilter] = useState<'ALL' | AccountingType>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | AccountingCategory>('ALL');
  const [methodFilter, setMethodFilter] = useState<'ALL' | AccountingPaymentMethod>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [transactions, setTransactions] = useState<AccountingTransaction[]>([]);
  const [metrics, setMetrics] = useState<AccountingMetrics>({
    cashBalance: 0,
    bankBalance: 0,
    bankOpeningBalance: 0,
    bankMovementNet: 0,
    expectedBankBalance: 0,
    totalIncome: 0,
    totalExpense: 0,
    netResult: 0,
    incomeByMethod: { cash: 0, bank: 0, payconiq: 0 },
    expenseByMethod: { cash: 0, bank: 0, payconiq: 0 },
    categoryTotals: {},
  });
  const [loading, setLoading] = useState(true);

  // Modales
  const [transactionModalOpen, setTransactionModalOpen] = useState(false);
  const [editingTransaction, setEditingTransaction] = useState<AccountingTransaction | null>(null);
  const [agReportOpen, setAgReportOpen] = useState(false);

  const loadData = useCallback(async () => {
    if (!isFullAdmin) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const [ledgerRes, metricsRes] = await Promise.all([
      getAccountingLedger({
        year: selectedYear,
        type: typeFilter,
        category: categoryFilter,
        paymentMethod: methodFilter,
        search: searchQuery,
      }),
      getAccountingMetrics(selectedYear),
    ]);

    setTransactions(ledgerRes.data || []);
    if (metricsRes.metrics) {
      setMetrics(metricsRes.metrics);
    }
    setCashBookRefreshKey((k) => k + 1);
    setLoading(false);
  }, [isFullAdmin, selectedYear, typeFilter, categoryFilter, methodFilter, searchQuery]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (isBarReferentOnly && activeTab !== 'registers') {
      setActiveTab('registers');
    }
  }, [isBarReferentOnly, activeTab]);

  if (!user || (!isFullAdmin && !isBarReferentOnly)) {
    return (
      <div className="max-w-md mx-auto my-12 p-6 bg-surface border border-secondary/30 rounded-2xl text-center space-y-4 font-mono text-xs">
        <ShieldAlert className="w-10 h-10 text-secondary mx-auto" />
        <h2 className="font-anybody font-black text-lg uppercase text-white">
          Accès Restreint
        </h2>
        <p className="text-foreground/60">
          La comptabilité générale et le grand livre ASBL sont réservés aux administrateurs du Seraing Buggy Club.
        </p>
        <Link
          href="/dashboard"
          className="inline-block premium-btn text-xs px-6 py-2.5 sport-skew"
        >
          <span className="transform skew-x-8">Retour Cockpit</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6 animate-fade-in">
      {/* Header Admin */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#353535] pb-4">
        <div className="flex items-center gap-3">
          <Link
            href="/admin"
            className="p-2 rounded-lg bg-surface hover:bg-surface-high border border-[#353535] text-foreground/60 hover:text-white transition-colors"
            title="Retour Administration"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>

          <div>
            <div className="flex items-center gap-2">
              <Scale className="w-5 h-5 text-primary" />
              <h1 className="font-anybody font-black text-xl sm:text-2xl uppercase tracking-tight text-white sport-skew">
                Comptabilité & Grand Livre <span className="text-primary">ASBL</span>
              </h1>
            </div>
            <p className="text-xs font-mono text-foreground/50">
              Livre de Caisse & Banque, suivi des recettes cotisations/buvette, dépenses et bilans pour l'AG.
            </p>
          </div>
        </div>

        {/* Boutons d'action rapides (admin uniquement) */}
        {isFullAdmin && (
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setEditingTransaction(null);
                setTransactionModalOpen(true);
              }}
              className="premium-btn text-xs px-4 py-2.5 flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span className="transform skew-x-8">Nouvelle Écriture</span>
            </button>

            <button
              onClick={() => setAgReportOpen(true)}
              className="px-4 py-2.5 rounded-lg bg-surface hover:bg-surface-high border border-[#353535] text-foreground/70 hover:text-white text-xs font-anybody font-bold uppercase tracking-wider flex items-center gap-1.5 transition-all sport-skew cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 text-primary" />
              <span className="transform skew-x-8">Bilan AG</span>
            </button>

            <button
              onClick={loadData}
              disabled={loading}
              className="p-2.5 rounded-lg bg-surface hover:bg-surface-high border border-[#353535] text-foreground/70 hover:text-white transition-colors cursor-pointer"
              title="Actualiser"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        )}
      </div>

      {/* Onglets Grand Livre / Livre de caisse / Caisses / Paiements en attente */}
      <div className="flex flex-nowrap items-center gap-2 overflow-x-auto border-b border-[#353535] pb-3 [scrollbar-width:thin]">
        {isFullAdmin && (
          <>
            <button
              type="button"
              onClick={() => setActiveTab('ledger')}
              className={`shrink-0 whitespace-nowrap px-4 py-2 rounded-lg font-anybody font-bold text-xs uppercase tracking-wider sport-skew cursor-pointer flex items-center gap-1.5 transition-all ${
                activeTab === 'ledger'
                  ? 'bg-primary text-black shadow-[2px_2px_0px_#000]'
                  : 'bg-surface border border-[#353535] text-foreground/70 hover:text-white'
              }`}
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span className="transform skew-x-8">Grand Livre</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('cashbook')}
              className={`shrink-0 whitespace-nowrap px-4 py-2 rounded-lg font-anybody font-bold text-xs uppercase tracking-wider sport-skew cursor-pointer flex items-center gap-1.5 transition-all ${
                activeTab === 'cashbook'
                  ? 'bg-primary text-black shadow-[2px_2px_0px_#000]'
                  : 'bg-surface border border-[#353535] text-foreground/70 hover:text-white'
              }`}
            >
              <Coins className="w-3.5 h-3.5" />
              <span className="transform skew-x-8">Livre de caisse</span>
            </button>
          </>
        )}

        <button
          type="button"
          onClick={() => setActiveTab('registers')}
          className={`shrink-0 whitespace-nowrap px-4 py-2 rounded-lg font-anybody font-bold text-xs uppercase tracking-wider sport-skew cursor-pointer flex items-center gap-1.5 transition-all ${
            activeTab === 'registers' || isBarReferentOnly
              ? 'bg-primary text-black shadow-[2px_2px_0px_#000]'
              : 'bg-surface border border-[#353535] text-foreground/70 hover:text-white'
          }`}
        >
          <Coins className="w-3.5 h-3.5" />
          <span className="transform skew-x-8">Caisses</span>
        </button>

        {isFullAdmin && (
          <button
            type="button"
            onClick={() => setActiveTab('pending')}
            className={`shrink-0 whitespace-nowrap px-4 py-2 rounded-lg font-anybody font-bold text-xs uppercase tracking-wider sport-skew cursor-pointer flex items-center gap-1.5 transition-all ${
              activeTab === 'pending'
                ? 'bg-primary text-black shadow-[2px_2px_0px_#000]'
                : pendingPaymentsCount > 0
                ? 'bg-surface border border-primary/50 text-primary animate-pulse drop-shadow-[0_0_8px_rgba(255,110,0,0.9)]'
                : 'bg-surface border border-[#353535] text-foreground/70 hover:text-white'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span className="transform skew-x-8 flex items-center gap-1.5">
              Paiements en attente
              {pendingPaymentsCount > 0 && (
                <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono leading-none ${
                  activeTab === 'pending' ? 'bg-black/20 text-black' : 'bg-primary text-black font-bold'
                }`}>
                  {pendingPaymentsCount}
                </span>
              )}
            </span>
          </button>
        )}
      </div>

      {isBarReferentOnly || activeTab === 'registers' ? (
        <AccountingRegistersTab onChanged={loadData} />
      ) : activeTab === 'pending' ? (
        <PendingPaymentsPanel onChanged={loadData} />
      ) : activeTab === 'ledger' ? (
        <>
          {/* 1. KPIs Financiers */}
          <AccountingDashboard
            metrics={metrics}
            selectedYear={selectedYear}
            bankName={clubSettings.bank_name}
          />

          <BankOpeningBalanceBar
            selectedYear={selectedYear}
            bankOpeningBalance={metrics.bankOpeningBalance}
            bankName={clubSettings.bank_name}
            onSaved={loadData}
          />

          {/* 2. Grand Livre Journal & Filtres */}
          <AccountingLedgerTable
            transactions={transactions}
            selectedYear={selectedYear}
            onYearChange={setSelectedYear}
            typeFilter={typeFilter}
            onTypeFilterChange={setTypeFilter}
            categoryFilter={categoryFilter}
            onCategoryFilterChange={setCategoryFilter}
            methodFilter={methodFilter}
            onMethodFilterChange={setMethodFilter}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            onEdit={(t) => {
              setEditingTransaction(t);
              setTransactionModalOpen(true);
            }}
            onRefresh={loadData}
            onOpenAgReport={() => setAgReportOpen(true)}
          />
        </>
      ) : (
        <CashBookView
          selectedYear={selectedYear}
          onYearChange={setSelectedYear}
          refreshKey={cashBookRefreshKey}
        />
      )}

      {/* Modale de Saisie / Édition d'écriture */}
      <AccountingTransactionModal
        isOpen={transactionModalOpen}
        onClose={() => {
          setTransactionModalOpen(false);
          setEditingTransaction(null);
        }}
        onSuccess={loadData}
        transactionToEdit={editingTransaction}
      />

      {/* Modale Bilan AG & Réviseur aux comptes */}
      <AccountingAgReportModal
        isOpen={agReportOpen}
        onClose={() => setAgReportOpen(false)}
        metrics={metrics}
        transactions={transactions}
        selectedYear={selectedYear}
      />
    </div>
  );
}
