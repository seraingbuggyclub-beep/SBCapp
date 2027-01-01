'use client';

import React, { useState, useEffect } from 'react';
import { X, CheckCircle2, Calendar, AlertCircle, Banknote, QrCode } from 'lucide-react';
import ModalPortal from '@/components/ui/ModalPortal';
import PilotSepaQrPanel from './PilotSepaQrPanel';
import { MemberProfile, MembershipPricing } from '@/types/models';
import { calculateMembershipAmount } from '@/modules/payments/utils/pricing';
import { getPilotPaymentContext, validatePilotPaymentReceived } from '../pilot-payment-actions';
import { getBarRegisters } from '@/modules/buvette/actions/register-actions';
import type { BarRegisterItem } from '@/modules/buvette/schemas/register.schema';
import { getEmailTemplateByKey } from '@/modules/emails/template-actions';
import { renderEmailTemplate } from '@/lib/email/resend';
import EmailPreviewModal from '@/modules/emails/components/EmailPreviewModal';

type FormulaType = 'with_fba' | 'without_fba' | 'special';
type MethodType = 'virement' | 'cash' | 'autre';

interface Props {
  member: MemberProfile | null;
  onClose: () => void;
  onSuccess: () => void;
}

export default function ValidatePilotPaymentModal({ member, onClose, onSuccess }: Props) {
  const currentYear = new Date().getFullYear();
  const todayIso = new Date().toISOString().split('T')[0];

  const [year, setYear] = useState(currentYear);
  const [manualYear, setManualYear] = useState<number | undefined>(undefined);
  const [paymentId, setPaymentId] = useState<string | null>(null);
  const [pricing, setPricing] = useState<MembershipPricing | null>(null);
  const [formula, setFormula] = useState<FormulaType>('with_fba');
  const [specialRateId, setSpecialRateId] = useState('');
  const [includesChamp, setIncludesChamp] = useState(false);
  const [amount, setAmount] = useState('85');
  const [paymentMethod, setPaymentMethod] = useState<MethodType>('virement');
  const [registerId, setRegisterId] = useState('');
  const [registers, setRegisters] = useState<BarRegisterItem[]>([]);
  const [receivedDate, setReceivedDate] = useState(todayIso);
  const [loadingCtx, setLoadingCtx] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [emailModal, setEmailModal] = useState<{ subject: string; body: string } | null>(null);

  useEffect(() => {
    setManualYear(undefined);
    setReceivedDate(todayIso);
    setRegisterId('');
    setShowQr(false);
  }, [member?.id, todayIso]);

  useEffect(() => {
    if (!member) return;
    let active = true;
    getBarRegisters().then((r) => {
      if (!active) return;
      setRegisters(r.registers || []);
    });
    return () => { active = false; };
  }, [member]);

  useEffect(() => {
    if (!member) return;
    let active = true;
    setLoadingCtx(true);
    setErrorMsg('');
    getPilotPaymentContext(member.id, manualYear).then((res) => {
      if (!active) return;
      setPricing(res.pricing);
      setYear(res.resolvedYear);
      if (res.payment) {
        setPaymentId(res.payment.id);
        setFormula(res.payment.formula);
        setSpecialRateId(res.payment.special_rate_id || '');
        setIncludesChamp(Boolean(res.payment.includes_belgian_championship));
        setAmount(String(Number(res.payment.amount || 0)));
        const m = res.payment.payment_method;
        if (m === 'virement' || m === 'cash' || m === 'autre') setPaymentMethod(m);
      } else {
        setPaymentId(null);
        const calc = calculateMembershipAmount(res.pricing, { formula: 'with_fba', includesChampionship: false });
        setFormula('with_fba');
        setSpecialRateId('');
        setIncludesChamp(false);
        setAmount(String(calc.total));
      }
      setLoadingCtx(false);
    });
    return () => { active = false; };
  }, [member, manualYear]);

  const recalc = (f: FormulaType, srId: string, champ: boolean) => {
    if (!pricing) return;
    setAmount(String(calculateMembershipAmount(pricing, { formula: f, specialRateId: srId || undefined, includesChampionship: champ }).total));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!member) return;
    setSubmitting(true);
    setErrorMsg('');
    const res = await validatePilotPaymentReceived({
      memberId: member.id, paymentId, year, formula,
      specialRateId: formula === 'special' ? specialRateId || null : null,
      amount: Number(amount),
      paymentMethod,
      receivedDate,
      includesChampionship: includesChamp,
      registerId: paymentMethod === 'cash' ? registerId || null : null,
    });
    setSubmitting(false);
    if (!res.success) { setErrorMsg(res.error || 'Erreur lors de la validation.'); return; }
    onSuccess();
    const vars = {
      prenom: member.first_name || '',
      nom: member.last_name || '',
      saison: String(year),
      montant: Number(amount).toFixed(2),
      date_fin: `31-12-${year}`,
    };
    const tpl = await getEmailTemplateByKey('payment_validated');
    const fallbackSubj = `SBC ASBL — Cotisation ${year} validée`;
    const fallbackBody = `Bonjour ${vars.prenom} ${vars.nom},\n\nNous vous confirmons la bonne réception de votre cotisation de ${vars.montant} EUR pour la saison ${year}.\nVotre accès membre est actif jusqu'au ${vars.date_fin}.\n\nÀ très bientôt sur la piste !\nLe Comité — Seraing Buggy Club ASBL`;
    setEmailModal({
      subject: tpl ? renderEmailTemplate(tpl.subject, vars) : fallbackSubj,
      body: tpl ? renderEmailTemplate(tpl.body, vars) : fallbackBody,
    });
  };

  if (!member) return null;
  if (emailModal) {
    return (
      <EmailPreviewModal
        isOpen={true}
        onClose={() => { setEmailModal(null); onClose(); }}
        title="Mail de confirmation de paiement"
        initialSubject={emailModal.subject}
        initialBody={emailModal.body}
        audience="single"
        category="URGENT_INFO"
        memberId={member.id}
      />
    );
  }
  const isRegularization = member.payment_status === 'paid';

  return (
    <ModalPortal isOpen={Boolean(member)} onClose={onClose}>
      <div className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-[#0f0f0f] border border-[#353535] rounded-2xl shadow-2xl">
        <div className="p-4 border-b border-[#292929] flex items-center justify-between bg-surface-dim">
          <div className="flex items-center gap-2">
            <Banknote className="w-5 h-5 text-primary" />
            <div>
              <h3 className="font-anybody font-black text-base uppercase text-white sport-skew">
                {isRegularization ? 'Mettre à jour le paiement' : 'Valider paiement reçu'}
              </h3>
              <p className="text-[11px] font-mono text-foreground/60">{member.last_name?.toUpperCase()} {member.first_name}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1 text-foreground/50 hover:text-white cursor-pointer"><X className="w-4 h-4" /></button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-3.5 font-mono text-xs">
          {errorMsg && (
            <div className="p-2.5 rounded-lg bg-secondary/15 border border-secondary/40 text-secondary flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" /><span>{errorMsg}</span>
            </div>
          )}

          {loadingCtx ? (
            <p className="text-foreground/50 text-center py-6">Chargement du tarif...</p>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-[10px] text-foreground/60 uppercase">Saison</span>
                  <select value={year} onChange={(e) => setManualYear(Number(e.target.value))} className="w-full bg-background border border-[#353535] rounded-lg px-2.5 py-2 text-white">
                    <option value={currentYear}>{currentYear}</option>
                    <option value={currentYear + 1}>{currentYear + 1}</option>
                    <option value={currentYear - 1}>{currentYear - 1}</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] text-foreground/60 uppercase flex items-center gap-1"><Calendar className="w-3 h-3 text-primary" /> Date de réception</span>
                  <input type="date" value={receivedDate} onChange={(e) => setReceivedDate(e.target.value)} required className="w-full bg-background border border-[#353535] rounded-lg px-2.5 py-2 text-white" />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-[10px] text-foreground/60 uppercase">Formule</span>
                <select value={formula} onChange={(e) => { const n = e.target.value as FormulaType; setFormula(n); recalc(n, specialRateId, includesChamp); }} className="w-full bg-background border border-[#353535] rounded-lg px-2.5 py-2 text-white">
                  <option value="with_fba">Cotisation + Assurance FBA</option>
                  <option value="without_fba">Cotisation Seule (Licence FBA)</option>
                  <option value="special">Tarif Spécial</option>
                </select>
              </label>

              {formula === 'special' && pricing?.special_rates?.length ? (
                <label className="block space-y-1">
                  <span className="text-[10px] text-foreground/60 uppercase">Tarif spécial</span>
                  <select value={specialRateId} onChange={(e) => { setSpecialRateId(e.target.value); recalc(formula, e.target.value, includesChamp); }} className="w-full bg-background border border-[#353535] rounded-lg px-2.5 py-2 text-white">
                    <option value="">Sélectionner...</option>
                    {pricing.special_rates.map((r) => <option key={r.id} value={r.id}>{r.label} ({r.amount} €)</option>)}
                  </select>
                </label>
              ) : null}

              <label className="flex items-center gap-2 text-foreground/80 cursor-pointer">
                <input type="checkbox" checked={includesChamp} onChange={(e) => { setIncludesChamp(e.target.checked); recalc(formula, specialRateId, e.target.checked); }} className="accent-primary" />
                <span>Option Championnat de Belgique</span>
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-[10px] text-foreground/60 uppercase">Montant (€)</span>
                  <input type="number" step="0.01" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} required className="w-full bg-background border border-[#353535] rounded-lg px-2.5 py-2 text-white font-bold" />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] text-foreground/60 uppercase">Mode</span>
                  <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as MethodType)} className="w-full bg-background border border-[#353535] rounded-lg px-2.5 py-2 text-white">
                    <option value="virement">Virement</option>
                    <option value="cash">Espèces</option>
                    <option value="autre">Autre</option>
                  </select>
                </label>
              </div>

              {paymentMethod === 'cash' && registers.length > 0 && (
                <label className="block space-y-1">
                  <span className="text-[10px] text-foreground/60 uppercase">Caisse espèces destinataire</span>
                  <select
                    value={registerId}
                    onChange={(e) => setRegisterId(e.target.value)}
                    className="w-full bg-background border border-[#353535] rounded-lg px-2.5 py-2 text-white"
                  >
                    <option value="">Ne pas créditer de caisse physique</option>
                    {registers.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name} ({r.current_float.toFixed(2)} €)
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setShowQr((v) => !v)}
                  className={`w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border text-[11px] font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                    showQr
                      ? 'bg-primary/15 border-primary/50 text-primary'
                      : 'bg-surface hover:bg-surface-high border-[#353535] text-foreground/80 hover:text-white'
                  }`}
                >
                  <QrCode className="w-3.5 h-3.5" />
                  <span>{showQr ? 'Masquer le QR Code SEPA' : 'Afficher le QR Code SEPA (EPC069-12)'}</span>
                </button>
              </div>

              {showQr && (
                <PilotSepaQrPanel
                  year={year}
                  amount={Number(amount)}
                  memberName={`${member.last_name?.toUpperCase() || ''} ${member.first_name || ''}`.trim() || member.email || 'Membre'}
                />
              )}

              <div className="pt-2 flex justify-end gap-2 border-t border-[#292929]">
                <button type="button" onClick={onClose} className="px-3.5 py-2 rounded-lg border border-[#353535] text-foreground/70 hover:text-white cursor-pointer">Annuler</button>
                <button type="submit" disabled={submitting} className="premium-btn text-xs px-4 py-2 flex items-center gap-1.5 cursor-pointer disabled:opacity-50">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span className="transform skew-x-8">{submitting ? 'Enregistrement...' : isRegularization ? 'Créer écriture' : 'Valider paiement'}</span>
                </button>
              </div>
            </>
          )}
        </form>
      </div>
    </ModalPortal>
  );
}
