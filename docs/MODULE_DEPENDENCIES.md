# Cartographie des Liaisons Inter-Modules — SBCapp

> **Audit en lecture seule réalisé le 2026-12-24** sur l'ensemble du dépôt (`src/`, `supabase/*.sql`, `docs/`).  
> **Complément de :** [`docs/DATABASE_SCHEMA.md`](./DATABASE_SCHEMA.md) (schéma, rôles, RLS et historique des migrations).  
> **Architecture d'exposition :** aucune route API REST (`src/app/api/**` inexistant). Tous les flux passent par des **Server Actions** Next.js, des requêtes client Supabase soumises à RLS et des **RPC PostgreSQL**.

---

## 1. Vue d'ensemble des dépendances

```mermaid
flowchart LR
  subgraph Shell["App Shell & Routes (src/app)"]
    Routes["Pages publiques, pilote, buvette, admin"]
    AuthCore["AuthContext + middleware + assert-role"]
  end

  subgraph Identity["Identite & Admin"]
    Members["members (Profil, Pass QR, FBA)"]
    Admin["admin (Roles, Cadenas, Blacklist, Cles)"]
    GDPR["gdpr (Consentements, Export, Suppression)"]
    ASBL["asbl (AG, Resolutions, PV)"]
  end

  subgraph Finance["Commerce & Tresorerie"]
    Buvette["buvette (POS, Self-service, Stock, Catalogue)"]
    Payments["payments (Cotisations, Tarifs, N+1, SEPA)"]
    Accounting["accounting (Grand Livre, Bilans)"]
    Work["work-sessions (Travaux & Benevoles)"]
  end

  subgraph Field["Terrain & Communaute"]
    Events["events (Courses & Inscriptions)"]
    Tracks["tracks (Pistes, Fermetures, Meteo)"]
    Presence["presence (Check-in GPS, Zone)"]
    Attendance["attendance (Registre FBA)"]
    Announce["announcements (Pit-Lane)"]
    Feedback["feedback (Bug, Incident, Idees)"]
  end

  Routes --> AuthCore
  AuthCore --> Admin
  Members --> Admin
  Members --> GDPR
  Payments --> Members
  Payments --> Accounting
  Payments --> GDPR
  Buvette --> Members
  Buvette --> Payments
  Buvette --> Admin
  Buvette --> GDPR
  Buvette --> Accounting
  Work --> Buvette
  Work --> Accounting
  Work --> Admin
  Events --> Accounting
  Events --> Buvette
  Events --> Work
  Events --> Admin
  Attendance --> Tracks
  Presence --> Attendance
  Presence -. "RLS jour de course" .-> Events
  Admin --> Tracks
  Admin --> Announce
  Admin --> Members
  Admin --> Payments
  Announce --> Admin
  Feedback --> Admin
  Accounting --> Admin
  Tracks --> Admin
```

---

## 2. Inventaire synthétique du socle SQL (`supabase/*.sql` — 35 fichiers)

- **Vues SQL :** aucune.
- **Tables (30, toutes avec RLS activé) :**
  `sbc_club_config`, `sbc_members`, `sbc_presence`, `sbc_events`, `sbc_event_registrations`, `sbc_announcements`, `tracks`, `sbc_membership_pricing`, `membership_payments`, `bar_categories`, `bar_items`, `bar_sessions`, `bar_orders`, `bar_order_items`, `bar_stock_movements`, `bar_account_movements` *(Lot 1)*, `accounting_transactions`, `fba_attendances`, `gdpr_processing_register`, `email_logs`, `gdpr_consent_logs`, `sbc_asbl_general_assemblies`, `sbc_asbl_ag_resolutions`, `sbc_asbl_ag_signatures`, `blacklist`, `member_assigned_keys`, `sbc_feedbacks`, `sbc_feedback_votes`, `work_sessions`, `work_session_volunteers`.
- **Enums :** `public.sbc_role` *(altéré mais jamais créé dans les `.sql`)*, `feedback_type`, `feedback_status`, `feedback_severity`.
- **Storage :** bucket public `bar-images` (`migration_bar_storage.sql`, restreint à JPEG/PNG/WebP par `migration_lot1_buvette_security.sql`).
- **Tâches cron (`pg_cron`) :**
  - `sbc-daily-reset-midnight` (`5 23 * * *` UTC → `sbc_reset_daily_presences()`).
  - `sbc-monthly-fba-sync` (`0 4 1 * *` UTC → `/api/cron/fba-sync`).
  - `sbc-annual-season-rollover` (`5 23 31 12 *` UTC = 01/01 `00:05` `Europe/Brussels` → `sbc_rollover_membership_season()`, `migration_season_rollover.sql`, bascule uniquement les `member` non payés en `visitor` sans toucher à la buvette, aux `referent` ni aux `admin`, journalisée dans `membership_season_rollover_logs`).
- **Module bascule saisonnière (`src/modules/members/utils/membership-season.ts`, `src/modules/admin/season-actions.ts`) :**
  - `resolveMemberSeasonStatus()` : source de vérité annuelle basée sur `membership_payments` (`En ordre (YYYY)`, `Expiré (YYYY-1)`, `Tampon (YYYY-1)`, `À régulariser (YYYY)`).
  - `getReferentSeasonConfirmations()`, `confirmReferentForSeason()`, `revokeReferentToVisitor()` (table `membership_referent_confirmations`, e-mail modèle `referent_season_confirmation` via `EmailPreviewModal`).
  - Composants admin dédiés : `SeasonAlertsBanner.tsx` (rappel admins non payés & référents en tampon), `ReferentSeasonActions.tsx`.
- **Refonte Finances / Achats (`/admin/achats`, `/admin/comptabilite`) :**
  - Stockage justificatifs privé : `src/lib/storage/receipts-storage.ts` (`local` sur `/data/sbc-receipts` prêt pour `r2`) + routes API authentifiées `POST /api/accounting/receipts` et `GET /api/accounting/receipts/[...key]`.
  - Module Achats : `purchase-schema.ts`, `purchase-actions.ts`, `ClubInvoiceInfoCard.tsx`, `PurchaseForm.tsx`, `PurchasesList.tsx` (justificatif obligatoire, validation auto admin, validation manuelle référent, avances à rembourser).
  - Report à nouveau automatique : `getResolvedOpeningBalances(year)` dans `opening-actions.ts` (`Y-1` → `Y`).
  - Onglets `/admin/comptabilite` : `Livres` (Grand Livre + Livre de caisse regroupés), `Caisses`, `À encaisser` (cotisations en attente + `BuvetteTabsDueSection.tsx`).
- **RPC PostgreSQL (15 fonctions, dont 3 fonctions trigger) :**
  `sbc_reset_daily_presences`, `is_sbc_admin`, `sbc_protect_sensitive_member_columns` (trigger, *Lot 5 : protège `referent_contract_*` et `membership_choice`*), `sign_referent_contract` *(Lot 5, `SECURITY DEFINER`)*, `validate_membership_payment_atomic` *(Lot 6, règle N+1 + idempotence `entry_key`)*, `validate_event_registration_atomic` *(Lot 6)*, `close_bar_session_atomic` *(Lot 6, exclut `AJUSTEMENT`/`REPRISE_SOLDE`)*, `get_club_lock_code`, `get_public_track_presence` *(Lot 5 : `license_number` retiré)*, `unsubscribe_by_token`, `submit_bar_self_service_order`, `create_bar_pos_order` *(Lot 1, transactionnelle)*, `handle_new_user` (trigger), `check_blacklist_status`, `update_feedback_votes_count` (trigger). *(`sbc_verify_lock_code` supprimée Lot 5.)*
- **Triggers (3) :**
  - `trg_sbc_protect_sensitive_member_columns` sur `public.sbc_members` (`BEFORE INSERT OR UPDATE`).
  - `on_auth_user_created` sur `auth.users` (`AFTER INSERT`).
  - `trigger_update_feedback_votes_count` sur `public.sbc_feedback_votes` (`AFTER INSERT OR DELETE`).

> Détail des règles RLS transversales : voir [`docs/DATABASE_SCHEMA.md`](./DATABASE_SCHEMA.md).

---

## 3. Cartographie détaillée par module

### 3.1. Caisse / Buvette, Self-Service, Stock & Catalogue (`src/modules/buvette/`)

1. **Rôle :** Gère la caisse physique (POS), la commande autonome (self-service), le catalogue/tarifs articles, les visuels, les stocks/inventaires, les soldes membres (`wallet_balance` / `tab_balance`) et la clôture de session (rapport Z).
2. **Dépendances entrantes :**
   - Routes `/buvette`, `/buvette/self-service`, `/admin/buvette`, `/dashboard` (`BarRechargeModal`, `VisitorBuvetteHome`).
   - `work-sessions` : importe `BarQrScannerModal` et écrit directement dans `bar_items` et `bar_stock_movements` lors de `redeemVolunteerItem()`.
   - `events` : met à jour indirectement `sbc_members.buvette_status = 'active'` via `validateEventRegistrationPayment()`.
   - `payments` : met à jour `sbc_members.buvette_status = 'active'` via `validateMembershipPayment()`.
   - `admin` : modifie `sbc_members.buvette_status` via `updateMemberBuvetteStatus()`.
   - `gdpr` : lit `bar_orders` et `bar_order_items` dans `exportMemberData()` *(bug : filtre sur `member_id` au lieu de `buyer_id`)*.
3. **Dépendances sortantes :**
   - `members` : `extractMemberIdFromQr` (`BarQrScannerModal`), `getProfileAccess` (`BarSelfServiceView`), `MemberQrCodeCard` (`VisitorBuvetteHome`).
   - `payments` : `generateSepaQrPayload`, `SBC_BANK_DETAILS` (`BarRechargeModal`).
   - `admin` : `isSuperAdmin` (`account-actions.ts`).
   - `gdpr` : `MemberPrivacyCenter` (`VisitorBuvetteHome`).
   - `accounting` (DB implicite) : `closeBarSession()` insère les recettes `RECETTE / BUVETTE` dans `accounting_transactions` (`source_type = 'BAR_SESSION'`).
   - Socle : `assertReferentOrAdmin`, `createClient` (server), `formatCurrency`, `ModalPortal`, `types/models`.
4. **Objets partagés :**
   - **Tables :** `bar_categories`, `bar_items` (`selling_price`, `cost_price`, `stock_quantity`, `alert_threshold`, `is_active`, `image_url`), `bar_sessions` (`opening_cash`, `closing_cash_counted`, `closing_cash_expected`, `cash_difference`, `status`), `bar_orders` (`session_id`, `buyer_id`, `seller_id`, `channel`, `total_amount`, `payment_method`, `payment_status`), `bar_order_items`, `bar_stock_movements` (`ENTRY`, `SALE_POS`, `SALE_SELF`, `LOSS`, `ADJUSTMENT`), `bar_account_movements` *(Lot 1 + Lot 4 : `TOP_UP`, `TAB_SETTLEMENT`, `payment_method` étendu à `AJUSTEMENT` / `REPRISE_SOLDE`, colonne `note`)*, `sbc_members` (`wallet_balance`, `tab_balance`, `buvette_status`, `role`, `payment_status`), `accounting_transactions`.
   - **RPC & Storage :** `submit_bar_self_service_order(p_items)` *(agrégation `item_id` Lot 1)*, `create_bar_pos_order(...)` *(Lot 1, transactionnelle)* ; bucket public `bar-images` (JPEG/PNG/WebP uniquement, magic bytes vérifiés).
   - **Server Actions (`src/modules/buvette/actions/`) :** `account-actions.ts` (`getMembersBalancesList`, `topUpMemberWallet`, `settleMemberTab`, `getMemberBarDetails`), `catalogue-actions.ts` (`getBarCatalogue`, `getAllBarItemsWithStats`, `cleanInvalidBarCategories`, `createOrGetBarCategory`, `deleteBarItem`, `upsertBarItem`), `pos-actions.ts` (`createPosOrder`), `self-service-actions.ts` (`submitSelfServiceOrder`, `getMemberSelfServiceData`, alias `createSelfServiceOrder`), `session-actions.ts` (`getActiveBarSession`, `getSessionCashSummary`, `openBarSession`, `closeBarSession`, `getBarSessionHistory`), `stock-actions.ts` (`addBarStockEntry`, `adjustBarInventory`, `getBarShoppingList`), `upload-actions.ts` (`uploadBarItemImage`).
   - **Schéma Zod & Utils :** `schemas/self-service.schema.ts` (`selfServiceOrderSchema`, `selfServiceOrderItemSchema`), `schemas/buvette.schema.ts` *(Lot 1 : `barImageFileSchema`, `createPosOrderSchema`, `memberBalanceAmountSchema`, `closeBarSessionSchema`, `hasValidImageMagicBytes`, `normalizeBarPaymentMethod`)* ; `utils/beverage-branding.ts` (`barItemImageUrlSchema`, `sortBarItems`, `resolveBeverageSvgPath`), `utils/balance.ts` *(Lot 3 : `computeNetBarBalance`, `getBarBalanceStatus`, `formatNetBarBalance`)*.
   - **Composants clés :** `BarPosTerminal` *(découpé : `pos/useBarPosCart.ts`, `pos/BarPosCatalogueGrid.tsx`, `pos/BarPosBuyerSelector.tsx`, `pos/BarPosTicketPanel.tsx`, `pos/BarPosPaymentModals.tsx`)*, `BarPosQuickTopUpModal` *(Lot 4)*, `BarSelfServiceView`, `BarStockManager`, `BarAccountsManager`, `BarAccountsSplitLists` *(Lot 3)*, `BarCashRegisterOpenModal`, `BarCashRegisterCloseModal`, `CashCounterGrid`, `BarQrScannerModal`, `BarRechargeModal`, `VisitorBuvetteHome`, `BarImageUploader`, `BarItemVisual`, `BarProductCard`.
   - **État local :** `localStorage['sbc_bar_cash_prep_draft']`.
   - **Revalidation :** `/admin/buvette`, `/buvette`, `/buvette/self-service`, `/dashboard`, `/admin/comptabilite`.
5. **Risque d'impact :** **Critique.** Désynchronisation `wallet_balance` vs `tab_balance`, ventes sur stock insuffisant ou sans session ouverte (non remontées en compta), double-clôture créant des doublons dans `accounting_transactions`, dépassement de stock en self-service (articles dupliqués dans `p_items`), bypass de la règle zéro découvert au POS (`TAB`), recharges/dépenses achats absentes de la comptabilité.

---

### 3.2. Paiements, Cotisations, Tarifs Adhésion & Préinscriptions N+1 (`src/modules/payments/`)

1. **Rôle :** Administre la grille tarifaire annuelle (y compris les préinscriptions N+1 et promotions), le choix de formule d'adhésion, la décharge/supplément FBA, les QR codes SEPA, le code cadenas côté membre et la validation trésorerie.
2. **Dépendances entrantes :**
   - Routes `/`, `/adhesion`, `/dashboard`.
   - `admin/components/TreasuryTab.tsx` (appelle toute la gestion trésorerie, tarifs et rejet FBA).
   - `buvette/components/BarRechargeModal.tsx` (importe `generateSepaQrPayload` et `SBC_BANK_DETAILS`).
3. **Dépendances sortantes :**
   - `members` : `verifyFbaLicenseCandidate` (`fba-verify.ts`).
   - `admin` : `isSuperAdmin` (importé dans `payments/actions.ts`, inutilisé).
   - `accounting` (DB implicite) : `validateMembershipPayment()` insère et `revertMembershipPayment()` supprime dans `accounting_transactions` (`source_type = 'MEMBERSHIP'`).
   - `gdpr` (DB implicite) : `submitMembershipPaymentChoice()` insère `consent_type = 'fba_waiver'` dans `gdpr_consent_logs`.
   - Socle : `assertAdmin`, `createClient`, `types/models`, `types/database.types`.
4. **Objets partagés :**
   - **Tables :** `sbc_membership_pricing` (`year`, `price_with_fba`, `price_without_fba`, `fba_insurance_fee`, `belgian_championship_fee`, `special_rates`, `pricing_periods`, `discount_*`, `discount_apply_to_fba_club`, `discount_apply_to_without_fba`, `preregistration_enabled`, `preregistration_start_date`, `annual_registrations_open`), `membership_payments` (`user_id`, `year`, `formula`, `primary_member_id`, `amount`, `status`, `fba_verification_status`, `fba_waiver_accepted`, `supplement_amount`, `payment_method`, `validated_by`, `validated_at`), `sbc_members` (`role`, `payment_status`, `buvette_status`, `membership_choice`, `primary_member_id`, `license_number`), `gdpr_consent_logs`, `accounting_transactions`.
   - **RPC :** `get_club_lock_code()`, `search_primary_member_candidates(p_query)`.
   - **Server Actions :** `actions.ts` (`getClubMembershipPricing`, `getActivePublicMembershipPricing`, `updateClubMembershipPricing`, `getMemberMembershipPayment`, `submitMembershipPaymentChoice`, `getTreasuryPaymentsList`, `validateMembershipPayment`, `revertMembershipPayment`, `getMemberClubLockCode`), `fba-supplement-actions.ts` (`rejectFbaLicenseAndClaimSupplement`).
   - **Schémas Zod & Utils :** `schemas/membership.schema.ts` (`membershipFormulaSchema`, `submitMembershipChoiceSchema`, `rejectFbaSupplementSchema`, `pricingPeriodSchema`, `pricingPeriodsArraySchema`, `updatePricingSchema`, `membershipCalculationResultSchema`) ; `utils/pricing.ts` (`resolveActiveSeason`, `resolveActivePeriod`, `resolveEffectiveRates`, `calculateMembershipAmount`, `isFormulaEligibleForDiscount`, `isSeasonalDiscountInRange` — source de vérité unique frontend, serveur et QR SEPA ; bascule stricte toggle+date, assurance FBA séparée, supplément Championnat et tarifs spéciaux jamais remisés) ; `utils/sepa-qr.ts` (`SBC_BANK_DETAILS`, `generateSepaQrPayload`).
   - **Composants clés :** `MembershipPaymentModal`, `FbaWithoutSection`, `FbaRuleExplainer`, `PublicPricingGrid`, `MembershipPromoBanner`, `SupplementDueBanner`.
   - **Revalidation :** `/`, `/dashboard`, `/admin`, `/admin/comptabilite`, `/check-in`.
5. **Risque d'impact :** **Critique.** Toute erreur sur les tarifs ou le statut du paiement impacte simultanément l'accès piste (`/check-in`), le code cadenas, le self-service buvette (`buvette_status`), la bascule de rôle (`visitor`/`daily_member` → `member`) et les recettes en comptabilité. Valider un paiement `N+1` active immédiatement le profil pour l'année `N` ; une double validation crée un doublon comptable.

---

### 3.3. Comptabilité ASBL (`src/modules/accounting/`)

1. **Rôle :** Centralise le grand livre des recettes/dépenses ASBL, les indicateurs annuels caisse/banque, l'export CSV et le rapport financier pour l'Assemblée Générale.
2. **Dépendances entrantes :**
   - Route `/admin/comptabilite`.
   - Écritures DB automatisées depuis `buvette` (`BAR_SESSION`), `payments` (`MEMBERSHIP`), `events` (`EVENT_REGISTRATION`) et `work-sessions` (`MANUAL` / `TRAVAUX_PISTE`).
3. **Dépendances sortantes :**
   - `admin` : `isSuperAdmin` (`actions.ts`).
   - Socle : `assertAdmin`, `CLUB_CONFIG` (`AccountingAgReportModal`), `ModalPortal`, `types/models`.
4. **Objets partagés :**
   - **Tables :** `accounting_transactions` (`date`, `type`, `category`, `payment_method`, `amount`, `source_type`, `source_id`, `author_id`), `sbc_members` (join `author_id` + contrôle rôle).
   - **Server Actions :** `getAccountingLedger`, `getAccountingMetrics`, `createAccountingTransaction`, `updateAccountingTransaction`, `deleteAccountingTransaction`, `generateAccountingExportData`.
   - **Composants :** `AccountingDashboard`, `AccountingLedgerTable`, `AccountingTransactionModal`, `AccountingAgReportModal`.
   - **Revalidation :** `/admin/comptabilite`.
5. **Risque d'impact :** **Élevé.** ~~Divergence avec la contrainte SQL `CHECK` sur `source_type` (`events` tente d'insérer `'EVENT_REGISTRATION'`)~~ *(corrigé Lot 2 dans `migration_lot2_accounting_gdpr.sql` : `'EVENT_REGISTRATION'` et `'COURSE'` ajoutés + index unique partiel)*, soldes calculés sur une seule année civile (non cumulatifs), suppression possible d'écritures liées à d'autres modules sans réversion source, dépôts/retraits comptés en simple entrée, rapport AG omettant `DEPOT_BANQUE`/`RETRAIT_CAISSE`.

---

### 3.4. Membres, Pilotes, Pass QR & Synchronisation FBA (`src/modules/members/`)

1. **Rôle :** Gère l'inscription multi-rôles, l'édition du profil, la passerelle vers membre annuel, la vérification/synchronisation des licences FBA (`fba-rc.be`), le Pass QR et la matrice d'accès applicative.
2. **Dépendances entrantes :**
   - Routes `/`, `/dashboard`, `/check-in`, `/events`.
   - `AppHeader` (`QrCodeModal`), `buvette` (`extractMemberIdFromQr`, `getProfileAccess`, `MemberQrCodeCard`), `payments` (`verifyFbaLicenseCandidate`), `admin/components/MembersManagementTab` (`qrcode.ts`, `fba-sync.ts`, `QrCodeModal`).
3. **Dépendances sortantes :**
   - `admin` : `isSuperAdmin` (`fba-sync.ts`), `checkBlacklistStatus` (`AuthForm.tsx`), `getMyAssignedKeys` (`MemberKeysAndContractWidget.tsx`), `signReferentContract` (`ReferentContractSignatureModal.tsx`).
   - API externe : `POST https://fba-rc.be/fr/leden/?nocache=...` (scraping WordPress JetEngine, `posts_num: 500`, timeout 4.5s).
   - DB implicite : trigger `on_auth_user_created` (`handle_new_user()`) qui alimente `sbc_members` et `gdpr_consent_logs` lors de `supabase.auth.signUp()`.
   - Socle : `createClient`, `qrcode.react`.
4. **Objets partagés :**
   - **Tables :** `sbc_members`, `gdpr_consent_logs`.
   - **Triggers :** `on_auth_user_created` (`auth.users`), `trg_sbc_protect_sensitive_member_columns` (`sbc_members`).
   - **Server Actions :** `actions.ts` (`getCurrentUser`, `getMemberProfile`, `createMemberProfile` *(legacy inutilisé par `AuthForm`)*, `submitUpgradeToAnnual`, `updateMemberProfile`), `fba-sync.ts` (`fetchAllFbaMembers`, `fetchFbaMemberLicense`, `syncMyFbaLicense`, `syncAllMembersFbaLicenses`), `fba-verify.ts` (`verifyFbaLicenseCandidate`).
   - **Schéma Zod & Utils :** `schemas/auth.schema.ts` (`signUpRoleSchema`, `createMemberProfileSchema`, `upgradeToAnnualSchema`) ; `utils/age.ts` (`calculateAge`, `isMinorAge`, `isUnderDigitalConsentAge`) ; `utils/profile-access.ts` (`getProfileAccess`) ; `utils/qrcode.ts` (`getMemberQrPayload`, `extractMemberIdFromQr`, `getMemberQrTheme`).
   - **Composants clés :** `AuthForm`, `SignUpFields`, `MinorGuardianSection`, `ProfileForm`, `ProfileEditForm`, `UpgradeToAnnualModal`, `MemberQrCodeCard`, `QrCodeModal`, `PilotPassCard`, `PilotPassRenewalBox`, `MemberKeysAndContractWidget`, `ReferentContractSignatureModal`, `OfficialDocumentsModal`.
   - **Revalidation :** `/dashboard`, `/`, `/admin`.
5. **Risque d'impact :** **Critique.** Toute modification du format QR (`sbc:member:<uuid>`) casse le scanner buvette et `work-sessions`. Toute divergence entre `getProfileAccess()`, `handle_new_user()` et les policies RLS crée des incohérences d'accès piste/cadenas/buvette. Le scraping FBA peut silencieusement échouer ou diverger entre `fba-sync.ts` et `fba-verify.ts`.

---

### 3.5. Administration, Permissions, Cadenas, Blacklist, Clés & Contrats (`src/modules/admin/`)

1. **Rôle :** Fournit le backoffice central (annuaire membres, rôles/permissions admin et référents, code cadenas, liste noire, clés/contrats référents, simulation de profil, onglets trésorerie et communications).
2. **Dépendances entrantes :**
   - Routes `/admin`, `/admin/layout.tsx`, `/admin/*`.
   - `isSuperAdmin` / `hasPermission` importés par `assert-role.ts`, `AuthContext.tsx`, `accounting`, `announcements`, `buvette`, `events`, `members`, `payments`.
   - `usePermissions` utilisé par `AppSidebar`, `AdminNav`, `admin/layout.tsx`, `/admin/*`, `tracks`, `work-sessions`.
   - `checkBlacklistStatus` appelé par `members/components/AuthForm.tsx`.
   - `keys-actions` / `contract-actions` appelés par `members` (`MemberKeysAndContractWidget`, `ReferentContractSignatureModal`).
   - `SimulationContext` consommé dans `layout.tsx` (racine), `AppHeader`, `/buvette`, `/buvette/self-service`, `/check-in`, `/dashboard`, `/events`, `/admin`.
3. **Dépendances sortantes :**
   - `tracks` : `getTracks` (`referent-actions.ts`).
   - `announcements` : CRUD (`CommunicationsTab.tsx`).
   - `members` : `qrcode.ts`, `fba-sync.ts`, `QrCodeModal` (`MembersManagementTab.tsx`).
   - `payments` : actions de trésorerie, tarifs et rejet FBA (`TreasuryTab.tsx`).
   - Socle : `createClient`, `qrcode.react`.
4. **Objets partagés :**
   - **Tables :** `sbc_members` (`role`, `permissions`, `referent_permissions`, `payment_status`, `buvette_status`, `referent_contract_*`), `sbc_club_config` (`lock_code`, `geofence_*`), `blacklist`, `member_assigned_keys`.
   - **RPC :** `check_blacklist_status(...)`, `is_sbc_admin()`.
   - **Server Actions :** `actions.ts` (`getMembersList`, `updatePaymentStatus`, `getClubConfig`, `updateLockCode`, `updateMemberRoleAndPermissions`), `referent-actions.ts` (`getAvailableTracks`, `updateMemberRoleAndPermissions` *(nom dupliqué !)*, `canUserManageTrack`), `blacklist-actions.ts`, `buvette-status-actions.ts` (`updateMemberBuvetteStatus`), `contract-actions.ts`, `keys-actions.ts`.
   - **Config / Contexts / Hooks :** `permissions.ts` (`isSuperAdmin`, `hasPermission`), `permissions.config.ts` (`MODULES_REGISTRY`), `simulation-presets.ts` (`SIMULATION_PRESETS`), `contexts/SimulationContext.tsx` (`sessionStorage['sbc_simulated_profile']`), `hooks/usePermissions.ts`.
   - **Composants clés :** `MembersManagementTab`, `MembersPrintModal` (export PDF A4 `window.print()`, 3 colonnes RGPD `Nom` / `Prénom` / `N° FBA`, exclut visiteurs, non payés et blacklistés), `TreasuryTab`, `TreasuryPricingSection`, `TreasuryFbaAlertBadge`, `TreasuryPreregistrationToggle`, `PermissionsTab`, `PermissionsMatrix`, `ReferentPermissionsModal`, `AccessCodeTab`, `LockCodeWidget`, `BlacklistTab`, `BlacklistReasonSelector`, `MemberKeysManager`, `CommunicationsTab`.
   - **Revalidation :** `/`, `/admin`, `/admin/presences`, `/admin/events`, `/admin/buvette`, `/dashboard`, `/check-in`, `/buvette/self-service`.
5. **Risque d'impact :** **Critique.** Module pivot de sécurité. Deux définitions de `updateMemberRoleAndPermissions` (l'une ne réinitialise pas `referent_permissions`), super-admins codés en dur côté TS (`stefga1@gmail.com`, `elipic1@hotmail.com`) mais pas en SQL (`is_sbc_admin()`), `hasPermission()` fail-open, `SimulationContext` pris en compte de manière hétérogène entre pages, `referent_contract_*` non protégé par le trigger SQL.

---

### 3.6. Auth, Session & Cœur Partagé (`middleware.ts`, `src/lib/*`, `src/contexts/*`, `src/hooks/*`, `src/types/*`)

1. **Rôle :** Assure le rafraîchissement de session SSR, les clients Supabase (browser, server, service-role), le contexte d'authentification client, la vérification de rôles côté serveur et les types partagés.
2. **Dépendances entrantes :** Tous les modules `src/modules/*` et routes `src/app/*`.
3. **Dépendances sortantes :**
   - `admin` : `isSuperAdmin` (`lib/auth/assert-role.ts`, `contexts/AuthContext.tsx`).
   - `announcements` : `getLatestAnnouncementDate` (`hooks/useUnreadBrief.ts`).
   - Table `sbc_members` (R), `supabase.auth.getUser()` / `getSession()` / `onAuthStateChange()`.
4. **Objets partagés :**
   - `src/middleware.ts` (rafraîchit uniquement les cookies, **aucune redirection d'auth**).
   - `src/lib/supabase/{client,server,admin}.ts`.
   - `src/lib/auth/assert-role.ts` (`assertAdmin`, `assertReferentOrAdmin`).
   - `src/lib/belgian-holidays.ts`, `src/lib/utils/formatters.ts`.
   - `src/contexts/AuthContext.tsx` (réexporté par `src/hooks/useAuth.ts`).
   - `src/hooks/useUnreadBrief.ts` (`localStorage['sbc_last_read_brief_date']`, événement DOM `'sbc_brief_read'`).
   - `src/types/{actions,models,feedback.types,database.types}.ts`.
5. **Risque d'impact :** **Critique.** ~~`database.types.ts` est obsolète (10 tables et 3 RPC manquantes, colonnes `permissions`/`referent_permissions` absentes)~~ *(corrigé Lot 2 : 10 tables, 3 RPC et colonnes `permissions`/`referent_permissions` ajoutées)*. `AuthContext` utilise `getSession()` au lieu de `getUser()`. `assertReferentOrAdmin` confond `can_manage_bar` et `can_pos_bar`. Fallback silencieux `'https://placeholder.supabase.co'` si les variables d'environnement manquent.

---

### 3.7. Événements / Courses & Inscriptions (`src/modules/events/`)

1. **Rôle :** Gère le calendrier des courses/événements club, les inscriptions pilotes (catégories & repas), la validation financière par le staff et l'export CSV.
2. **Dépendances entrantes :**
   - Routes `/`, `/events`, `/dashboard`, `/check-in`, `/admin/events`.
   - **Couplage RLS SQL** : la policy `INSERT` sur `sbc_presence` lit `sbc_events` et `sbc_event_registrations` pour appliquer la règle jour de course.
3. **Dépendances sortantes :**
   - `work-sessions` : `getWorkSessions` (`EventsCalendarView.tsx`).
   - `admin` : `isSuperAdmin` (`actions.ts`).
   - `accounting` (DB implicite) : `validateEventRegistrationPayment()` insère dans `accounting_transactions` (`category = 'COURSE'`, `source_type = 'EVENT_REGISTRATION'`).
   - `buvette` (DB implicite) : `validateEventRegistrationPayment()` passe `sbc_members.buvette_status = 'active'`.
   - Socle : `assertAdmin`, `assertReferentOrAdmin`, `getBelgianHolidays`, `useAuth`, `formatters`, `ModalPortal`.
4. **Objets partagés :**
   - **Tables :** `sbc_events`, `sbc_event_registrations` (`event_id`, `member_id`, `selected_categories`, `selected_meals`, `total_paid`, `amount_due`, `payment_status`, `payment_method`, `validated_by`, `validated_at`), `sbc_members`, `accounting_transactions`.
   - **Server Actions :** `actions.ts` (`getActiveEvents`, `getAllEventsAdmin`, `createEventAdmin`, `updateEventAdmin`, `deleteEventAdmin`, `registerForEvent`, `updateEventRegistration`, `getMemberRegistrations`, `getEventRegistrationsAdmin`), `registration-payment-actions.ts` (`validateEventRegistrationPayment`, `cancelEventRegistrationAdmin`).
   - **Schéma Zod & Hook :** `schemas/registration.schema.ts` ; `hooks/useEventRegistration.ts`.
   - **Composants clés :** `EventsCalendarView`, `CalendarGrid`, `EventDetailDrawer`, `EventFormModal`, `EventRegistrationsDrawer`, `AdminEventsTable`, `QuickEventCreateModal`, `CategoryMealFields`.
   - **Revalidation :** `/events`, `/admin/events`, `/admin`, `/dashboard`, `/admin/comptabilite`.
5. **Risque d'impact :** **Élevé.** Tampering potentiel sur les prix (fallback client dans `registerForEvent`, aucune Zod dans `updateEventRegistration`), `source_type: 'EVENT_REGISTRATION'` incompatible avec le CHECK SQL de `accounting_transactions` (`MANUAL | MEMBERSHIP | BAR_SESSION`), absence d'idempotence sur la validation paiement (risque de doublon recette), annulation sans écriture inverse, absence de contrôle `max_participants` / `status = 'open'`.

---

### 3.8. Pistes, Fermetures & Météo (`src/modules/tracks/`)

1. **Rôle :** Gère le CRUD des pistes, leur statut d'ouverture/fermeture/travaux et l'affichage météo en direct du site.
2. **Dépendances entrantes :**
   - Routes `/`, `/dashboard`, `/admin`, `/admin/presences`.
   - `admin/referent-actions.ts` (`getTracks`), `attendance/components/PilotAttendanceWidget.tsx` (`getTracks`).
3. **Dépendances sortantes :**
   - `admin` : `isSuperAdmin` (`actions.ts`), `usePermissions` (`AdminTracksTab.tsx`).
   - API externe : `https://api.open-meteo.com/v1/forecast` (coordonnées GPS `50.599627, 5.529321` codées en dur).
   - Socle : `useAuth`, `ModalPortal`.
4. **Objets partagés :**
   - **Tables :** `tracks` (`id`, `name`, `slug`, `is_open`, `status`, `closure_reason`, `closure_type`, `reopening_at`), `sbc_members` (lecture rôle/permissions). *(Pas de table `track_closures`.)*
   - **Server Actions :** `getTracks`, `createTrack`, `updateTrack`, `deleteTrack`, `updateTrackStatus`.
   - **Composants :** `AdminTracksTab`, `TracksLiveStatus`, `TrackClosureModal`, `TrackEditModal`, `WeatherWidget`.
   - **Revalidation :** `/`, `/admin`, `/dashboard`.
5. **Risque d'impact :** **Moyen.** Désynchronisation entre `is_open` et `status`, aucune liaison avec le check-in (fermer une piste n'empêche pas de pointer), coordonnées GPS dupliquées en 3 endroits, fallback avec de faux UUIDs masquant les erreurs DB, `canEdit = true` par défaut dans `AdminTracksTab`.

---

### 3.9. Check-in GPS / Présence Piste (`src/modules/presence/`)

1. **Rôle :** Permet le check-in/out manuel, par QR ou automatique par géorepérage (150 m) et diffuse en temps réel les pilotes présents sur le site.
2. **Dépendances entrantes :**
   - Routes `/`, `/check-in`, `/events` (`FbaDisclaimer`), `/admin/presences` (`CheckInQrCodeModal`).
   - `src/app/layout.tsx` monte globalement `PresenceZoneProvider` et `AutoCheckInListener`.
3. **Dépendances sortantes :**
   - `attendance` (DB implicite) : `presence/actions.ts` écrit directement dans `fba_attendances` (en contournant `attendance/actions.ts`).
   - Socle : `useAuth`, Supabase Realtime (`postgres_changes` sur `sbc_presence`), `navigator.geolocation`, `localStorage['sbc_checkin_YYYY-MM-DD']`, `qrcode.react`.
4. **Objets partagés :**
   - **Tables & RPC :** `sbc_presence` (`latitude`, `longitude`, `is_active`, `is_public`, `check_in_type`), `fba_attendances` ; RPC `get_public_track_presence()`.
   - **Server Actions :** `checkInMember`, `checkOutMember`, `checkOutByMemberId`, `getPublicActivePresences`, `getMemberActivePresence`.
   - **Context / Hooks / Utils :** `PresenceZoneContext` (`SBC_LAT`, `SBC_LNG`, `GEOFENCE_RADIUS_METERS`), `useAutoCheckIn`, `useCheckInControls`, `utils/geofence.ts` (Zod `gpsCoordsSchema`, `checkInPayloadSchema`), `utils/preferences.ts`.
   - **Composants clés :** `AutoCheckInListener`, `AutoScanBanner`, `CheckInQrCodeModal`, `CheckInToggle`, `FbaDisclaimer`, `PresenceList`, `RadarTelemetryConsole`.
   - **Revalidation :** `/`, `/dashboard`, `/check-in`, `/admin/presences`.
5. **Risque d'impact :** **Élevé.** Double écriture non atomique `sbc_presence` ↔ `fba_attendances` (erreurs avalées), déconnexion auto silencieuse lors d'un seul fix GPS > 150 m (impact assurance FBA), boucle de re-check-in immédiate en mode `auto`, collision de nom (`checkInMember`/`checkOutMember`) avec `attendance/actions.ts`, pas de vérification jour de course dans le code TS (déléguée à la RLS SQL).

---

### 3.10. Registre des Présences FBA (`src/modules/attendance/`)

1. **Rôle :** Maintient le registre légal FBA des présences membres et visiteurs, ses statistiques d'activité et son impression/export réglementaire.
2. **Dépendances entrantes :**
   - Routes `/dashboard` (`PilotAttendanceWidget`), `/admin/presences`.
   - `presence/actions.ts` écrit dans `fba_attendances` ; cron `sbc_reset_daily_presences()` ferme les sessions ouvertes.
   - `gdpr` lit `fba_attendances` dans `exportMemberData()`.
3. **Dépendances sortantes :**
   - `tracks` : `getTracks` (`PilotAttendanceWidget.tsx`).
   - Socle : `assertReferentOrAdmin`, `CLUB_CONFIG` (`AttendanceFbaPrintModal`), `ModalPortal`.
4. **Objets partagés :**
   - **Tables :** `fba_attendances` (`user_id`, `track_id`, `source`, `visitor_name`, `visitor_license`), jointures `sbc_members` et `tracks`.
   - **Server Actions :** `checkInMember`, `checkOutMember`, `getCurrentMemberActiveAttendance`, `registerVisitorAttendance`, `getAttendanceRegister`, `getAttendanceStats`, `generateFbaRegisterExport`.
   - **Composants :** `PilotAttendanceWidget`, `AttendanceRegisterTable`, `AttendanceAnalyticsView`, `AttendanceFbaPrintModal`, `VisitorAttendanceModal`.
   - **Revalidation :** `/dashboard`, `/check-in`, `/admin/presences`.
5. **Risque d'impact :** **Élevé.** Ne met jamais à jour `sbc_presence` (désynchronisation garantie si un pilote passe par `PilotAttendanceWidget`), attribue silencieusement la 1re piste (`tracks[0]`), l'export FBA ignore les filtres actifs, durée moyenne inventée (`90 min`) si aucune donnée, absence de contrôle de rôle sur `registerVisitorAttendance`.

---

### 3.11. Travaux Piste / Bénévoles (`src/modules/work-sessions/`)

1. **Rôle :** Organise les journées travaux, les inscriptions bénévoles, le pointage et la distribution de repas/boissons gratuites avec déstockage buvette et imputation budgétaire.
2. **Dépendances entrantes :**
   - Route `/events?tab=work_sessions` (`WorkSessionPilotSection`).
   - Route `/admin/buvette` (`WorkSessionBarTerminal`).
   - `events/components/EventsCalendarView.tsx` (`getWorkSessions`).
3. **Dépendances sortantes :**
   - `buvette` : importe `BarQrScannerModal` ; modifie directement `bar_items` et `bar_stock_movements` (`type = 'LOSS'`, recherche fragile `%coca%` / `%eau%`).
   - `accounting` (DB implicite) : `closeWorkSessionManually()` insère une dépense `DEPENSE / TRAVAUX_PISTE / ESPECES` (`source_type = 'MANUAL'`) dans `accounting_transactions`.
   - `admin` : `usePermissions` (`WorkSessionPilotSection`).
   - Socle : `assertReferentOrAdmin` (uniquement sur `getWorkSessionDetails`), `useAuth`, `ModalPortal`.
4. **Objets partagés :**
   - **Tables :** `work_sessions`, `work_session_volunteers`, `bar_items`, `bar_stock_movements`, `accounting_transactions`, `sbc_members`.
   - **Server Actions :** `getWorkSessions`, `getWorkSessionDetails`, `createWorkSession`, `registerToWorkSession`, `cancelWorkSessionRegistration`, `checkinVolunteer`, `redeemVolunteerItem`, `closeWorkSessionManually`, `deleteWorkSession`.
   - **Composants :** `WorkSessionPilotSection`, `WorkSessionBarTerminal`, `WorkSessionAdminModal`.
   - **Revalidation :** `/events`, `/admin/buvette`, `/dashboard`, `/admin/comptabilite`.
5. **Risque d'impact :** **Moyen à élevé.** Déduit le coût forfaitaire des repas/softs/eau en `ESPECES` (faussant la caisse physique au lieu d'imputer le stock), coûts unitaires codés en dur (`3.50`, `0.65`, `0.40`), matching article fragile (`%coca%` / `%eau%`), course critique sur `max_participants` et `softs_used`/`meal_redeemed`, suppression d'une session clôturée laissant la dépense orpheline en compta.

---

### 3.12. Annonces / Pit-Lane (`src/modules/announcements/`)

1. **Rôle :** Publie et épingle les brèves officielles du club (infos piste, travaux, briefings, vie du club).
2. **Dépendances entrantes :**
   - Route `/` (`PinnedBriefBanner`), `/pit-lane`, `admin/components/CommunicationsTab.tsx`.
   - `src/hooks/useUnreadBrief.ts` (`getLatestAnnouncementDate`).
3. **Dépendances sortantes :**
   - `admin` : `isSuperAdmin`, `hasPermission` (`actions.ts`).
   - Table `sbc_announcements` (R/W), `sbc_members` (R rôle/permissions).
4. **Objets partagés :**
   - **Tables :** `sbc_announcements`.
   - **Server Actions :** `getAnnouncements`, `getPinnedAnnouncement`, `getLatestAnnouncementDate`, `createAnnouncement`, `updateAnnouncement`, `deleteAnnouncement`, `togglePinAnnouncement`.
   - **Composant :** `PinnedBriefBanner`.
   - **Revalidation :** `/pit-lane`, `/admin`, `/`.
5. **Risque d'impact :** **Faible à moyen.** Fallback silencieux sur 3 fausses annonces si la table est vide ou en erreur ; utilise l'ancien modèle `sbc_members.permissions` (`news`) au lieu de `referent_permissions.can_manage_pit_lane` ; lien `/admin?tab=communications` depuis `/pit-lane` ignoré par `admin/page.tsx`.

---

### 3.13. Feedback, Bugs, Incidents & Idées (`src/modules/feedback/`)

1. **Rôle :** Recueille les signalements de bugs/incidents piste et les boîtes à idées avec modération admin et système de votes.
2. **Dépendances entrantes :**
   - Route `/dashboard` (`FeedbackIdeasWidget`), `/admin` (`AdminFeedbackTab`).
3. **Dépendances sortantes :**
   - `admin` : `isSuperAdmin` (`feedback-actions.ts`).
   - Tables `sbc_feedbacks`, `sbc_feedback_votes`, `sbc_members` ; trigger SQL `trigger_update_feedback_votes_count`.
4. **Objets partagés :**
   - **Tables :** `sbc_feedbacks`, `sbc_feedback_votes`.
   - **Types :** `src/types/feedback.types.ts`.
   - **Server Actions :** `getPublicIdeas`, `getMyAnomalies`, `submitFeedback`, `toggleIdeaVote`, `getAllFeedbacksAdmin`, `updateFeedbackAdminStatus`, `approveIdeaAdmin`, `deleteFeedbackAdmin`.
   - **Revalidation :** `/dashboard`, `/admin`.
5. **Risque d'impact :** **Moyen.** Exposition du nom complet de l'auteur dans la réponse serveur de `getPublicIdeas`, bouton « Approuver » affiché aussi sur les `BUG_APP`/`INCIDENT_TRACK`, `approveIdeaAdmin` écrase `admin_response` par `null`, incohérence de droits référent (lecture autorisée, modification refusée).

---

### 3.14. RGPD, Consentements, Email Shield & Désinscription (`src/modules/gdpr/`)

1. **Rôle :** Gère les consentements opt-in, la désinscription par jeton, l'export/suppression de compte (Art. 17 & 20), le registre des traitements (Art. 30) et la journalisation des campagnes email sécurisées.
2. **Dépendances entrantes :**
   - Routes `/dashboard` (`MemberPrivacyCenter`), `/unsubscribe` (`unsubscribeByToken`), `/admin/rgpd`.
   - `buvette/components/VisitorBuvetteHome.tsx` (`MemberPrivacyCenter`).
   - `members` (`createMemberProfile`, `handle_new_user`, `submitUpgradeToAnnual`) et `payments` (`submitMembershipPaymentChoice`) écrivent dans `gdpr_consent_logs`.
3. **Dépendances sortantes :**
   - Socle : `createClient`, `createAdminClient` (service-role pour `auth.admin.deleteUser()`), `CLUB_CONFIG`.
4. **Objets partagés :**
   - **Tables :** `sbc_members` (`consent_*`, `unsubscribe_token`, `guardian_*`), `gdpr_consent_logs`, `gdpr_processing_register`, `email_logs`, lecture `membership_payments`, `fba_attendances`, `bar_orders`, `bar_order_items`.
   - **RPC :** `unsubscribe_by_token(p_token, p_category)`.
   - **Server Actions :** `updateMemberConsents`, `getMemberConsents`, `unsubscribeByToken`, `exportMemberData`, `requestAccountDeletion`, `getGdprProcessingRegister`, `updateGdprProcessingActivity`, `getConsentsSummaryStats`, `getSecuredEmailAudience`, `sendSecuredAdminEmail`, `getEmailLogs`.
   - **Composants :** `MemberPrivacyCenter`, `ConsentsSummaryStatsView`, `AdminEmailShield`, `GdprRegisterPrintModal`.
   - **Revalidation :** `/dashboard`, `/dashboard/privacy` *(route inexistante)*, `/admin/rgpd`.
5. **Risque d'impact :** **Critique (conformité légale).** Export Art. 20 cassé sur `bar_orders` (`member_id` au lieu de `buyer_id`) et omettant **10 tables** contenant des données personnelles (dont `sbc_presence` GPS et `gdpr_consent_logs`). `sendSecuredAdminEmail` n'envoie aucun vrai email (aucun SDK SMTP/Resend). `unsubscribe_by_token` ne trace pas dans `gdpr_consent_logs`. Suppression Art. 17 laissant potentiellement `signer_name`/`signature_data` dans `sbc_asbl_ag_signatures` et `email`/`nom` dans `blacklist`.

---

### 3.15. Vie ASBL, Assemblées Générales & PV (`src/modules/asbl/`)

1. **Rôle :** Gère le registre des Assemblées Générales (ordinaires/extraordinaires), leurs résolutions/votes, les signatures manuscrites et l'impression du PV légal.
2. **Dépendances entrantes :** Route `/admin/asbl` uniquement.
3. **Dépendances sortantes :** `assertAdmin`, `CLUB_CONFIG` (`AsblAgPvPrintModal`), `ModalPortal`.
4. **Objets partagés :**
   - **Tables :** `sbc_asbl_general_assemblies`, `sbc_asbl_ag_resolutions`, `sbc_asbl_ag_signatures` (`member_id` → `ON DELETE SET NULL`, `signer_name`, `signature_data` base64).
   - **Server Actions :** `getGeneralAssemblies`, `getGeneralAssemblyById`, `saveGeneralAssembly`, `deleteGeneralAssembly`, `addAgSignature`, `deleteAgSignature`, `updateAgStatus`.
   - **Revalidation :** `/admin/asbl`.
5. **Risque d'impact :** **Moyen.** Couplage RGPD (signature PNG et nom conservés après suppression du compte), transitions de statut non verrouillées (retour d'`ARCHIVED` vers `DRAFT`), absence de transaction lors de la sauvegarde des résolutions.

---

### 3.16. App Shell, Routes & PWA (`src/app/**`, `src/components/**`, `src/config/club.ts`)

1. **Rôle :** Assemble la navigation globale, les gardes côté client, le thème/manifest PWA et le câblage des pages Next.js.
2. **Points d'entrée menu (`AppHeader.tsx` — actif ; `AppSidebar.tsx` — inutilisé) :**
   - `/` (Accueil), `/events` (Courses), `/check-in` (Check-in), `/buvette` (`can_pos_bar || can_manage_bar`), `/dashboard` (Espace Pilote), `/pit-lane` (badge `useUnreadBrief`), `/admin` (si admin/référent).
   - Menu backoffice (`AdminNav.tsx`) : `/admin`, `/admin/presences`, `/admin/comptabilite`, `/admin/asbl`, `/admin/buvette`, `/admin/rgpd`, `/admin/events`.
   - **Incohérence :** `AdminNav` est importé mais jamais affiché sur `/admin/buvette`, `/admin/comptabilite`, `/admin/presences` et `/admin/rgpd`.
3. **Accès DB directs hors modules :**
   - `src/app/page.tsx` lit directement `sbc_members` (`select('*')`).
   - `src/app/admin/page.tsx` et `src/app/admin/events/page.tsx` exécutent une re-authentification `supabase.auth.signInWithPassword`.
4. **Configuration & PWA :** `CLUB_CONFIG` (`src/config/club.ts`), Service Worker Serwist (`src/app/sw.ts` avec `defaultCache` sans exclusion explicite des réponses authentifiées/Supabase ni fallback offline).
5. **Risque d'impact :** **Moyen à élevé.** Divergence de contrôle d'accès sur `/buvette` (`can_pos_bar` affiché dans `AppHeader` mais bloqué par `buvette/page.tsx`), `buvette/self-service/page.tsx` sans garde de route, `loadData()` déclenché avant le blocage RBAC sur 3 sous-pages admin, fallback code cadenas `'4000'` codé en dur dans `dashboard/page.tsx` et `LockCodeWidget.tsx`.

---

## 4. Matrice d'impact rapide (« Si je modifie X, vérifier Y »)

| Si je modifie X… | Impacts exacts & points à vérifier (Y) |
| :--- | :--- |
| **Caisse / Buvette** (`pos-actions.ts`, `session-actions.ts`, `BarPosTerminal.tsx`, `account-actions.ts`) | **Stock :** `createPosOrder` décrémente `bar_items.stock_quantity` en JS (`Math.max(0, ...)`) et écrit `bar_stock_movements` (`SALE_POS`), sans bloquer les ventes hors stock ni inactives. **Tarifs :** prix lus depuis `bar_items.selling_price` côté serveur au POS, panier UI sur les props locales. **Self-service :** utilise un chemin séparé (RPC `submit_bar_self_service_order`, `SALE_SELF`), donc toute règle ajoutée au POS doit être répliquée en SQL et vice-versa. **Tickets / Soldes :** `WALLET` débite `sbc_members.wallet_balance` ; `TAB` crédite `tab_balance` (sans bloquer `visitor`/`daily_member` !) alors que `BarAccountsManager` et `BarSelfServiceView` traitent aussi `wallet_balance < 0` comme une dette ; `settleMemberTab` n'empêche pas les montants négatifs. **Clôture journalière (Z) & Comptabilité :** `closeBarSession` somme uniquement les commandes avec `session_id = id` (ignore les commandes sans session, les recharges `topUpMemberWallet` et règlements `settleMemberTab`) et insère `RECETTE / BUVETTE` dans `accounting_transactions` sans garde d'idempotence (double-clôture = doublon). **Historique :** vérifier `getBarSessionHistory`, `bar_orders`, `bar_order_items` et l'export RGPD (`gdpr/actions.ts`, bug `member_id` vs `buyer_id`). |
| **Tarifs / Catalogue Buvette** (`bar_items`, `bar_categories`, `catalogue-actions.ts`, `upload-actions.ts`) | **Buvette POS & Self-service :** revalide `/admin/buvette`, `/buvette`, `/buvette/self-service`. Modifier `selling_price` n'affecte pas les commandes passées (`bar_order_items.unit_price` figé), mais change immédiatement `BarPosTerminal`, `BarSelfServiceView` et la RPC `submit_bar_self_service_order`. **Stock & Rapports :** `upsertBarItem` modifie `stock_quantity` sans écriture dans `bar_stock_movements` ; supprimer un article déjà commandé échoue (FK `NO ACTION` sur `bar_order_items.item_id`). **Travaux (`work-sessions`) :** renommer « Coca » ou « Eau » casse le déstockage automatique `.ilike('%coca%')` / `.ilike('%eau%')`. **Bucket `bar-images` :** vérifier la policy `storage.objects` et bloquer `image/svg+xml` (XSS). |
| **Tarifs Adhésion & Préinscriptions N+1** (`sbc_membership_pricing`, `payments/actions.ts`, `TreasuryTab.tsx`) | **Vitrine & Modale :** logique de calcul/réduction dupliquée dans `submitMembershipPaymentChoice` (serveur), `MembershipPaymentModal.tsx` et `PublicPricingGrid.tsx`. **Supplément FBA :** `rejectFbaLicenseAndClaimSupplement` calcule `price_with_fba - price_without_fba` ; vérifier `SupplementDueBanner` et `validateMembershipPayment`. **Préinscription N+1 :** `TreasuryTab.handleSavePricing` écrit les mêmes `specialRates`/`discount*` sur `N` et `N+1` et remet `preregistration_start_date = null` sur `N`. Valider un paiement `N+1` active déjà `sbc_members` (`payment_status`, `buvette_status`, `role`) pour l'année `N`. **Rapports :** vérifier `accounting_transactions` (`source_type = 'MEMBERSHIP'`) et le rapport AG (`AccountingAgReportModal`). |
| **Stock Buvette** (`bar_items.stock_quantity`, `stock-actions.ts`, `bar_stock_movements`) | **Disponibilité en caisse & self-service :** le POS laisse vendre à stock `0` ; la RPC `submit_bar_self_service_order` vérifie le stock par ligne (pas en cumulé si `item_id` apparaît deux fois dans `p_items`). **Alertes & Réappro :** `getBarShoppingList` compare `stock_quantity <= alert_threshold` et suggère `threshold * 3 - currentStock`. **Travaux (`work-sessions`) :** `redeemVolunteerItem` décrémente en JS avec `type = 'LOSS'` et ignore les erreurs. **Comptabilité :** `addBarStockEntry` met à jour `cost_price` mais n'écrit jamais de `DEPENSE` dans `accounting_transactions`. |
| **Membres / Pass QR / Rôles** (`sbc_members`, `qrcode.ts`, `profile-access.ts`, `handle_new_user`) | **Commandes Buvette :** le format `sbc:member:<uuid>` alimente `BarQrScannerModal` et `WorkSessionBarTerminal`. `buvette_status` et `role` conditionnent le self-service (`submit_bar_self_service_order`) et le badge QR (`QrCodeModal` oublie les options `{ role, buvetteStatus }`). **Préinscriptions & Cotisations :** passer un `visitor`/`daily_member` en `member` se fait uniquement dans `validateMembershipPayment()` ; `revertMembershipPayment()` ne rétablit pas `role`/`buvette_status`. **Check-in & Cadenas :** vérifier l'alignement entre `profile-access.ts`, `dashboard/page.tsx`, `LockCodeWidget.tsx`, `get_club_lock_code()` et la RLS `sbc_presence` (règle jour de course `CURRENT_DATE` UTC). **RGPD :** toute nouvelle colonne PII sur `sbc_members` doit être ajoutée à `exportMemberData`, `requestAccountDeletion` et `trg_sbc_protect_sensitive_member_columns`. |
| **Inscriptions / Événements Courses** (`sbc_events`, `sbc_event_registrations`, `registration-payment-actions.ts`) | **Check-in Piste :** impact direct sur la RLS `sbc_presence` les jours de course (`status = 'open'`, `event_type IN ('sbc_race','belgian_championship')`, `event_date = CURRENT_DATE`). **Buvette :** valider une inscription active `sbc_members.buvette_status`. **Comptabilité :** `accounting_transactions` reçoit `source_type = 'EVENT_REGISTRATION'` (à ajouter au CHECK SQL !). **Travaux :** vérifier l'onglet partagé dans `/events?tab=work_sessions` et `EventsCalendarView`. |
| **Check-in GPS / Présences** (`presence/actions.ts`, `attendance/actions.ts`, `PresenceZoneContext.tsx`) | **Synchronisation duale :** `presence/actions.ts` écrit dans `sbc_presence` + `fba_attendances`, mais `attendance/actions.ts` n'écrit que dans `fba_attendances`. **Cron 22h :** `sbc_reset_daily_presences()` ferme les deux tables (`0 20 * * *` UTC = 21h en hiver !). **Pistes :** aucune vérification de `tracks.is_open` lors du check-in. **Géofence :** coordonnées `50.599627, 5.529321` à maintenir dans 3 fichiers (`geofence.ts`, `PresenceZoneContext.tsx`, `WeatherWidget.tsx`). |
| **Permissions & Référents** (`permissions.ts`, `referent_permissions`, `assert-role.ts`, `usePermissions.ts`) | **SQL vs App :** synchroniser `referent_permissions` avec `tracks` UPDATE, `bar_*` RLS, `storage.objects` (`bar-images`). **Incohérences connues :** `can_pos_bar` vs `can_manage_bar` (header vs `/buvette` vs `assertReferentOrAdmin` vs `hasAnyAdminAccess`), `updateMemberRoleAndPermissions` dupliqué dans `admin/actions.ts` et `admin/referent-actions.ts`, super-admins codés en dur côté TS uniquement. |
| **RGPD / Consentements** (`gdpr/actions.ts`, `gdpr_consent_logs`, `unsubscribe_by_token`) | **Audit des consentements :** `updateMemberConsents`, `handle_new_user`, `submitUpgradeToAnnual` et `submitMembershipPaymentChoice` écrivent dans `gdpr_consent_logs`, mais ni `updateMemberProfile` ni `unsubscribe_by_token` ne le font. **Email réel :** `sendSecuredAdminEmail` journalise sans expédier. **Clés étrangères `ON DELETE` :** avant toute modification de FK vers `sbc_members(id)`, vérifier l'impact sur `auth.admin.deleteUser()` et la conservation comptable légale. |

---

## 5. Angles morts, bugs & couplages fragiles détectés

### Priorité Critique — Sécurité, RLS & SQL
1. **Schéma de base incomplet dans `supabase/` :** l'enum `public.sbc_role` et les colonnes `sbc_members.role` / `sbc_members.permissions` ne sont créés dans aucun fichier `.sql` du dépôt ; pas de préfixes horodatés, créant un risque d'ordre d'exécution (`sbc_club_config` exposé en `USING (true)` si `migration_admin_rls_hardening.sql` passe après `migration_gdpr_security_lot1.sql` ; bypass `tracks` UPDATE si `migration_tracks_crud.sql` passe après `migration_referents.sql`).
2. **RPC exposées sans garde :** ~~`sbc_verify_lock_code()` et `sbc_reset_daily_presences()`~~ *(corrigé Lot 1 dans `migration_lot1_buvette_security.sql` : `SET search_path = public, pg_temp` et `REVOKE ALL FROM PUBLIC`)*. `check_blacklist_status()` reste accordée à `anon`.
3. **Bypasses RLS d'insertion :**
   - ~~`bar_orders` `INSERT` (`WITH CHECK (auth.uid() IS NOT NULL)`)~~ *(corrigé Lot 1 : restreint à `admin` / `referent` buvette/POS sur `channel = 'POS'` ; self-service via RPC uniquement)*.
   - ~~`membership_payments` `INSERT` n'a pas de `WITH CHECK` empêchant `status = 'paid'` à la création.~~ *(corrigé Lot 2 dans `migration_lot2_accounting_gdpr.sql` : `WITH CHECK` strict identique à `UPDATE`.)*
   - `sbc_presence` `UPDATE` sans `WITH CHECK`, `fba_attendances` `INSERT` sans vérification de rôle/paiement, `sbc_feedbacks` `INSERT` ne verrouillant pas `status`/`admin_response`/`votes_count`.
   - ~~`sbc_protect_sensitive_member_columns()` ne protège ni `referent_contract_*`, ni `fba_license_number`/`fba_synced_at`, ni `unsubscribe_token` en `UPDATE`, et ne réinitialise pas `referent_permissions` en `INSERT`.~~ *(colonnes FBA verrouillées dans `migration_fba_verification_v2.sql` ; restent `referent_contract_*`, `unsubscribe_token` et `referent_permissions`.)*
4. **Dérive super-admins & permissions :** `SUPER_ADMIN_EMAILS = ['stefga1@gmail.com', 'elipic1@hotmail.com']` côté TS vs `is_sbc_admin()` strictement basé sur `role = 'admin'` en SQL ; `hasPermission()` fail-open pour les admins ; ~~`can_pos_bar` bloqué dans `src/app/buvette/page.tsx`~~ *(corrigé Lot 1 : aligné avec `AppHeader`)*.
5. **Upload SVG public (`bar-images`) :** ~~`uploadBarItemImage` accepte `image/svg+xml`~~ *(corrigé Lot 1 : JPEG/PNG/WebP uniquement, magic bytes vérifiés côté serveur + `allowed_mime_types` sur `storage.buckets`)*.
6. **Garde Server Action manquante / RLS seule :** `getAllEventsAdmin`, `getMemberRegistrations`, `getMemberMembershipPayment`, `getBarCatalogue` (expose `cost_price`), `getBarSessionHistory` (expose emails acheteurs), `getBarShoppingList`, `getMembersBalancesList`, `getMemberBarDetails`, `getWorkSessions`, `getBlacklistEntries`, `getMemberAssignedKeys`, `getReferentContractStatus`, `getMemberConsents`, `getSecuredEmailAudience`, `updateMemberProfile`, `checkOutByMemberId`, `getMemberActivePresence`, `getCurrentMemberActiveAttendance`, `getAttendanceStats`.

### Priorité Élevée — Intégrité financière, prix & stocks
1. ~~**Incompatibilité `CHECK` comptable (`events`) :** `validateEventRegistrationPayment()` insère `source_type = 'EVENT_REGISTRATION'`, absent de la contrainte SQL `CHECK (source_type IN ('MANUAL','MEMBERSHIP','BAR_SESSION'))` de `migration_accounting.sql`.~~ *(corrigé Lot 2 dans `migration_lot2_accounting_gdpr.sql` : `'EVENT_REGISTRATION'` et `'COURSE'` ajoutés + index unique partiel.)*
2. **Absence de transactions & d'idempotence (risque de doublons comptables) :**
   - ~~`validateMembershipPayment`, `validateEventRegistrationPayment` et `closeWorkSessionManually` n'ont pas de garde empêchant la double exécution~~ *(corrigé Lot 2 : gardes atomiques `UPDATE ... WHERE status` + vérification `accounting_transactions` avant insertion)*.
   - ~~`createPosOrder` non atomique et `closeBarSession` non idempotente~~ *(corrigé Lot 1 : RPC `create_bar_pos_order`, `UPDATE ... WHERE status = 'OPEN'`, contrôle doublons `accounting_transactions` et journalisation des erreurs)*.
3. **Calculs dupliqués & falsification potentielle :**
   - Tarifs adhésion / réductions dupliqués dans `payments/actions.ts`, `MembershipPaymentModal.tsx` et `PublicPricingGrid.tsx`.
   - `registerForEvent` retombe sur les prix `sel.fee`/`sel.unit_price` du client si l'option n'est pas trouvée ; `updateEventRegistration` écrit directement `total_paid` sans Zod.
   - Coûts `work-sessions` codés en dur (`3.50`, `0.65`, `0.40`) et dupliqués entre `work-actions.ts` et `WorkSessionBarTerminal.tsx`.
4. ~~**Modèle de solde buvette scindé :** `wallet_balance` négatif vs `tab_balance` coexistent entre `BarSelfServiceView`/`BarAccountsManager` et `pos-actions.ts`/`account-actions.ts`.~~ *(corrigé Lot 3 : solde net unique `computeNetBarBalance(wallet_balance, tab_balance)`, `topUpMemberWallet` apure `tab_balance` puis crédite `wallet_balance`, vue admin scindée Ardoises / Portefeuilles).* ~~`settleMemberTab` sans garde `> 0` et `TAB` autorisé pour `visitor`/`daily_member`~~ *(corrigé Lot 1 : Zod `> 0` + blocage `TAB` en RPC pour `visitor`/`daily_member`)*.
5. **Écritures comptables manquantes / faussées :** `addBarStockEntry` n'alimente jamais `accounting_transactions` ; ~~`topUpMemberWallet` / `settleMemberTab` / commandes sans `session_id` ignorés à la clôture~~ *(corrigé Lot 1 : `bar_account_movements` inclus dans le rapport Z + alerte explicite des commandes POS orphelines)* ; `closeWorkSessionManually` impute des sorties de stock en `ESPECES` (fausse le solde caisse) ; `accounting_transactions` n'est pas cumulatif entre années.
6. **Bug de déstockage self-service :** ~~`submit_bar_self_service_order` ne sommait pas les doublons d'`item_id`~~ *(corrigé Lot 1 : `GROUP BY item_id` avant verrouillage et déstockage)*. `admin`/`referent`/`member` payés n'ont toujours aucun contrôle de solde ni utilisation de `tab_balance` en self-service.
7. **Couplage fragile `work-sessions` ↔ `buvette` :** `.ilike('name', '%coca%')` / `.ilike('name', '%eau%')`, mouvement enregistré en `LOSS`, scan QR qui filtre sur le prénom/nom au lieu de `member_id`.
8. **Bug préinscription `N+1` :** valider un paiement `year = N+1` active déjà `sbc_members` pour l'année `N` ; `revertMembershipPayment` ne révoque pas `role` / `buvette_status` / `membership_choice`.

### Priorité Élevée — RGPD & Conformité
1. ~~**Export Art. 20 cassé & incomplet (`gdpr/actions.ts`) :** requête `bar_orders` sur la mauvaise colonne (`member_id` au lieu de `buyer_id`, renvoie toujours `[]`) ; **10 tables omises**~~ *(corrigé Lot 2 : filtre `buyer_id` rétabli + ajout `gdpr_consent_logs`, `sbc_presence` GPS, `sbc_event_registrations`, `bar_account_movements`, `member_assigned_keys`, `work_session_volunteers`, `sbc_feedbacks`, `sbc_feedback_votes`, `sbc_asbl_ag_signatures`, `email_logs` — `blacklist` volontairement exclue de l'export membre car registre sécurité interne admin).*
2. **Email fictif :** `sendSecuredAdminEmail` journalise dans `email_logs` sans envoyer aucun email ; `URGENT_INFO` est mappé sur `consent_email_club_news`.
3. **Effacement Art. 17 incomplet :** `guardian_*`, `referent_contract_*`, `role`, `permissions`, `buvette_status` non purgés ; `sbc_asbl_ag_signatures` conserve `signer_name` et `signature_data` ; `GdprRegisterPrintModal.tsx` affiche `contact@seraingbuggyclub.be` au lieu de `CLUB_CONFIG.contact.email` (`seraingbuggyclub@gmail.com`).
4. **Traçabilité consentements incomplète :** `unsubscribe_by_token()` et `updateMemberProfile()` ne journalisent pas dans `gdpr_consent_logs`.
5. **Divulgation mineure :** `get_public_track_presence()` renvoie `member_id` et `license_number` (FBA) à `anon` ; `getPublicIdeas()` renvoie le nom complet de l'auteur.

### Priorité Moyenne — Duplications, Bugs UI & Dette technique
1. **Double table de présence (`sbc_presence` ↔ `fba_attendances`)** et collision de noms (`checkInMember`/`checkOutMember` exportés par deux modules).
2. **Bugs UI ciblés :**
   - `ProfileEditForm.tsx` rend `<MinorGuardianSection />` 3 fois.
   - `QrCodeModal.tsx` appelle `getMemberQrTheme(payment_status)` sans `{ role, buvetteStatus }`.
   - `BarStockManager.tsx:183` regex UUID erronée (`{8}` au lieu de `{4}` sur le 4e bloc).
   - `useCheckInControls.ts` boucle en re-check-in immédiat en mode `auto` après check-out dans la zone ; `PresenceZoneContext` auto-checkout sur un seul fix GPS imprécis.
   - `AdminFeedbackTab.tsx` affiche le bouton « Approuver » sur les anomalies (`BUG_APP`, `INCIDENT_TRACK`), et `approveIdeaAdmin` efface `admin_response`.
   - `AttendanceRegisterTable.tsx` exporte sans appliquer les filtres actifs ; `PilotAttendanceWidget.tsx` sélectionne toujours `tracks[0]`.
   - `src/app/pit-lane/page.tsx` pointe vers `/admin?tab=communications`, paramètre ignoré par `src/app/admin/page.tsx`.
   - `AdminNav` importé mais non affiché sur 4 sous-pages admin ; `AppSidebar.tsx`, `sidebar.tsx`, `navbar.tsx` et `createMemberProfile` inutilisés.
3. **Constantes & valeurs par défaut dupliquées :**
   - Coordonnées GPS (`50.599627, 5.529321`) dans 3 fichiers.
   - Code cadenas de fallback `'4000'` dans `dashboard/page.tsx` et `LockCodeWidget.tsx`.
   - Catégories/repas par défaut dupliqués (`useEventRegistration.ts` vs `QuickEventCreateModal.tsx`, coquille `'Truck 1/10 2wD'`).
   - Fuseau horaire : `CURRENT_DATE` (UTC) en RLS et `0 20 * * *` (UTC) en cron provoquent un décalage de 1 h en hiver (`Europe/Brussels`).
   - `src/types/database.types.ts` désynchronisé avec le schéma SQL réel.
   - Fallbacks masquant les erreurs DB : `getTracks()` (faux UUIDs), `getAnnouncements()` (fausses brèves).
   - Exports CSV sans échappement de formules (`=`, `+`, `-`, `@`) dans `accounting`, `events`, `attendance`.
   - `SimulationContext` appliqué de manière inégale (`admin/layout.tsx`, `AdminNav`, sous-pages `/admin/*`, `/events`, `/pit-lane`, `AppHeader` → `QrCodeModal`).
   - `updateMemberRoleAndPermissions` exporté avec deux signatures différentes (`admin/actions.ts` et `admin/referent-actions.ts`).
   - ~~`fba-verify.ts` ne réutilise pas `matchFbaMember()` de `fba-sync.ts`.~~ *(unifié dans `src/modules/members/fba/fba-matcher.ts`.)*
   - Validation Zod absente sur la majorité des mutations (`accounting`, `announcements`, `asbl`, `attendance`, `buvette` hors self-service/image, `feedback`, `tracks`, `work-sessions`, `events` admin & update).

---

## Addendum (Parametres club & report bancaire)

- **Nouvelle table singleton `public.sbc_club_settings`** (lecture publique `anon`/`authenticated`, ecriture `is_sbc_admin()`), separee de `sbc_club_config` (`lock_code`).
- **Extension `public.cash_book_openings.bank_opening_balance`** pour le report a nouveau bancaire (2026 = `1198.95 €`), distinct de la caisse especes (`opening_balance`) et du resultat net d'exercice.
- **Nouveaux fichiers :**
  - `src/modules/admin/settings-schema.ts`, `src/modules/admin/settings-actions.ts`, `src/modules/admin/components/ClubSettingsTab.tsx` (onglet `Parametres` dans Gouvernance).
  - `src/hooks/useClubSettings.ts` (consomme par `AppFooter`, `BarRechargeModal`, `MembershipPaymentModal`, `AccountingAgReportModal`, `/admin/comptabilite`).
  - `src/modules/accounting/opening-actions.ts` (`getBankOpeningBalance`, `upsertBankOpeningBalance` avec Zod + `assertAdmin`).
  - `src/modules/accounting/components/BankOpeningBalanceBar.tsx`.
- **Suppression de `SBC_BANK_DETAILS` figé et de toute occurrence `Belfius` dans `src/`** : les coordonnees bancaires sont lues exclusivement depuis `sbc_club_settings` (message clair si indisponible).

---

## Addendum (Multi-caisses Buvette, Stocks & Dérives)

- **Migration :** `supabase/migration_multi_cash_registers.sql` (5 caisses `bar_registers`, `bar_register_cash_movements`, `bar_stock_audits`, `bar_stock_audit_lines`, `sbc_members.assigned_register_id`, backfill vers `ADMIN`, RLS cloisonnée, révocation `submit_bar_self_service_order`).
- **Buvette (`src/modules/buvette/`) :**
  - `schemas/register.schema.ts`, `actions/register-actions.ts`, `actions/stock-audit-actions.ts`.
  - `components/BarRegistersManager.tsx` (gestion admin des 5 caisses, renommage, fonds de caisse, ponctions banque anti-litige avec témoin référent).
  - `components/BarDriftAuditView.tsx` (saisie audit stock central & calcul `dérive = comptage réel − stock théorique`).
  - `/buvette/self-service` redirigé vers `/dashboard`.
  - `pos-actions.ts`, `session-actions.ts`, `account-actions.ts`, `useBarPosCart.ts`, `BarPosTerminal.tsx`, `BarPosTicketPanel.tsx` adaptés au multi-caisses (espèces autorisées aux référents sur leur caisse assignée, message conseil ardoise).
- **Work-sessions (`work-actions.ts`) :** packs bénévoles enregistrés en `type = 'STAFF_PACK'` (séparés des pertes `LOSS` et dérives `INVENTORY_DRIFT`).
- **Administration (`ReferentPermissionsModal.tsx`, `referent-actions.ts`, `admin-nav.config.ts`) :** attribution obligatoire d'une caisse référent lorsque `can_pos_bar` est actif ; accès à `/admin/comptabilite` ouvert aux référents buvette uniquement sur l'onglet `Caisses`.
- **Comptabilité (`src/modules/accounting/`) :**
  - `actions.ts` somme les 5 `bar_registers.current_float` pour `cashBalance`.
  - `components/AccountingRegistersTab.tsx` (vue consolidée admin / vue lecture seule cloisonnée référent).

---

## Addendum (Courses & Événements : liaison pistes, couleurs & paramètres globaux)

- **Migration :** `supabase/migration_events_tracks_and_params.sql` (`sbc_events.track_id`, `sbc_race_categories`, `sbc_meal_options`, RLS `SELECT` limité à `authenticated`, écriture `is_sbc_admin()`).
- **Events (`src/modules/events/`) :**
  - `schemas/event-params.schema.ts`, `params-actions.ts`, `components/EventParamsTab.tsx` (onglet `Paramètres` dans `Courses & Événements`).
  - `utils/calendar-colors.ts`, `components/CalendarLegend.tsx`, `CalendarGrid.tsx` allégé sous 250 lignes.
  - Snapshots figés à la création/édition (`EventFormModal`, `QuickEventCreateModal`), sans mémorisation de la dernière saisie.
- **Tracks (`src/modules/tracks/`) :**
  - `utils/track-reservation.ts` + `TracksLiveStatus.tsx` consomment `getUpcomingTrackReservations()` (liaison `tracks` <-> `events`) pour afficher `Piste réservée le [JJ/MM]` (J-7 à J-2) et `Réservée pour : [Titre]` (J-1 / J0).
- **Navigation Admin :** `Terrain & Courses` renommé en `Courses & Événements`, `Événement Spécial / Fête Club` renommé en `Événement Club`.
