import React from 'react';
import { ShieldAlert, CheckCircle2, Info } from 'lucide-react';

interface FbaRuleExplainerProps {
  supplementAmount: number;
}

export default function FbaRuleExplainer({ supplementAmount }: FbaRuleExplainerProps) {
  return (
    <div className="p-6 rounded-2xl bg-surface-dim border border-[#353535] space-y-4">
      <div className="flex items-center gap-2.5">
        <ShieldAlert className="w-5 h-5 text-primary shrink-0" />
        <h3 className="font-anybody font-black text-lg uppercase text-white sport-skew">
          Règle d&apos;Assurance FBA &amp; Accès Piste
        </h3>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-mono text-foreground/75 leading-relaxed">
        <div className="p-4 rounded-xl bg-surface border border-[#353535] space-y-2">
          <div className="flex items-center gap-2 text-white font-bold uppercase">
            <CheckCircle2 className="w-4 h-4 text-primary" />
            <span>Couverture Obligatoire</span>
          </div>
          <p>
            Tout pilote évoluant sur les infrastructures du Seraing Buggy Club doit être couvert par une assurance FBA en cours de validité et s&apos;enregistrer au check-in à son arrivée sur le terrain.
          </p>
        </div>

        <div className="p-4 rounded-xl bg-surface border border-[#353535] space-y-2">
          <div className="flex items-center gap-2 text-white font-bold uppercase">
            <Info className="w-4 h-4 text-primary" />
            <span>Contrôle de la formule Sans FBA</span>
          </div>
          <p>
            Si vous choisissez la cotisation seule, votre numéro de licence FBA est vérifié et une décharge légale est requise. En cas de licence invalide ou non confirmée par le comité, un complément de{' '}
            <strong className="text-white">{supplementAmount.toFixed(2)} €</strong> sera demandé pour activer l&apos;assurance club.
          </p>
        </div>
      </div>
    </div>
  );
}
