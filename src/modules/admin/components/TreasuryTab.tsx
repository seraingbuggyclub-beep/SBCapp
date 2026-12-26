'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { SpecialRateItem, PricingPeriodItem } from '@/types/models';
import { getClubMembershipPricing, updateClubMembershipPricing } from '@/modules/payments/actions';
import TreasuryPricingSection from './TreasuryPricingSection';
import TreasuryDiscountSection from './TreasuryDiscountSection';
import TreasuryPricingPeriodsSection from './TreasuryPricingPeriodsSection';
import TreasuryAnnualRegToggle from './TreasuryAnnualRegToggle';
import ClubTariffsSection from './ClubTariffsSection';
import { getTodayIso } from '@/modules/payments/utils/pricing';
import { Tag, RefreshCw, Plus, Trash2, Save, Sparkles, Scale, Mail } from 'lucide-react';
import { getEmailTemplateByKey } from '@/modules/emails/template-actions';
import { renderEmailTemplate } from '@/lib/email/resend';
import EmailPreviewModal from '@/modules/emails/components/EmailPreviewModal';

interface TreasuryTabProps {
  canEdit: boolean;
  isSimulated?: boolean;
}

export default function TreasuryTab({ canEdit, isSimulated = false }: TreasuryTabProps) {
  const currentYear = new Date().getFullYear();
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [savingPricing, setSavingPricing] = useState(false);
  const [openN1Email, setOpenN1Email] = useState<{ subject: string; body: string } | null>(null);

  const handleOpenPreregEmail = async () => {
    const nextYear = currentYear + 1;
    const vars = { prenom: 'Pilote', nom: '', saison: String(nextYear), date_fin: `31-12-${nextYear}` };
    const tpl = await getEmailTemplateByKey('preregistration_open');
    setOpenN1Email({
      subject: tpl ? renderEmailTemplate(tpl.subject, vars) : `SBC ASBL — Ouverture des inscriptions saison ${nextYear}`,
      body: tpl
        ? renderEmailTemplate(tpl.body, vars)
        : `Bonjour,\n\nLes préinscriptions pour la saison ${nextYear} sont désormais ouvertes !\nRendez-vous sur votre espace membre pour choisir votre formule.\n\nLe Comité — Seraing Buggy Club ASBL`,
    });
  };

  const [priceWithFba, setPriceWithFba] = useState(85);
  const [priceWithoutFba, setPriceWithoutFba] = useState(55);
  const [fbaInsuranceFee, setFbaInsuranceFee] = useState(10);
  const [belgianChampionshipFee, setBelgianChampionshipFee] = useState(20);
  const [currentPeriods, setCurrentPeriods] = useState<PricingPeriodItem[]>([]);
  const [specialRates, setSpecialRates] = useState<SpecialRateItem[]>([]);
  const [discountEnabled, setDiscountEnabled] = useState(false);
  const [discountAmount, setDiscountAmount] = useState(15);
  const [discountLabel, setDiscountLabel] = useState('Réduction mi-saison');
  const [discountStartDate, setDiscountStartDate] = useState('');
  const [discountEndDate, setDiscountEndDate] = useState('');
  const [discountApplyToFbaClub, setDiscountApplyToFbaClub] = useState(true);
  const [discountApplyToWithoutFba, setDiscountApplyToWithoutFba] = useState(false);
  const [nextPriceWithFba, setNextPriceWithFba] = useState(85);
  const [nextPriceWithoutFba, setNextPriceWithoutFba] = useState(55);
  const [nextFbaInsuranceFee, setNextFbaInsuranceFee] = useState(10);
  const [nextBelgianChampionshipFee, setNextBelgianChampionshipFee] = useState(20);
  const [nextPeriods, setNextPeriods] = useState<PricingPeriodItem[]>([]);
  const [nextPreregistrationEnabled, setNextPreregistrationEnabled] = useState(false);
  const [nextPreregistrationStartDate, setNextPreregistrationStartDate] = useState('');
  const [annualRegistrationsOpen, setAnnualRegistrationsOpen] = useState(true);

  const fetchPricing = useCallback(async () => {
    setLoading(true);
    const [curRes, nextRes] = await Promise.all([
      getClubMembershipPricing(currentYear),
      getClubMembershipPricing(currentYear + 1),
    ]);
    if (curRes.data) {
      const cp = curRes.data;
      setPriceWithFba(cp.price_with_fba);
      setPriceWithoutFba(cp.price_without_fba);
      setFbaInsuranceFee(cp.fba_insurance_fee ?? Math.max(0, cp.price_with_fba - cp.price_without_fba));
      setBelgianChampionshipFee(cp.belgian_championship_fee);
      setCurrentPeriods(cp.pricing_periods || []);
      setSpecialRates(cp.special_rates || []);
      setDiscountEnabled(cp.discount_enabled);
      setDiscountAmount(cp.discount_amount);
      setDiscountLabel(cp.discount_label);
      setDiscountStartDate(cp.discount_start_date || '');
      setDiscountEndDate(cp.discount_end_date || '');
      setDiscountApplyToFbaClub(cp.discount_apply_to_fba_club ?? true);
      setDiscountApplyToWithoutFba(cp.discount_apply_to_without_fba ?? false);
    }
    if (nextRes.data) {
      const np = nextRes.data;
      setNextPriceWithFba(np.price_with_fba);
      setNextPriceWithoutFba(np.price_without_fba);
      setNextFbaInsuranceFee(np.fba_insurance_fee ?? Math.max(0, np.price_with_fba - np.price_without_fba));
      setNextBelgianChampionshipFee(np.belgian_championship_fee);
      setNextPeriods(np.pricing_periods || []);
      setNextPreregistrationEnabled(Boolean(np.preregistration_enabled));
      setNextPreregistrationStartDate(np.preregistration_start_date || '');
      const switched = Boolean(np.preregistration_enabled && np.preregistration_start_date && getTodayIso() >= np.preregistration_start_date);
      setAnnualRegistrationsOpen(switched ? np.annual_registrations_open ?? true : curRes.data?.annual_registrations_open ?? true);
    }
    setLoading(false);
  }, [currentYear]);

  useEffect(() => { fetchPricing(); }, [fetchPricing]);

  const handleSavePricing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSimulated) { setMsg({ text: 'Simulation active : modification bloquée.', type: 'error' }); return; }
    if (!canEdit) return;
    setSavingPricing(true);
    const shared = {
      special_rates: specialRates, discount_enabled: discountEnabled,
      discount_amount: Number(discountAmount), discount_label: discountLabel,
      discount_start_date: discountStartDate || null, discount_end_date: discountEndDate || null,
      discount_apply_to_fba_club: discountApplyToFbaClub, discount_apply_to_without_fba: discountApplyToWithoutFba,
      annual_registrations_open: annualRegistrationsOpen,
    };
    const [resCur, resNext] = await Promise.all([
      updateClubMembershipPricing({
        year: currentYear, price_with_fba: Number(priceWithFba), price_without_fba: Number(priceWithoutFba),
        fba_insurance_fee: Number(fbaInsuranceFee), belgian_championship_fee: Number(belgianChampionshipFee),
        pricing_periods: currentPeriods, preregistration_enabled: false, preregistration_start_date: null, ...shared,
      }),
      updateClubMembershipPricing({
        year: currentYear + 1, price_with_fba: Number(nextPriceWithFba), price_without_fba: Number(nextPriceWithoutFba),
        fba_insurance_fee: Number(nextFbaInsuranceFee), belgian_championship_fee: Number(nextBelgianChampionshipFee),
        pricing_periods: nextPeriods, preregistration_enabled: nextPreregistrationEnabled,
        preregistration_start_date: nextPreregistrationStartDate || null, ...shared,
      }),
    ]);
    setSavingPricing(false);
    setMsg(resCur.success && resNext.success
      ? { text: `Grilles tarifaires ${currentYear} et ${currentYear + 1} enregistrées.`, type: 'success' }
      : { text: `Erreur : ${resCur.error || resNext.error}`, type: 'error' });
    if (resCur.success && resNext.success) fetchPricing();
    setTimeout(() => setMsg(null), 4000);
  };

  const isSeasonSwitched = Boolean(nextPreregistrationEnabled && nextPreregistrationStartDate && getTodayIso() >= nextPreregistrationStartDate);
  const activeSeasonYear = isSeasonSwitched ? currentYear + 1 : currentYear;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-surface border border-[#353535] p-5 rounded-2xl">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Tag className="w-5 h-5 text-primary" />
            <h2 className="font-anybody font-black text-lg md:text-xl uppercase tracking-tight text-white sport-skew">Tarifs du club</h2>
          </div>
          <p className="text-xs text-foreground/60 font-mono">
            Paramétrage des cotisations (sbc_membership_pricing) et des autres tarifs officiels (courses, options, divers).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canEdit && (
            <button type="button" onClick={handleOpenPreregEmail} className="px-3.5 py-2 rounded-lg bg-primary/15 border border-primary/40 hover:bg-primary/25 text-xs font-anybody font-bold uppercase text-primary flex items-center gap-1.5 sport-skew cursor-pointer">
              <Mail className="w-3.5 h-3.5" />
              <span className="transform skew-x-8">Prévenir ouverture {currentYear + 1}</span>
            </button>
          )}
          <Link href="/admin/comptabilite" className="px-3.5 py-2 rounded-lg bg-surface-high border border-[#353535] hover:border-primary text-xs font-anybody font-bold uppercase text-foreground/80 hover:text-white flex items-center gap-1.5 sport-skew">
            <Scale className="w-3.5 h-3.5 text-primary" />
            <span className="transform skew-x-8">Grand Livre Comptable</span>
          </Link>
          <button onClick={fetchPricing} disabled={loading} className="p-2 rounded-lg bg-surface-high border border-[#353535] text-foreground/70 hover:text-white cursor-pointer" title="Actualiser">
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {msg && (
        <div className={`p-3.5 rounded-xl border text-xs font-mono flex items-center justify-between ${msg.type === 'success' ? 'bg-primary/10 border-primary/30 text-primary' : 'bg-secondary/15 border-secondary/40 text-secondary'}`}>
          <span>{msg.text}</span><button onClick={() => setMsg(null)} className="text-foreground/40 hover:text-white">×</button>
        </div>
      )}

      <form onSubmit={handleSavePricing} className="space-y-6">
        <TreasuryAnnualRegToggle year={activeSeasonYear} isOpen={annualRegistrationsOpen} onChange={setAnnualRegistrationsOpen} />
        <TreasuryPricingSection
          currentYear={currentYear} activeYear={activeSeasonYear} isSeasonSwitched={isSeasonSwitched}
          currentRates={{ priceWithFba, priceWithoutFba, fbaInsuranceFee, belgianChampionshipFee }}
          onChangeCurrentRates={(r) => { setPriceWithFba(r.priceWithFba); setPriceWithoutFba(r.priceWithoutFba); setFbaInsuranceFee(r.fbaInsuranceFee); setBelgianChampionshipFee(r.belgianChampionshipFee); }}
          nextRates={{ priceWithFba: nextPriceWithFba, priceWithoutFba: nextPriceWithoutFba, fbaInsuranceFee: nextFbaInsuranceFee, belgianChampionshipFee: nextBelgianChampionshipFee }}
          onChangeNextRates={(r) => { setNextPriceWithFba(r.priceWithFba); setNextPriceWithoutFba(r.priceWithoutFba); setNextFbaInsuranceFee(r.fbaInsuranceFee); setNextBelgianChampionshipFee(r.belgianChampionshipFee); }}
          nextPreregistrationEnabled={nextPreregistrationEnabled} onChangeNextPreregistrationEnabled={setNextPreregistrationEnabled}
          nextPreregistrationStartDate={nextPreregistrationStartDate} onChangeNextPreregistrationDate={setNextPreregistrationStartDate}
        />
        <TreasuryPricingPeriodsSection year={activeSeasonYear} fbaInsuranceFee={isSeasonSwitched ? nextFbaInsuranceFee : fbaInsuranceFee} periods={isSeasonSwitched ? nextPeriods : currentPeriods} onChangePeriods={isSeasonSwitched ? setNextPeriods : setCurrentPeriods} />

        <div className="p-5 rounded-xl bg-surface border border-[#353535] space-y-4">
          <div className="flex items-center justify-between border-b border-[#353535] pb-3">
            <div className="flex items-center gap-2"><Sparkles className="w-4 h-4 text-primary" /><h3 className="font-anybody font-bold text-sm uppercase text-white tracking-wider">Tarifs Spéciaux Sur-Mesure</h3></div>
            <button type="button" onClick={() => setSpecialRates([...specialRates, { id: `custom-${Date.now()}`, label: 'Nouveau Tarif Spécial', amount: 50, description: '' }])} className="px-3 py-1.5 rounded-lg bg-surface-high border border-[#353535] text-xs font-mono text-primary hover:text-white flex items-center gap-1.5 cursor-pointer">
              <Plus className="w-3.5 h-3.5" /><span>Ajouter un tarif</span>
            </button>
          </div>
          <div className="space-y-3 font-mono text-xs">
            {specialRates.map((rate) => (
              <div key={rate.id} className="p-3.5 rounded-xl bg-background border border-[#353535] flex flex-col sm:flex-row items-center gap-3">
                <input spellCheck={true} lang="fr" type="text" value={rate.label} onChange={(e) => setSpecialRates(specialRates.map((r) => (r.id === rate.id ? { ...r, label: e.target.value } : r)))} className="w-full sm:w-1/3 bg-surface border border-[#353535] rounded px-2.5 py-1.5 text-white font-bold" />
                <input type="number" step="0.50" value={rate.amount} onChange={(e) => setSpecialRates(specialRates.map((r) => (r.id === rate.id ? { ...r, amount: Number(e.target.value) } : r)))} className="w-full sm:w-1/4 bg-surface border border-[#353535] rounded px-2.5 py-1.5 text-white font-bold" />
                <input spellCheck={true} lang="fr" type="text" value={rate.description || ''} onChange={(e) => setSpecialRates(specialRates.map((r) => (r.id === rate.id ? { ...r, description: e.target.value } : r)))} placeholder="Description..." className="w-full sm:flex-1 bg-surface border border-[#353535] rounded px-2.5 py-1.5 text-foreground/80" />
                <button type="button" onClick={() => setSpecialRates(specialRates.filter((r) => r.id !== rate.id))} className="p-2 rounded bg-surface hover:bg-secondary/20 text-foreground/40 hover:text-secondary cursor-pointer"><Trash2 className="w-4 h-4" /></button>
              </div>
            ))}
          </div>
        </div>

        <TreasuryDiscountSection
          discountEnabled={discountEnabled} onChangeDiscountEnabled={setDiscountEnabled}
          discountLabel={discountLabel} onChangeDiscountLabel={setDiscountLabel}
          discountAmount={discountAmount} onChangeDiscountAmount={setDiscountAmount}
          discountStartDate={discountStartDate} onChangeDiscountStartDate={setDiscountStartDate}
          discountEndDate={discountEndDate} onChangeDiscountEndDate={setDiscountEndDate}
          applyToFbaClub={discountApplyToFbaClub} onChangeApplyToFbaClub={setDiscountApplyToFbaClub}
          applyToWithoutFba={discountApplyToWithoutFba} onChangeApplyToWithoutFba={setDiscountApplyToWithoutFba}
        />

        <div className="flex justify-end pt-2">
          <button type="submit" disabled={savingPricing} className="premium-btn text-xs px-6 py-2.5 flex items-center gap-2 cursor-pointer disabled:opacity-50">
            <Save className="w-4 h-4" />
            <span className="transform skew-x-8">{savingPricing ? 'Enregistrement...' : 'Enregistrer la configuration tarifaire'}</span>
          </button>
        </div>
      </form>

      <ClubTariffsSection canEdit={canEdit && !isSimulated} />

      <EmailPreviewModal
        isOpen={Boolean(openN1Email)}
        onClose={() => setOpenN1Email(null)}
        title={`Ouverture des inscriptions ${currentYear + 1}`}
        initialSubject={openN1Email?.subject || ''}
        initialBody={openN1Email?.body || ''}
        audience="all"
        category="CLUB_NEWS"
        onSent={(text) => { setMsg({ text, type: 'success' }); setTimeout(() => setMsg(null), 5000); }}
      />
    </div>
  );
}
