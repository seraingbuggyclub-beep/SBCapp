# Spécification d'Architecture : Cloisonnement des Rôles, Paiements & Validation Humaine

**Projet :** Seraing Buggy Club (SBC App)  
**Date :** 2026-12-11  
**Statut :** Brouillon mis à jour pour validation humaine (aucun code applicatif ni SQL modifié)

---

## 1. Matrice des Rôles (`sbc_members.role` / `public.sbc_role`)

L'architecture s'appuie directement sur les valeurs existantes de l'enum `public.sbc_role` : `member`, `daily_member`, `visitor`, `referent`, `admin`.

| Rôle (`sbc_members.role`) | Inscription & Statut initial | Validation humaine requise | Code Cadenas (`get_club_lock_code`) | Courses (`/events`) | Check-in Piste (`/check-in`) | QR Code & Buvette Self-Service |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **`member`** *(Membre inscrit annuel)* | Formulaire complet + ROI + Assurance FBA. `payment_status = 'pending'`. | Validation cotisation par admin/trésorier (`validateMembershipPayment` -> `payment_status = 'paid'`, `buvette_status = 'active'`). | **OUI** (si `paid`) | **OUI** (si `paid`) | **OUI** (si `paid`, soumis à la règle jour de course) | **OUI** (si `paid`). Découvert / ardoise autorisé (plafond standard). |
| **`daily_member`** *(One Day — pilote externe ponctuel, ex. CB)* | Formulaire minimal pilote + ROI + FBA. `payment_status = 'pending'`, `buvette_status = 'pending'` (zéro auto-validation). | Validation admin du compte / paiement course (`EventRegistrationsDrawer`) et/ou activation buvette (`buvette_status = 'active'`). | **NON** (bloqué SQL + masqué UI) | **OUI** (inscription + paiement course) | **UNIQUEMENT jour de course** si inscrit à l'événement du jour (sinon **NON**) | **OUI** (si `buvette_status = 'active'`). **Zéro découvert** (solde positif requis, sauf autorisation manuelle au POS). |
| **`visitor`** *(Visiteur — accompagnant / buvette uniquement)* | Formulaire minimal (identité, email, mot de passe, RGPD), **sans** ROI piste ni Assurance FBA. `payment_status = 'pending'`, `buvette_status = 'pending'`. | Validation humaine admin du compte et/ou de sa première recharge (`buvette_status = 'active'`). | **NON** (bloqué SQL + masqué UI) | **NON** (bloqué RLS + masqué UI) | **NON** (bloqué RLS + masqué UI) | **OUI** (si `buvette_status = 'active'`). **Zéro découvert** (solde positif requis, sauf autorisation manuelle au POS). |
| **`referent` & `admin`** | Rôles existants gérés en backoffice. | — | **OUI** | **OUI** | **OUI** | **OUI** (tous droits + POS selon `referent_permissions`). |

---

## 2. Règles Transversales

### 2.1. Règle piste les jours de course
- **Hors jour de course :** les membres annuels validés (`role = 'member'` et `payment_status = 'paid'`, plus `admin`/`referent`) peuvent s'enregistrer sur site (`/check-in` et `sbc_presence`).
- **Les jours de course / manche club :** dès qu'un événement actif (`status = 'open'`) de type course (`event_type IN ('sbc_race', 'belgian_championship')`) a lieu à la date du jour (`event_date = CURRENT_DATE`), l'accès piste (`INSERT` sur `sbc_presence` et UI `/check-in`) est **strictement réservé aux pilotes inscrits à cet événement du jour** (dans `sbc_event_registrations`), ainsi qu'aux `admin` et `referent`.
- Un `daily_member` inscrit à la course du jour est donc autorisé à pointer sa présence ce jour-là uniquement ; un `member` non inscrit à la course du jour est bloqué.

### 2.2. Passage en Membre Annuel (`daily_member` / `visitor` -> `member`)
- Un utilisateur `daily_member` ou `visitor` dispose d'un bouton *« Devenir Membre Annuel »*.
- Il complète les champs pilotes manquants (adresse, téléphone, date de naissance, transpondeur) et accepte le ROI + Assurance FBA, puis soumet sa demande de cotisation (`membership_payments` en `'pending'`).
- **Verrou humain :** son `role` reste inchangé (`daily_member` ou `visitor`) tant que le paiement n'est pas validé. Le basculement vers `role = 'member'`, `payment_status = 'paid'` et `buvette_status = 'active'` intervient **exclusivement** dans `validateMembershipPayment()`.

### 2.3. QR Code & Buvette
- Le QR Code (`sbc:member:<uuid>`) reste utilisable au POS et en affichage pour `member` (`payment_status = 'paid'`) ainsi que pour `daily_member` et `visitor` (`buvette_status = 'active'`).
- En self-service (`/buvette/self-service`), `daily_member` et `visitor` sont soumis au **zéro découvert** (`wallet_balance >= total_commande`). Seul le terminal POS (`pos-actions.ts`) manié par un `admin` ou `referent` habilité peut accorder une ardoise (`TAB`) manuelle.

### 2.4. Nettoyage Legacy
- Suppression complète de `verifyAndUnlockAccess` (`src/modules/payments/actions.ts`) et du composant `CadenasLock.tsx`.

---

## 3. Schéma DB & Migrations SQL (`supabase/migrations/`)

Une migration versionnée (ex. `supabase/migrations/20261211_auth_profiles_validation.sql`) appliquera :

### 3.1. Colonnes & Assainissement des données sur `sbc_members`
```sql
-- 1. Ajout du statut d'activation buvette pour visitor & daily_member
ALTER TABLE public.sbc_members
  ADD COLUMN IF NOT EXISTS buvette_status text NOT NULL DEFAULT 'pending'
  CHECK (buvette_status IN ('pending', 'active', 'suspended'));

-- 2. Rétrocompatibilité des membres annuels déjà payés
UPDATE public.sbc_members
SET buvette_status = 'active'
WHERE role::text IN ('member', 'referent', 'admin')
  AND payment_status = 'paid';

-- 3. Révocation de l'auto-validation 'paid' sur les comptes visitor / daily_member sans cotisation payée
UPDATE public.sbc_members m
SET payment_status = 'pending'
WHERE m.role::text IN ('visitor', 'daily_member')
  AND m.payment_status = 'paid'
  AND NOT EXISTS (
    SELECT 1 FROM public.membership_payments mp
    WHERE mp.user_id = m.id
      AND mp.status = 'paid'
      AND mp.year = EXTRACT(YEAR FROM CURRENT_DATE)::integer
  );
```

### 3.2. Table `public.sbc_event_registrations`
Ajout du suivi de paiement et de validation humaine sur les inscriptions courses :
```sql
ALTER TABLE public.sbc_event_registrations
  ADD COLUMN IF NOT EXISTS amount_due numeric(10, 2) NOT NULL DEFAULT 0.00,
  ADD COLUMN IF NOT EXISTS payment_status text NOT NULL DEFAULT 'pending'
    CHECK (payment_status IN ('pending', 'paid', 'cancelled')),
  ADD COLUMN IF NOT EXISTS payment_method text
    CHECK (payment_method IN ('virement', 'cash', 'autre')),
  ADD COLUMN IF NOT EXISTS validated_by uuid REFERENCES public.sbc_members(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS validated_at timestamptz;
```

### 3.3. Trigger de protection `public.sbc_protect_sensitive_member_columns()`
- **Si `auth.uid() IS NULL OR public.is_sbc_admin()` :** autorisé (RPC `SECURITY DEFINER` et admins).
- **Sur `INSERT` (non-admin) :**
  - Si `NEW.role::text NOT IN ('member', 'daily_member', 'visitor')` -> `RAISE EXCEPTION` (interdit `'admin'`, `'referent'`).
  - **Forcer côté DB :**
    - `NEW.payment_status := 'pending';`
    - `NEW.buvette_status := 'pending';`
    - `NEW.wallet_balance := 0.00;`
    - `NEW.tab_balance := 0.00;`
    - `NEW.permissions := NULL;`
- **Sur `UPDATE` (non-admin) :**
  - Bloquer (`RAISE EXCEPTION`) toute modification de : `role`, `permissions`, `referent_permissions`, `payment_status`, `buvette_status`, `wallet_balance`, `tab_balance`.

### 3.4. Politiques RLS & Fonctions RPC
1. **`public.get_club_lock_code()` (`SECURITY DEFINER`) :**
   - Autorise uniquement `m.role::text IN ('admin', 'referent')` OU (`m.role::text = 'member' AND m.payment_status = 'paid'`).
   - Renvoie `NULL` pour `daily_member` et `visitor`.

2. **`public.sbc_presence` (Policy `INSERT`) :**
   - Vérifie `auth.uid() = member_id` et selon le jour :
     - Si un événement course (`event_type IN ('sbc_race', 'belgian_championship')`, `status = 'open'`) existe à `event_date = CURRENT_DATE` : autorise uniquement `role IN ('admin', 'referent')` OU un pilote (`role IN ('member', 'daily_member')`) inscrit dans `sbc_event_registrations` pour cet événement du jour (avec `payment_status != 'cancelled'`).
     - Sinon (hors jour de course) : autorise uniquement `role IN ('admin', 'referent')` OU (`role = 'member' AND payment_status = 'paid'`).

3. **`public.sbc_event_registrations` (Policies `INSERT` & `UPDATE`) :**
   - `INSERT` : autorise `auth.uid() = member_id` si `sbc_members.role::text IN ('member', 'daily_member', 'referent', 'admin')` (et si `role = 'member'`, exige `payment_status = 'paid'` ou permet l'inscription selon besoin ; **refuse formellement `role = 'visitor'`**).
   - `UPDATE` (pilote) : uniquement si `auth.uid() = member_id AND payment_status = 'pending'`, avec `WITH CHECK (payment_status = 'pending' AND validated_by IS NULL AND validated_at IS NULL)`.

4. **RPC atomique Buvette `public.submit_bar_self_service_order(p_items jsonb)` (`SECURITY DEFINER`) :**
   - Vérifie `auth.uid()` non nul, verrouille la ligne `sbc_members` (`FOR UPDATE`).
   - Vérifie l'éligibilité : `role IN ('admin', 'referent')` OR (`role = 'member' AND payment_status = 'paid'`) OR (`role IN ('daily_member', 'visitor') AND buvette_status = 'active'`).
   - Recalcule le total depuis `bar_items` (`FOR UPDATE`), vérifie les stocks.
   - **Zéro découvert :** si `role::text IN ('daily_member', 'visitor')` et `wallet_balance < v_total` -> `RAISE EXCEPTION`.
   - Débite `wallet_balance`, crée `bar_orders`, `bar_order_items`, `bar_stock_movements` (`SALE_SELF`) et décrémente `bar_items.stock_quantity` de façon atomique.

---

## 4. Architecture des Fichiers & Découpage Modulaire

Contrainte stricte : **150–200 lignes max par fichier** et **validation Zod systématique**.

* **Types & Schémas Zod :**
  * `src/types/models.ts` : ajout `BuvetteStatus = 'pending' | 'active' | 'suspended'`, champs `buvette_status` et paiement course.
  * `src/modules/members/schemas/auth.schema.ts` *(nouveau, ~90 lignes)* : schémas discriminés par `role` (`member`, `daily_member`, `visitor`) + `upgradeToMemberSchema`.
  * `src/modules/events/schemas/registration.schema.ts` *(nouveau, ~60 lignes)* : validation inscription & validation admin.
  * `src/modules/buvette/schemas/self-service.schema.ts` *(nouveau, ~40 lignes)* : validation panier self-service.
* **Inscription, Passerelle & Suppression Legacy :**
  * `src/modules/members/components/AuthForm.tsx` (< 180 lignes) + `SignUpFields.tsx` *(nouveau, ~150 lignes)* : 3 onglets (`Membre Annuel`, `One Day`, `Visiteur Buvette`).
  * `src/modules/members/actions.ts` (< 180 lignes) : `createMemberProfile` passe `role` (`member` | `daily_member` | `visitor`) avec `payment_status: 'pending'` et `buvette_status: 'pending'` systématiques ; ajout `submitUpgradeToAnnual`.
  * `src/modules/members/components/UpgradeToAnnualModal.tsx` *(nouveau, ~160 lignes)*.
  * `src/modules/payments/actions.ts` : suppression `verifyAndUnlockAccess` ; dans `validateMembershipPayment()`, bascule `role: 'member'`, `payment_status: 'paid'`, `buvette_status: 'active'`.
  * Suppression de `src/modules/payments/components/CadenasLock.tsx`.
* **Cloisonnement UI & Buvette :**
  * `src/lib/auth/profile-access.ts` *(nouveau, ~80 lignes)* : `canAccessLockCode`, `canAccessEvents`, `canAccessCheckIn`, `canOrderSelfService`, `canUpgradeToAnnual`.
  * `src/modules/buvette/components/VisitorBuvetteHome.tsx` *(nouveau, ~120 lignes)* : accueil épuré pour `visitor` (QR Code buvette, solde, lien self-service, bouton *« Devenir Membre Annuel »*).
  * `src/app/dashboard/page.tsx`, `src/app/check-in/page.tsx`, `src/app/events/page.tsx` : filtrage des vues et règles jour de course.
  * `src/modules/members/utils/qrcode.ts` & `PilotPassCard.tsx` : prise en charge du badge QR actif pour `buvette_status === 'active'` (`visitor` / `daily_member`) sans afficher « Cotisation annuelle en ordre ».
  * `src/modules/buvette/actions/self-service-actions.ts` & `BarSelfServiceView.tsx` : appel RPC `submit_bar_self_service_order` + blocage UI du découvert pour `daily_member` et `visitor`.
* **Validation Admin :**
  * `src/modules/events/actions.ts` : calcul serveur de `amount_due` + `validateEventRegistrationPayment()` (avec ligne `accounting_transactions`).
  * `src/modules/events/components/EventRegistrationsDrawer.tsx` : badges statut + boutons validation Virement/Cash.
  * `src/modules/admin/actions.ts` & `MembersManagementTab.tsx` : `updateBuvetteStatus()`, filtres par rôle et action rapide de validation buvette.

---

## 5. Plan d'Implémentation par Lots

1. **Lot 1 — DB, Triggers, RLS & RPC :** Migration SQL versionnée (`sbc_members`, `sbc_event_registrations`, `sbc_protect_sensitive_member_columns`, `get_club_lock_code`, `sbc_presence` jour de course, `sbc_event_registrations`, RPC `submit_bar_self_service_order`) + mise à jour `database.types.ts` et `models.ts`.
2. **Lot 2 — Inscription, Zod & Passerelle :** `auth.schema.ts`, `SignUpFields.tsx`, `AuthForm.tsx` (3 rôles), `createMemberProfile`, suppression `CadenasLock` / `verifyAndUnlockAccess`, `UpgradeToAnnualModal` et mise à jour `validateMembershipPayment`.
3. **Lot 3 — Cloisonnement UI & Self-Service Buvette :** `profile-access.ts`, `VisitorBuvetteHome.tsx`, cloisonnement `/dashboard`, `/check-in` (règle jour de course), `/events`, QR Code buvette, branchement RPC `submit_bar_self_service_order` et zéro découvert.
4. **Lot 4 — Backoffice Admin :** Validation paiement courses dans `EventRegistrationsDrawer`, validation `buvette_status` dans `MembersManagementTab`.
