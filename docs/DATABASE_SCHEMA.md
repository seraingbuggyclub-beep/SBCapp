# Schéma Base de Données & Sécurité RLS (SBC App)

Ce document décrit l'architecture des rôles, les tables principales d'administration (`sbc_members`, `sbc_club_config`) et les règles **Row-Level Security (RLS)** appliquées dans Supabase.

---

## 1. Architecture des Rôles (`sbc_members.role`)

| Rôle | Description | Portée d'accès |
| :--- | :--- | :--- |
| `admin` | Administrateur ASBL (Secrétaire, Président, administrateurs délégués) | Accès complet à `/admin/*`, gestion des membres, cotisations, comptabilité, AG, RGPD, buvette, pistes et code cadenas. Droits granulaires optionnels via `permissions` (JSONB). |
| `referent` | Référent piste / buvette / présences | Accès délégué et ciblé selon la matrice `referent_permissions` (JSONB) : ouverture/fermeture de pistes assignées, présences FBA, POS buvette, annonces Pit-Lane. |
| `member` | Membre / Pilote inscrit annuel | Espace personnel (`/dashboard`), code cadenas (si `paid`), check-in site (hors restriction jour de course), inscriptions événements, buvette (ardoise autorisée). |
| `daily_member` | Pilote journalier (One Day) | Inscriptions courses (`/events`), check-in piste uniquement les jours de course s'il est inscrit à l'événement du jour, QR Code & Buvette (si `buvette_status = 'active'`, zéro découvert en self-service). Aucun accès au code cadenas. |
| `visitor` | Visiteur (Accompagnant / Buvette) | QR Code & Buvette uniquement (si `buvette_status = 'active'`, zéro découvert en self-service). Aucun accès aux courses, au check-in piste ni au code cadenas. |

> **Super-Admins applicatifs :** Les comptes `stefga1@gmail.com` et `elipic1@hotmail.com` sont reconnus côté application par `isSuperAdmin()` pour la gestion des rôles et permissions (`updateMemberRoleAndPermissions`, `updateMemberRoleAndReferentPermissions`). En base de données, les droits reposent exclusivement sur `role = 'admin'` via `public.is_sbc_admin()`, sans email codé en dur.

---

## 2. Fonction Helper RLS : `public.is_sbc_admin()`

Définie dans [`supabase/migration_admin_rls_hardening.sql`](../supabase/migration_admin_rls_hardening.sql) :
- Signature : `public.is_sbc_admin() RETURNS boolean` (`STABLE SECURITY DEFINER SET search_path = public`).
- Vérifie si `auth.uid()` correspond à un enregistrement `public.sbc_members` ayant `role::text = 'admin'`.
- L'attribut `SECURITY DEFINER` évite toute récursion infinie lors de l'évaluation des policies RLS sur `sbc_members`.

---

## 3. Table `public.sbc_members`

### Colonnes clés liées aux droits & sécurité
- `id` (`uuid`, PK, FK → `auth.users.id`)
- `email` (`text`)
- `role` (`sbc_role` / `text`)
- `permissions` (`jsonb`) — droits modulaires des administrateurs
- `referent_permissions` (`jsonb`) — matrice 1:1 des prérogatives des référents
- `roi_reference_title` (`text NULL`, contrainte `char_length <= 120`) — intitulé éditorial optionnel affiché dans le ROI (section 5.2, colonne **Fonction**), migré via [`supabase/migration_referent_roi_title.sql`](../supabase/migration_referent_roi_title.sql)
- `payment_status` (`text` : `'pending' | 'paid' | 'expired'`)
- `buvette_status` (`text` : `'pending' | 'active' | 'suspended'`) — statut d'accès buvette self-service (`'active'` dès la création pour `visitor` et `daily_member` ; suspendable par un admin en cas d'abus)

### Politiques RLS & Trigger de protection
1. **Lecture (`SELECT`) :**
   - Chaque membre authentifié peut lire sa propre fiche (`auth.uid() = id`).
   - Les administrateurs (`public.is_sbc_admin()`) peuvent lire toutes les fiches membres.
2. **Insertion (`INSERT`) :**
   - Un utilisateur authentifié peut créer uniquement sa propre fiche (`auth.uid() = id`).
3. **Mise à jour (`UPDATE`) :**
   - Chaque membre authentifié peut modifier sa propre fiche (`auth.uid() = id`).
   - Les administrateurs (`public.is_sbc_admin()`) peuvent modifier toutes les fiches.
4. **Verrouillage des colonnes sensibles (`trg_sbc_protect_sensitive_member_columns`) :**
   - Trigger `BEFORE INSERT OR UPDATE` en `SECURITY DEFINER`.
   - En `INSERT` (non-admin) : autorise uniquement `role IN ('member', 'daily_member', 'visitor')` et force côté base `payment_status = 'pending'`, `buvette_status = 'active'` pour `visitor`/`daily_member` (sinon `'pending'`), `wallet_balance = 0`, `tab_balance = 0`, `permissions = NULL`, `roi_reference_title = NULL`.
   - En `UPDATE` (non-admin) : bloque toute modification de `role`, `permissions`, `referent_permissions`, `roi_reference_title`, `payment_status`, `buvette_status`, `wallet_balance` ou `tab_balance`.
5. **RPC publique RGPD (`public.get_public_referents_list()`) :**
   - Retourne `(first_name text, last_name text, referent_permissions jsonb, roi_reference_title text)` pour les référents actifs hors comptes de test, afin de résoudre `{{LISTE_REFERENTS}}` dans le ROI.
   - Accessible à `anon` et `authenticated` (zéro email / téléphone) via [`supabase/migration_official_documents_public_v1.sql`](../supabase/migration_official_documents_public_v1.sql).

### Documents officiels éditables & bascule v1 (`official_documents`)
- Migrations : [`supabase/migration_official_documents.sql`](../supabase/migration_official_documents.sql) et [`supabase/migration_official_documents_public_v1.sql`](../supabase/migration_official_documents_public_v1.sql).
- `public_official_documents` (vue `security_invoker = true` sur `get_published_official_documents()`) : ouverte en lecture à `anon` et `authenticated` (`daily_member` inclus), filtre strictement `status = 'publie'` et n'expose jamais les colonnes `draft_*`.
- `official_document_versions` : historique immuable des versions publiées (admin uniquement).
- `official_document_acceptances` : traçabilité `(user_id, document_id, version, accepted_at)`. Rattrapage silencieux en v1 pour les membres ayant `sbc_members.roi_accepted = true`.
- `gdpr_consent_logs` : journalise `roi_revalidation` (ROI) et `charte_bienveillance_ack` (Charte de Bienveillance et de Comportement) avec `source = 'official_document_vX'`.

---

## 4. Table `public.sbc_club_config`

Stocke la configuration globale du club : `lock_code` (code cadenas), `geofence_lat`, `geofence_lng`, `geofence_radius_meters`, `print_shop_email` (adresse email d'impression partagée entre admins pour l'envoi PDF du ROI/Charte, ajoutée par [`supabase/migration_print_shop_email.sql`](../supabase/migration_print_shop_email.sql)).

### Politiques RLS & RPC
1. **Lecture (`SELECT`) :** Réservée aux administrateurs authentifiés (`public.is_sbc_admin()`).
2. **Écriture (`ALL`) :** Réservée aux administrateurs authentifiés via `public.is_sbc_admin()` (`USING` et `WITH CHECK`).
3. **Accès au code cadenas (`public.get_club_lock_code()`) :** RPC `SECURITY DEFINER` réservée aux utilisateurs authentifiés ayant `role IN ('admin', 'referent')` ou (`role = 'member'` AND `payment_status = 'paid'`). Exclut `daily_member` et `visitor` (renvoie `NULL`).

---

## 5. Sécurité RGPD & Lot 1 (`supabase/migration_gdpr_security_lot1.sql`)

1. **`public.sbc_presence` :**
   - Lecture directe (`SELECT`) restreinte au propriétaire (`auth.uid() = member_id`) et aux administrateurs (`public.is_sbc_admin()`). Les coordonnées `latitude` et `longitude` ne sont plus exposées publiquement.
   - **RPC `public.get_public_track_presence()` :** `SECURITY DEFINER` accessible à `anon` et `authenticated`, renvoyant uniquement les présences actives et publiques (`is_active = true AND is_public = true`) sans aucune donnée GPS.
2. **`public.membership_payments` :**
   - Clause `WITH CHECK` stricte sur `UPDATE` empêchant un membre non-admin de passer son propre paiement à `status = 'paid'` ou de renseigner `validated_by` / `validated_at`.
3. **Désinscription sans connexion (`public.unsubscribe_by_token(p_token, p_category)`) :**
   - RPC `SECURITY DEFINER` accessible à `anon` et `authenticated` pour révoquer les consentements email (`consent_email_club_news`, `consent_email_events`) via `unsubscribe_token`.

---

## 6. Conformité RGPD Lot 2 (`supabase/migration_gdpr_lot2.sql`)

1. **Opt-in strict & Tuteurs légaux (`public.sbc_members`) :**
   - `consent_email_club_news`, `consent_email_events` et `consent_image_rights` passés en `DEFAULT false`.
   - Nouvelles colonnes d'horodatage et de protection des mineurs (< 18 ans / < 13 ans) : `roi_accepted_at`, `insurance_ack_at`, `guardian_name`, `guardian_email`, `guardian_consent_at`.
2. **Journal d'audit des consentements (`public.gdpr_consent_logs`) :**
   - Table historisant chaque consentement (`member_id`, `consent_type`, `granted`, `source`, `created_at`).
   - RLS : insertion par le membre propriétaire (`auth.uid() = member_id`) ou admin (`public.is_sbc_admin()`) ; lecture par le propriétaire ou admin.
3. **Intégrité du droit à l'oubli (`ON DELETE SET NULL`) :**
   - Clés étrangères vers `sbc_members(id)` converties en `ON DELETE SET NULL` (colonnes rendues nullables) sur `accounting_transactions`, `membership_payments`, `bar_orders`, `bar_sessions`, `fba_attendances`, `sbc_asbl_ag_signatures`, `work_session_volunteers` et `sbc_feedbacks.responded_by` afin de permettre `auth.admin.deleteUser()` tout en préservant les écritures comptables légales.

---

## 7. Supabase Storage — Visuels Buvette (`supabase/migration_bar_storage.sql`)

1. **Bucket `bar-images` (`public = true`) :**
   - Stocke les photos et logos personnalisés des articles (`bar_items.image_url`).
   - **Lecture (`SELECT`) :** Publique sur `bucket_id = 'bar-images'`.
   - **Écriture / Suppression (`INSERT`, `UPDATE`, `DELETE`) :** Réservée aux administrateurs (`public.is_sbc_admin()`) et aux référents ayant `referent_permissions->>'can_manage_bar' = true`.

---

## 8. Parcours Public d'Adhésion & Contrôle FBA (`supabase/migration_membership_public_flow.sql`)

1. **`public.sbc_membership_pricing` :**
   - Policy `SELECT` explicite pour `anon` et `authenticated` (`USING (true)`), permettant aux visiteurs non connectés de consulter la grille tarifaire officielle sur `/adhesion` et `/`.
2. **`public.membership_payments` :**
   - Nouvelles colonnes :
     - `fba_verification_status` (`text`, défaut `'not_applicable'`, `CHECK IN ('not_applicable', 'verified', 'unverified_pending_review', 'rejected_supplement_due')`).
     - `fba_waiver_accepted` (`boolean`, défaut `false`).
     - `fba_waiver_accepted_at` (`timestamptz`, nullable).
     - `supplement_amount` (`numeric(10,2)`, défaut `0.00`).
   - Index `idx_membership_payments_fba_status` sur `(year, fba_verification_status)`.
3. **`public.gdpr_consent_logs` :**
   - Journalisation de la décharge légale FBA (`consent_type = 'fba_waiver'`, `source = 'membership_payment'`).

---

## 9. Préinscriptions Saison N+1 (`supabase/migration_preregistration.sql`)

1. **`public.sbc_membership_pricing` :**
   - Nouvelle colonne `preregistration_start_date` (`date`, nullable) définissant la date d'ouverture des préinscriptions / prolongations pour la saison concernée (notamment `N+1`).

---

## 10. Cloisonnement des Rôles, Courses & RPC Buvette (`supabase/migration_auth_profiles_cloisonnement.sql`)

1. **`public.sbc_members` (`buvette_status`) :**
   - Nouvelle colonne `buvette_status` (`text`, défaut `'pending'`, `CHECK IN ('pending', 'active', 'suspended')`).
   - Assainissement : révocation de `payment_status = 'paid'` pour les comptes `visitor` / `daily_member` sans cotisation annuelle `'paid'`.
2. **`public.sbc_event_registrations` :**
   - Nouvelles colonnes de suivi paiement & validation : `amount_due` (`numeric(10,2)`), `payment_status` (`'pending' | 'paid' | 'cancelled'`), `payment_method` (`'virement' | 'cash' | 'autre'`), `validated_by` (`uuid`), `validated_at` (`timestamptz`).
   - Policy `INSERT` : autorise `admin`, `referent`, `daily_member` et `member` (`paid`), en forçant `payment_status = 'pending'` pour les non-admins. Interdit aux `visitor`.
3. **`public.sbc_presence` (Règle piste jour de course) :**
   - Policy `INSERT` : les jours de course (`sbc_events` avec `status = 'open'`, `event_type IN ('sbc_race', 'belgian_championship')`, `event_date = CURRENT_DATE`), seuls les pilotes (`member` / `daily_member`) inscrits à cet événement du jour (plus `admin` / `referent`) peuvent pointer leur présence. Hors jour de course, réservé aux `member` (`paid`) et `admin` / `referent`.
4. **RPC atomique `public.submit_bar_self_service_order(p_items jsonb)` :**
   - `SECURITY DEFINER`, `SET search_path = public`, accessible à `authenticated`.
   - Vérifie l'éligibilité (`admin`/`referent`, `member` `paid`, ou `daily_member`/`visitor` avec `buvette_status = 'active'`).
   - Applique la règle **zéro découvert** (`wallet_balance >= total`) pour `daily_member` et `visitor`.
   - Exécute de façon atomique la mise à jour de `wallet_balance`, l'insertion de `bar_orders` / `bar_order_items` et la décrémentation des stocks (`bar_items` + `bar_stock_movements`).

---

## 11. Activation Buvette Directe (`supabase/migration_visitor_daily_buvette_active.sql`)

1. **`public.handle_new_user()` et `public.sbc_protect_sensitive_member_columns()` :**
   - `buvette_status` est désormais initialisé à `'active'` dès la création pour `visitor` et `daily_member` (sans validation admin préalable), et reste `'pending'` pour les autres rôles tant que la cotisation n'est pas validée.
   - `payment_status` reste forcé à `'pending'` côté serveur.
2. **Rattrapage des comptes existants :**
   - Les comptes `visitor` et `daily_member` avec `buvette_status = 'pending'` sont passés à `'active'`, sans toucher aux comptes `'suspended'`.
3. **Ardoise et cloisonnement inchangés :**
   - Le self-service (`submit_bar_self_service_order`) conserve la règle **zéro découvert** pour `visitor` et `daily_member`.
   - Le terminal POS (`BarPosTerminal` / `pos-actions.ts`) laisse le responsable buvette choisir librement entre paiement direct et ardoise (`TAB`).
   - L'accès piste, code cadenas, événements et gestion buvette reste strictement cloisonné.

---

## 12. Ciblage de la Réduction Saisonnière (`supabase/migration_discount_targeting.sql`)

1. **`public.sbc_membership_pricing` :**
   - Nouvelles colonnes de ciblage par formule :
     - `discount_apply_to_fba_club` (`boolean NOT NULL DEFAULT true`) : applique la réduction saisonnière sur la formule **Cotisation + Assurance FBA**.
     - `discount_apply_to_without_fba` (`boolean NOT NULL DEFAULT false`) : applique la réduction saisonnière sur la formule **Cotisation Seule / Sans FBA**.
   - Les tarifs spéciaux sur-mesure (`formula = 'special'`) restent toujours exclus côté métier (aucune colonne dédiée).
   - Contrainte `chk_pricing_discount_non_negative` : `CHECK (discount_amount >= 0)`.
2. **`public.membership_payments` :**
   - Contrainte `chk_membership_payments_amount_non_negative` : `CHECK (amount >= 0)`.
3. **Policies RLS :**
   - Inchangées (lecture publique `SELECT` sur `sbc_membership_pricing`, écriture réservée à `public.is_sbc_admin()`).

---

## 13. Bascule de Saison & Paliers Tarifaires (`supabase/migration_season_switch_and_periods.sql`)

1. **`public.sbc_membership_pricing` :**
   - `preregistration_enabled` (`boolean NOT NULL DEFAULT false`) : toggle explicite d'activation de la préinscription/réinscription N+1 (permet de couper la bascule sans effacer `preregistration_start_date`).
   - `fba_insurance_fee` (`numeric(10,2) NOT NULL DEFAULT 10.00`, `CHECK >= 0`) : montant fixe de l'assurance FBA ajouté au `base_fee` des paliers pour obtenir le tarif **Avec FBA**.
   - `pricing_periods` (`jsonb NOT NULL DEFAULT '[]'::jsonb`, `CHECK jsonb_typeof = 'array'`) : tableau de paliers `{ id, label?, start_date, end_date, base_fee }`.
2. **Règle métier de bascule :**
   - La saison active bascule strictement sur `N+1` uniquement si `preregistration_enabled = true` **ET** `today >= preregistration_start_date`.
   - L'historique `membership_payments` et le Livre de recettes de la saison précédente restent intacts.
3. **Policies RLS :**
   - Inchangées (`SELECT` public, écriture réservée à `public.is_sbc_admin()`).

---

## 14. Rôle `visitor` par Défaut & Interrupteur Membre Annuel (`supabase/migration_annual_registration_guard.sql`)

1. **`public.sbc_membership_pricing` :**
   - `annual_registrations_open` (`boolean NOT NULL DEFAULT true`) : interrupteur admin d'ouverture/fermeture des inscriptions **Membre Annuel**, distinct de la bascule de saison `preregistration_enabled`.
   - Policies RLS inchangées (`SELECT` public, écriture réservée à `public.is_sbc_admin()`).
2. **`public.handle_new_user()` :**
   - Force **`role = 'visitor'`** pour tout candidat `member` (la promotion `visitor` → `member` reste assurée par `validate_membership_payment_atomic` dès validation du paiement).
   - `daily_member` reste autorisé à l'inscription.
   - `buvette_status` est initialisé à `'active'` (règle **zéro découvert** maintenue par `submit_bar_self_service_order` tant que non payé).
   - Si `annual_registrations_open = false` sur la saison active, `membership_choice` est forcé à `'visitor'` même en cas d'appel direct à `signUp()`.
3. **`public.sbc_protect_sensitive_member_columns()` :**
   - En `INSERT` (non-admin), interdit désormais toute insertion directe en `'member'` : seuls `'visitor'` et `'daily_member'` sont autorisés.

---

## 15. Rattachement Tarif Famille & Compte Principal (`supabase/migration_family_link.sql`)

1. **`public.sbc_members` et `public.membership_payments` :**
   - Nouvelle colonne `primary_member_id` (`uuid NULL`, FK vers `public.sbc_members(id)`, `ON DELETE SET NULL`), index partiel et contrainte `CHECK` anti-auto-rattachement.
2. **RPC RGPD `public.search_primary_member_candidates(p_query text)` :**
   - `SECURITY DEFINER`, `SET search_path = public`, `EXECUTE` réservé à `authenticated`.
   - Exige `char_length(btrim(p_query)) >= 3`, exclut `auth.uid()`, `LIMIT 8`.
   - Retourne uniquement `{ id, display_name ("Prénom Nom"), has_active_membership }` (aucun email ni téléphone exposé).
3. **`public.handle_new_user()` :**
   - Accepte `primary_member_id` uniquement s'il s'agit d'un UUID existant dans `sbc_members` et différent de `NEW.id`.
4. **Policies RLS :**
   - Inchangées sur `sbc_members` et `membership_payments`.

---

## 16. Documents Officiels Éditables (`supabase/migration_official_documents.sql`)

1. **Helpers RLS :**
   - `public.is_blacklisted_user()` (`STABLE SECURITY DEFINER`) : vérifie si l'email de l'utilisateur courant figure dans `public.blacklist` (insensible à la casse).
   - `public.is_authorized_document_reader()` (`STABLE SECURITY DEFINER`) : authentifié, non blacklisté et `role <> 'daily_member'` (les comptes `visitor` sont inclus).
2. **Tables :**
   - `public.official_documents` : documents `roi` et `charte_bienveillance` (`paper_format` `'A4' | 'A3'` défaut `'A3'`, `orientation` `'portrait' | 'landscape'` défaut `'portrait'`, `status` `'brouillon' | 'publie'`, `current_version`, `change_summary`, `requires_revalidation`, et colonnes `draft_*` isolées pour les brouillons).
   - `public.official_document_versions` : archive immuable de chaque version publiée (`document_id`, `version`, `title`, `content`, `paper_format`, `orientation`, `change_summary`, `published_by`, `published_at`).
   - `public.official_document_acceptances` : traçabilité des revalidations ROI et accusés de lecture Charte (`user_id`, `document_id`, `version`, `accepted_at`, `UNIQUE (user_id, document_id, version)`).
3. **Vue sécurisée et RPCs :**
   - `public.get_published_official_documents()` (`SECURITY DEFINER`) + vue `public.public_official_documents` (`WITH (security_invoker = true)`) : masque strictement les colonnes `draft_*` et filtre `status = 'publie'` pour `is_sbc_admin()` ou `is_authorized_document_reader()`.
   - `public.publish_official_document(p_document_id, p_change_summary)` : publication atomique admin uniquement (vérifie `char_length >= 10`, incrémente `current_version` après la v1, archive dans `official_document_versions`).
4. **Policies RLS :**
   - `official_documents` : `SELECT/INSERT/UPDATE/DELETE` réservés à `public.is_sbc_admin()` (les membres passent par `public_official_documents`).
   - `official_document_versions` : lecture réservée à `public.is_sbc_admin()`, immuable.
   - `official_document_acceptances` : `SELECT` propriétaire ou admin ; `INSERT` propriétaire autorisé uniquement sur la `current_version` d'un document `'publie'`.
5. **Initialisation :**
   - ROI et Charte de bienveillance insérés en v1 **`'brouillon'`** (`has_draft = true`, format `A3 portrait`, aucune notification). Le ROI intègre le marqueur dynamique `{{LISTE_REFERENTS}}`.

---

## 17. Vérification FBA v2 & Cron Mensuel (`supabase/migration_fba_verification_v2.sql`)

1. **Nouvelles colonnes sur `public.sbc_members` :**
   - `fba_club_name` (`text`) : nom officiel exact du club retourné par `fba-rc.be` (plus aucun mapping codé en dur).
   - `fba_member_type` (`text`) : type d'affiliation (`full`, etc.).
   - `fba_verification_status` (`text NOT NULL DEFAULT 'unknown'`, `CHECK IN ('unknown', 'verified', 'name_mismatch', 'license_mismatch', 'ambiguous', 'not_found', 'missing_from_registry')`), indexé.
   - `fba_missing_since` (`timestamptz`) : première date constatée de disparition d'une licence précédemment vérifiée.
   - `fba_last_error_detail` (`text`) : détail factuel de l'anomalie (écart nom/numéro, homonymes).
   - `fba_warning_ack_at` (`timestamptz`) et `fba_warning_ack_status` (`text`) : traçabilité de prise de connaissance du bandeau pilote.
2. **Table d'audit `public.fba_sync_runs` :**
   - Journalise chaque exécution (`trigger_type`: `'manual' | 'cron'`, `status`: `'running' | 'success' | 'partial' | 'failed'`, `registry_total`, `clubs_count`, `checked_count`, `verified_count`, `mismatch_count`, `missing_count`, `error_message`, `triggered_by`, `started_at`, `finished_at`).
   - RLS activée : `SELECT` et `ALL` réservés à `public.is_sbc_admin()`.
3. **RPC `public.get_latest_fba_sync_at()` :**
   - `STABLE SECURITY DEFINER`, `EXECUTE` réservé à `authenticated`.
   - Expose uniquement `finished_at` du dernier scan `'success'` afin de réafficher mensuellement le bandeau pilote sans ouvrir la lecture de `fba_sync_runs`.
4. **Durcissement `public.sbc_protect_sensitive_member_columns()` :**
   - Verrouille désormais `fba_license_number`, `fba_synced_at`, `fba_club_name`, `fba_member_type`, `fba_verification_status`, `fba_missing_since` et `fba_last_error_detail` en `INSERT`/`UPDATE` pour les non-admins.
5. **Planification mensuelle (`pg_cron` + `pg_net`) :**
   - Job `sbc-monthly-fba-sync` (`0 4 1 * *` UTC) appelant `POST <app_url>/api/cron/fba-sync` avec `Authorization: Bearer <cron_secret>` lu depuis `vault.decrypted_secrets`.

---

## 18. Paramètres Légaux/Bancaires & Report Bancaire (`supabase/migration_club_settings_and_bank_opening.sql`)

1. **Nouvelle table singleton `public.sbc_club_settings` :**
   - Isolée de `public.sbc_club_config` afin de ne jamais exposer `lock_code` ni les coordonnées geofence.
   - Contrainte singleton : `id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1)`.
   - Colonnes : `club_name`, `club_subtitle`, `affiliation_text`, `bce_number`, `rpm_text`, `address_full`, `phone`, `email`, `bank_name`, `bank_iban`, `updated_at`, `updated_by` (`ON DELETE SET NULL`).
   - **Policies RLS :**
     - `SELECT` : ouvert à `anon` et `authenticated` (`USING (true)`) pour alimenter le footer global, les documents légaux et les virements / QR codes SEPA.
     - `INSERT / UPDATE / DELETE` : réservé à `public.is_sbc_admin()` (`USING` et `WITH CHECK`).
2. **Extension de `public.cash_book_openings` :**
   - Nouvelle colonne `bank_opening_balance numeric(10,2) NOT NULL DEFAULT 0.00` (initialisée à `1198.95` pour l'exercice `2026`).
   - Le report à nouveau bancaire est distinct de `opening_balance` (caisse espèces) et ne crée aucune écriture fictive dans `accounting_transactions`.
   - **Policy RLS :** inchangée (`public.is_sbc_admin()`).

---

## 19. Multi-caisses Buvette (5 caisses), Stocks & Dérives (`supabase/migration_multi_cash_registers.sql`)

1. **Nouvelle table `public.bar_registers` :**
   - 5 caisses espèces fixes (`code IN ('ADMIN', 'REF_1', 'REF_2', 'REF_3', 'REF_4')`), `name` éditable par les admins, `is_admin_register`, `current_float`, `is_active`.
   - **Attribution :** `public.sbc_members.assigned_register_id` (`uuid NULL`, FK `ON DELETE SET NULL`).
   - **Helper RLS :** `public.sbc_my_assigned_register_id()` (`STABLE SECURITY DEFINER`).
2. **Rattachement historique & contraintes :**
   - Colonne `register_id` ajoutée sur `bar_sessions` (`NOT NULL`), `bar_orders`, `bar_account_movements`, `bar_stock_movements`, `accounting_transactions` ; historique existant backfillé vers `code = 'ADMIN'`.
   - Index unique partiel : `idx_bar_sessions_one_open_per_register` (1 seule session `OPEN` par caisse).
3. **Table `public.bar_register_cash_movements` (anti-litige) :**
   - Types : `'FLOAT_IN'`, `'SKIM_OUT'`, `'ADJUSTMENT'`.
   - Champs anti-litige obligatoires : `counted_with_referent` (`boolean`), `witness_member_id` (`uuid NULL REFERENCES sbc_members(id)`).
   - Réconciliation initiale : reprise de `cash_book_openings.opening_balance` sur `ADMIN` si aucun mouvement `FLOAT_IN` n'existe.
4. **Stock central & audits de dérive :**
   - `bar_stock_movements.type` étendu : ajout de `'STAFF_PACK'` (packs bénévoles) et `'INVENTORY_DRIFT'` (écart audit physique).
   - Nouvelles tables `public.bar_stock_audits` et `public.bar_stock_audit_lines` (`drift_qty` générée = `counted_qty - theoretical_qty`).
5. **Désactivation self-service & durcissement RLS :**
   - `EXECUTE` révoqué sur `submit_bar_self_service_order(jsonb)` pour `PUBLIC`, `anon`, `authenticated`.
   - `bar_order_items` : policies `USING (true)` / `WITH CHECK (true)` remplacées par alignement strict sur `bar_orders`.
   - Référents cloisonnés en `SELECT` sur leur seul `assigned_register_id` (`bar_registers`, `bar_register_cash_movements`, `bar_sessions`, `bar_orders`, `bar_account_movements`, `bar_stock_movements`, `bar_stock_audits`).
6. **RPC atomiques :**
   - `create_bar_pos_order(..., p_register_id DEFAULT NULL)`
   - `close_bar_session_atomic(...)` (orphelines et écritures compta filtrées par `register_id`)
   - `register_cash_movement_atomic(...)` (admin uniquement, ponction banque -> écriture `DEPOT_BANQUE`)
   - `record_stock_audit_atomic(...)` (admin uniquement, calcul dérive et mouvements `INVENTORY_DRIFT`)

---

## 20. Sas de validation Admin avant écriture comptable (`supabase/migration_registers_validation_and_breakdown.sql`)

1. **Colonnes ajoutées sur `bar_register_cash_movements` et `bar_sessions` :**
   - `validation_status` (`text NOT NULL`, `CHECK IN ('PENDING', 'APPROVED', 'REJECTED')`), `validated_by` (`uuid NULL`, FK `ON DELETE SET NULL`), `validated_at` (`timestamptz NULL`).
   - Les mouvements créés (`FLOAT_IN`, `SKIM_OUT`, `ADJUSTMENT`) et les clôtures Z (`close_bar_session_atomic`) passent en **`PENDING`** sans aucune écriture dans `accounting_transactions`.
2. **Idempotence `accounting_transactions` :**
   - `source_type` étendu à `'REGISTER_CASH_MOVEMENT'` avec index unique partiel `idx_accounting_unique_register_movement`.
3. **RPC atomiques de validation (admin uniquement) :**
   - `validate_register_cash_movement_atomic(p_movement_id, p_action)` (conservée pour compatibilité).
   - `validate_bar_session_z_atomic(p_session_id, p_action)` (`APPROVE` insère les écritures `BAR_SESSION` idempotentes).

---

## 21. Circuit de trésorerie simplifié (`supabase/migration_registers_circuit_simplification.sql`)

1. **Extension `bar_register_cash_movements.type` :** ajout de `'TRANSFER_TO_ADMIN'`.
2. **Suppression de l'auto-validation admin :** `register_cash_movement_atomic` enregistre directement les mouvements admin en `'APPROVED'` (`validated_by`, `validated_at`). Les anciens mouvements `PENDING` (ex. fonds de caisse 20 €) sont passés en `'APPROVED'` avec mise à jour de `current_float`.
3. **3 flux clairs :**
   - `FLOAT_IN` : ajoute un fond de caisse (mouvement interne, aucune écriture Grand Livre).
   - `TRANSFER_TO_ADMIN` : transfère atomiquement de `REF_1..4` vers `ADMIN` (solde total ASBL inchangé, aucune écriture Grand Livre).
   - `SKIM_OUT` : dépôt à la banque **uniquement depuis `ADMIN`**, écrit immédiatement `DEPOT_BANQUE` dans `accounting_transactions`.
4. **Validation conservée** uniquement pour les **clôtures Z** (`bar_sessions.validation_status = 'PENDING'`).

---

## 22. Liaison Piste <-> Événement & Paramètres globaux Courses/Repas (`supabase/migration_events_tracks_and_params.sql`)

1. **Colonne `public.sbc_events.track_id` :** `uuid NULL REFERENCES public.tracks(id) ON DELETE SET NULL`, index partiel `idx_sbc_events_track_date` (`status = 'open' AND track_id IS NOT NULL`).
   - Permet le calcul dynamique de réservation sur `Direct Circuit & Météo SBC` (J-7 à J-2 : notification `Piste réservée le [JJ/MM]` ; J-1 et J0 : statut `Réservée pour : [Titre]` ; J+1 : retour au statut manuel).
2. **Table `public.sbc_race_categories` :** `id`, `name` (UNIQUE), `default_fee`, `power_type`, `display_order`, `is_active`, `updated_at`.
3. **Table `public.sbc_meal_options` :** `id`, `name` (UNIQUE), `default_price`, `description`, `display_order`, `is_active`, `updated_at`.
4. **Policies RLS strictes sur les 2 tables :**
   - `SELECT` réservé à **`authenticated`** (`USING (true)`). Le public lit uniquement les snapshots figés dans `sbc_events.categories` / `sbc_events.meal_options`.
   - `INSERT / UPDATE / DELETE` réservés à `public.is_sbc_admin()`.

---

## 23. Modèles de titres d'événements (`supabase/migration_event_titles.sql`)

1. **Table `public.sbc_event_titles` :** `id`, `name` (UNIQUE), `event_type` (nullable, filtre optionnel), `has_round` (`boolean`), `display_order`, `is_active`, `updated_at`.
2. **RLS stricte :** `SELECT` réservé à **`authenticated`**, `INSERT / UPDATE / DELETE` réservés à `public.is_sbc_admin()`.
3. **Seed idempotent :** `Amicale 1/10`, `Brocante RC`, `Journée porte ouverte`, `Télévie`.

---

## Podium, Résultats, Règlements et Endurances — Lot 1 (`supabase/migration_podium_lot1_foundation.sql`)

1. **Helpers RLS dédiés :**
   - `public.can_manage_race_results()` : `is_sbc_admin()` ou référent avec `referent_permissions.can_manage_race_results = true`.
   - `public.can_edit_race_rules()` : `is_sbc_admin()` ou référent avec `referent_permissions.can_edit_race_rules = true`.
2. **Enrichissement de `public.sbc_event_titles` :**
   - `registration_mode` (`'solo' | 'equipe'`), `championship_rounds`, `drop_rounds_enabled`, `drop_rounds_count`, `points_scale` (`jsonb`, `0` au-delà de la taille du tableau), `rules_markdown` (texte/Markdown, jamais rendu en HTML brut), `rules_updated_at`.
   - Lecture publique (`anon`, `authenticated`) ; mise à jour réservée à `public.can_edit_race_rules()`.
3. **Tables équipes Endurance :**
   - `public.event_teams` et `public.event_team_members` (paiement `global` ou `individual`).
4. **Tables résultats et finales :**
   - `public.race_result_sessions` (avec `season_year` pour isoler les classements 2026 / 2027), `public.race_final_groups`, `public.race_result_entries` (avec `best_lap text NULL`, max 20 car., ajouté par [`supabase/migration_podium_best_lap.sql`](../supabase/migration_podium_best_lap.sql)).
5. **Journal d'audit des règlements (`public.race_rules_audit_log`, [`supabase/migration_podium_rules_audit.sql`](../supabase/migration_podium_rules_audit.sql)) :**
   - `event_title_id`, `changed_by`, `changed_by_name`, `reason` (min. 3 car.), `changes` (`jsonb` `{ champ: { before, after } }`), `created_at`.
   - RLS stricte : `SELECT` admin ou `can_edit_race_rules()` (zéro accès `anon`), `INSERT` `can_edit_race_rules()`, `UPDATE`/`DELETE` réservés à `is_sbc_admin()`.
   - Lecture publique uniquement des sessions `status = 'publie'` ; écriture réservée à `public.can_manage_race_results()`.

---

## 24. Bascule annuelle de saison & confirmation référents (`supabase/migration_season_rollover.sql`)

1. **Source de vérité annuelle :** un pilote est « en ordre pour la saison `Y` » uniquement si une ligne `public.membership_payments` existe avec `year = Y` et `status = 'paid'`. `sbc_members.payment_status` reste un miroir synchronisé.
2. **Table d'audit `public.membership_season_rollover_logs` :**
   - Colonnes : `id`, `season_year`, `member_id` (`ON DELETE SET NULL`), `previous_role`, `new_role`, `previous_payment_status`, `new_payment_status`, `reason`, `executed_at`.
   - RLS stricte : `SELECT` réservé à `public.is_sbc_admin()` (insertion uniquement via RPC `SECURITY DEFINER` / action admin).
3. **Table `public.membership_referent_confirmations` :**
   - Colonnes : `id`, `member_id` (`ON DELETE CASCADE`), `season_year`, `status` (`'confirmed' | 'revoked'`), `confirmed_by` (`ON DELETE SET NULL`), `confirmed_at`, `UNIQUE(member_id, season_year)`.
   - RLS stricte : `FOR ALL` réservé à `public.is_sbc_admin()`.
4. **Helper `public.is_simulator_test_member(p_email, p_license, p_fba_license)` :** miroir SQL de `isSimulatorTestAccount()` (`test.*@sbc.com`, `SBC-DAILY`, `SBC-MEMBER`, `SBC-REFERENT`, `SBC-VISITOR`).
5. **RPC idempotente `public.sbc_rollover_membership_season(p_target_year, p_dry_run)` :**
   - Exécutable uniquement par le système (`pg_cron`, `auth.uid() IS NULL`) ou un admin (`public.is_sbc_admin()`).
   - Bascule strictement les `role = 'member'` non payés (hors comptes simulateur) vers `role = 'visitor'`, `payment_status = 'pending'` (si demande `Y` en attente) ou `'expired'`.
   - Ne modifie **jamais** `buvette_status`, `wallet_balance`, `tab_balance`, les `referent`, ni les `admin`.
   - Journalise chaque bascule dans `public.membership_season_rollover_logs`.
6. **Planification `pg_cron` :** job `sbc-annual-season-rollover` (`5 23 31 12 *` UTC = 01/01 à `00:05` `Europe/Brussels`).
7. **Modèle d'e-mail :** seed idempotent `referent_season_confirmation` dans `public.email_templates` (demande de reconduction du rôle référent et rappel de restitution des clés/accès en cas d'arrêt).

---

## 25. Achats, Remboursements, Double écriture `SKIM_OUT` & Caisse Cotisation (`supabase/migration_accounting_purchases_and_flows.sql`)

1. **Extension `accounting_transactions.source_type` :** ajout de `'PURCHASE'` avec index unique partiel `idx_accounting_unique_purchase_entry (source_type, source_id, entry_key)`.
2. **Table `public.accounting_purchases` :**
   - Colonnes : `id`, `purchase_date`, `label`, `category`, `amount`, `payment_mode` (`'ASBL_CARD' | 'CASH_REGISTER' | 'PERSONAL_ADVANCE'`), `register_id`, `receipt_storage_key`, `receipt_filename`, `receipt_mime_type`, `status` (`'PENDING_VALIDATION' | 'APPROVED' | 'TO_REIMBURSE' | 'REIMBURSED' | 'REJECTED'`), `committee_approved_ack`, `invoice_requested_ack`, `submitted_by`, `validated_by`, `validated_at`, `reimbursed_by`, `reimbursed_at`, `reimbursement_method`, `reimbursement_register_id`, `accounting_transaction_id`, `rejection_reason`.
   - RLS stricte : `INSERT` (`admin` ou `referent`, `submitted_by = auth.uid()`), `SELECT` (`admin` ou `submitted_by = auth.uid()`), `UPDATE/DELETE` (`admin` uniquement).
3. **RPC atomiques (`SECURITY DEFINER`) :**
   - `approve_purchase_atomic(p_purchase_id)` : `ASBL_CARD` → `DEPENSE/BANQUE`, `CASH_REGISTER` → débit `bar_registers` + mouvement caisse + `DEPENSE/ESPECES`, `PERSONAL_ADVANCE` → `TO_REIMBURSE`.
   - `reimburse_purchase_atomic(p_purchase_id, p_method, p_register_id, p_date)` : passe `REIMBURSED` + écriture `DEPENSE` réelle (`BANQUE` ou `ESPECES` avec débit caisse physique).
   - `reject_purchase_atomic(p_purchase_id, p_reason)`.
4. **Double écriture `SKIM_OUT` :** `register_cash_movement_atomic` écrit désormais la sortie `DEPENSE / DEPOT_BANQUE / ESPECES` (`entry_key = 'SKIM_OUT'`) **et** la contrepartie `RECETTE / DEPOT_BANQUE / BANQUE` (`entry_key = 'SKIM_OUT_BANK'`).
5. **Cotisation espèces → caisse physique :** `validate_pilot_payment_with_date_atomic` accepte un paramètre optionnel `p_register_id` pour créditer `bar_registers.current_float` lors d'un règlement `cash`.
6. **Stockage justificatifs (KVM2 → R2) :** `src/lib/storage/receipts-storage.ts` (`RECEIPTS_STORAGE_DRIVER=local|r2`, `RECEIPTS_LOCAL_DIR=/data/sbc-receipts`, clés `{year}/{uuid}.{ext}` servies uniquement via route API authentifiée `/api/accounting/receipts/[...key]`).
