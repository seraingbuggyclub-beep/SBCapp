# Spécification d'Architecture : Parcours Public d'Adhésion, Contrôle FBA & Régularisation Comité

## 1. Contexte & Objectif
Relier la grille tarifaire administrable (`sbc_membership_pricing`) au parcours visiteur/membre du **Seraing Buggy Club**, sécuriser l'option **« Cotisation Seule / Sans FBA »** par une vérification automatisée du registre FBA et une décharge légale horodatée, et permettre au comité de réclamer le différentiel d'assurance (`price_with_fba - price_without_fba`, soit 10€) en cas de licence invalide.

---

## 2. Modèle de Données & Migration SQL (`supabase/migration_membership_public_flow.sql`)

### 2.1 `public.sbc_membership_pricing`
- **RLS `SELECT` visiteur :** Garantir explicitement la politique de lecture publique pour les rôles `anon` et `authenticated` (`FOR SELECT TO anon, authenticated USING (true)`).

### 2.2 `public.membership_payments`
Ajout des colonnes suivantes :
- `fba_verification_status text NOT NULL DEFAULT 'not_applicable' CHECK (fba_verification_status IN ('not_applicable', 'verified', 'unverified_pending_review', 'rejected_supplement_due'))`
- `fba_waiver_accepted boolean NOT NULL DEFAULT false`
- `fba_waiver_accepted_at timestamptz NULL`
- `supplement_amount numeric(10,2) NOT NULL DEFAULT 0.00`

Index recommandé :
- `idx_membership_payments_fba_status ON membership_payments(year, fba_verification_status)` pour le filtrage/compteur admin.

### 2.3 `public.gdpr_consent_logs`
Lorsqu'un membre valide la case à cocher de décharge FBA (`fba_waiver_accepted = true`), insertion d'une trace d'audit :
- `member_id`: `user.id`
- `consent_type`: `'fba_waiver'`
- `granted`: `true`
- `source`: `'membership_payment'`

### 2.4 Sécurité RLS
- Les opérations d'administration (`rejectFbaLicenseAndClaimSupplement`, `validateMembershipPayment`) sont protégées côté serveur par `assertAdmin(supabase)`.
- La policy `UPDATE` membre sur `membership_payments` reste restreinte à `user_id = auth.uid() AND status = 'pending'` avec `WITH CHECK` interdisant l'auto-validation (`status = 'paid'`, `validated_by`, `validated_at`).

---

## 3. Architecture Applicative & Découpage Modulaire (< 200 lignes / nouveau fichier)

### 3.1 Validation Zod (`src/modules/payments/schemas/membership.schema.ts`)
- `submitMembershipChoiceSchema` : valide `user_id` (UUID), `year`, `formula` (`'with_fba' | 'without_fba' | 'special'`), `special_rate_id`, `license_number`, `includes_belgian_championship`, `fba_waiver_accepted` (obligatoirement `true` si `formula === 'without_fba'`).
- `rejectFbaSupplementSchema` : valide `paymentId` (UUID).

### 3.2 Recherche & Vérification FBA (`src/modules/members/fba-sync.ts` + `src/modules/members/fba-verify.ts`)
- Dans `fetchAllFbaMembers()` : augmenter `posts_num` (ex. `500`) et ajouter un timeout court (`AbortSignal.timeout(4500)`) pour éviter de bloquer l'inscription si `fba-rc.be` est lent ou indisponible.
- Nouveau helper `verifyFbaLicenseCandidate({ licenseNumber, firstName, lastName })` dans `fba-verify.ts` :
  1. Match exact sur le numéro de licence normalisé (insensible à la casse/espaces/tirets superflus).
  2. À défaut, match par `Prénom + Nom` via `matchFbaMember()`.
  3. Retourne `{ status: 'verified' | 'unverified_pending_review', matchedMember?: FbaScrapedMember }`.

### 3.3 Vitrine Publique (`/adhesion` et `/`)
1. **Page publique `/adhesion` (`src/app/adhesion/page.tsx`)** :
   - Server Component lisant `getClubMembershipPricing()`.
   - Affiche la grille tarifaire complète via `PublicPricingGrid.tsx` (< 200 lignes) : Cotisation + Assurance FBA, Cotisation Seule / Sans FBA (avec mention licence valide requise), supplément Championnat de Belgique, tarifs spéciaux sur-mesure et bannière de réduction saisonnière si active.
   - Affiche l'explication claire de la règle d'assurance FBA (`FbaRuleExplainer.tsx`, < 200 lignes).
   - Bouton CTA principal **« Rejoindre le club / S'inscrire »** → `/dashboard?mode=signup&type=member`.
2. **Accueil (`src/app/page.tsx` + `src/modules/payments/components/MembershipPromoBanner.tsx`)** :
   - Encart dédié **« Devenir membre du Seraing Buggy Club »** affichant l'aperçu du tarif annuel, l'accès piste et les deux CTA :
     - **« Voir les tarifs & avantages »** (`/adhesion`)
     - **« S'inscrire maintenant »** (`/dashboard?mode=signup&type=member`)

### 3.4 Pont Inscription → Paiement
- **`AuthForm.tsx`** : lit `?mode=signup` et `?type=member|visitor` via `useSearchParams()` (enveloppé dans `<Suspense>`) pour pré-ouvrir l'onglet inscription en mode `Adhérent SBC`.
- **`src/app/dashboard/page.tsx`** : au chargement du cockpit d'un membre connecté dont `payment_status === 'pending'`, vérifie s'il possède déjà un enregistrement dans `membership_payments` pour l'année en cours :
  - Si aucun enregistrement n'existe (premier accès post-inscription), ouvre automatiquement `MembershipPaymentModal`.
  - Si un enregistrement existe avec `fba_verification_status === 'rejected_supplement_due'`, affiche une bannière dédiée **« Licence FBA non validée par le comité : complément d'assurance de X € requis »** avec bouton ouvrant la modale en mode régularisation.

### 3.5 Modale de Paiement & Décharge (`MembershipPaymentModal.tsx` + sous-composants)
- **`FbaWithoutSection.tsx` (< 200 lignes)** :
  - Champ obligatoire `license_number`.
  - Case à cocher légale obligatoire :
    > *« Je certifie disposer d'une licence et assurance FBA valide pour la saison en cours. Je renonce en connaissance de cause à souscrire l'assurance via le Seraing Buggy Club et reconnais qu'en cas de fausse déclaration ou de licence invalide, la responsabilité du club ne pourra en aucun cas être engagée. »*
  - Retour visuel non bloquant après soumission :
    - `verified` : badge de confirmation licence trouvée.
    - `unverified_pending_review` : avertissement clair (*« Licence non trouvée automatiquement : votre dossier sera vérifié par le comité »*).
- **Mode Régularisation (`rejected_supplement_due`)** :
  - Affiche uniquement le montant du complément (`supplement_amount`, ex. `10.00 €`).
  - Génère les coordonnées bancaires + QR Code EPC SEPA pour ce montant exact (`${communication} Complement FBA`).

### 3.6 Contrôle & Régularisation Comité (`TreasuryTab.tsx` + `src/modules/payments/actions.ts`)
- **Alertes comité :**
  - Compteur dédié en tête du grand livre / badge d'alerte sur chaque ligne dont `fba_verification_status === 'unverified_pending_review'`.
- **Action `rejectFbaLicenseAndClaimSupplement(paymentId)` :**
  - Vérifie `assertAdmin(supabase)` et valide `paymentId` via Zod.
  - Calcule le différentiel d'assurance depuis `getClubMembershipPricing(payment.year)` : `supplement = Math.max(0, pricing.price_with_fba - pricing.price_without_fba)`.
  - Met à jour `membership_payments` :
    - `fba_verification_status = 'rejected_supplement_due'`
    - `supplement_amount = supplement`
    - `status = 'pending'`
  - Met à jour `sbc_members` : `payment_status = 'pending'`.
  - Revalide `/admin` et `/dashboard`.
- **Validation finale (`validateMembershipPayment`) :**
  - Lorsqu'un paiement en `rejected_supplement_due` est validé par le trésorier après réception du complément, `supplement_amount` est inclus dans l'écriture comptable (`accounting_transactions`) si le paiement initial avait déjà été encaissé, ou le montant total est régularisé proprement selon l'état du paiement.

---

## 4. Règles UI & Qualité
- **Zero Unicode Emoji** dans `src/` : icônes vectorielles `lucide-react` uniquement.
- **Validation Zod** sur toutes les entrées des Server Actions modifiées/créées.
- **Documentation** : mise à jour de `docs/DATABASE_SCHEMA.md` après création de `supabase/migration_membership_public_flow.sql`.
