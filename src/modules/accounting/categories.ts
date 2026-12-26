import { AccountingCategory } from '@/types/models';

export const ACCOUNTING_CATEGORY_LABELS: Record<AccountingCategory, string> = {
  COTISATION: 'Cotisations',
  COURSE: 'Courses & Engagements',
  BUVETTE: 'Buvette (Recettes)',
  ACHAT_BUVETTE: 'Achats Buvette / Stock',
  ACHAT_MATERIEL: 'Achat Matériel / Outillage',
  TRAVAUX_PISTE: 'Travaux Piste / Aménagements',
  CARBURANT_TONTE: 'Carburant & Tonte',
  ENERGIE_ELECTRICITE: 'Énergie / Électricité',
  ASSURANCE_FBA: 'Assurance & Affiliation FBA',
  FRAIS_DIVERS: 'Frais Divers / Administratif',
  DEPOT_BANQUE: 'Dépôt Caisse vers Banque',
  RETRAIT_CAISSE: 'Retrait Fond de Caisse',
  REMBOURSEMENT: 'Remboursement',
};

export const ACCOUNTING_CATEGORY_OPTIONS: Array<{ value: AccountingCategory; label: string }> = [
  { value: 'COTISATION', label: ACCOUNTING_CATEGORY_LABELS.COTISATION },
  { value: 'COURSE', label: ACCOUNTING_CATEGORY_LABELS.COURSE },
  { value: 'BUVETTE', label: ACCOUNTING_CATEGORY_LABELS.BUVETTE },
  { value: 'ACHAT_BUVETTE', label: ACCOUNTING_CATEGORY_LABELS.ACHAT_BUVETTE },
  { value: 'ACHAT_MATERIEL', label: ACCOUNTING_CATEGORY_LABELS.ACHAT_MATERIEL },
  { value: 'TRAVAUX_PISTE', label: ACCOUNTING_CATEGORY_LABELS.TRAVAUX_PISTE },
  { value: 'CARBURANT_TONTE', label: ACCOUNTING_CATEGORY_LABELS.CARBURANT_TONTE },
  { value: 'ENERGIE_ELECTRICITE', label: ACCOUNTING_CATEGORY_LABELS.ENERGIE_ELECTRICITE },
  { value: 'ASSURANCE_FBA', label: ACCOUNTING_CATEGORY_LABELS.ASSURANCE_FBA },
  { value: 'FRAIS_DIVERS', label: ACCOUNTING_CATEGORY_LABELS.FRAIS_DIVERS },
  { value: 'DEPOT_BANQUE', label: ACCOUNTING_CATEGORY_LABELS.DEPOT_BANQUE },
  { value: 'RETRAIT_CAISSE', label: ACCOUNTING_CATEGORY_LABELS.RETRAIT_CAISSE },
  { value: 'REMBOURSEMENT', label: ACCOUNTING_CATEGORY_LABELS.REMBOURSEMENT },
];

export const AG_INCOME_CATEGORIES: Array<{ key: AccountingCategory; label: string }> = [
  { key: 'COTISATION', label: 'Cotisations & Affiliations Membres' },
  { key: 'COURSE', label: 'Engagements Courses & Événements' },
  { key: 'BUVETTE', label: 'Buvette, Restauration & Consommations' },
  { key: 'REMBOURSEMENT', label: 'Remboursements reçus' },
  { key: 'FRAIS_DIVERS', label: 'Autres Recettes Diverses' },
];

export const AG_EXPENSE_CATEGORIES: Array<{ key: AccountingCategory; label: string }> = [
  { key: 'ACHAT_BUVETTE', label: 'Achats Buvette & Réassort Stock' },
  { key: 'ACHAT_MATERIEL', label: 'Achats Outillage & Matériel Stands' },
  { key: 'TRAVAUX_PISTE', label: 'Entretien Piste, Moquette & Drainage' },
  { key: 'CARBURANT_TONTE', label: 'Carburant Tondeuse & Débroussailleuse' },
  { key: 'ENERGIE_ELECTRICITE', label: 'Énergie & Électricité' },
  { key: 'ASSURANCE_FBA', label: 'Assurances RC & Affiliation FBA' },
  { key: 'REMBOURSEMENT', label: 'Remboursements effectués' },
  { key: 'FRAIS_DIVERS', label: 'Frais Divers & Administratifs' },
];

export function getAccountingCategoryLabel(cat: AccountingCategory): string {
  return ACCOUNTING_CATEGORY_LABELS[cat] || cat;
}
