# Module `members` (Profils, Pass QR & Vérification FBA v2)

## A. Rôle du Module
Gère l'authentification, les profils pilotes/visiteurs/journaliers, le Pass QR et la vérification officielle des licences FBA depuis `https://fba-rc.be/fr/leden/` (résolution dynamique de tous les clubs, détection des écarts et disparitions, scan mensuel automatisé et avertissement pilote).

## B. Connexion au Dashboard Principal
- **Point d'entrée Menu :** `/dashboard` (Cockpit Pilote) et onglet Membres dans `/admin`.
- **Widgets & Bandeaux exposés :**
  - `FbaAlertBanner.tsx` : affiché dans `DashboardBannersAndHeader.tsx` lorsqu'un pilote est en anomalie FBA (`missing_from_registry`, `not_found`, `name_mismatch`, `license_mismatch`, `ambiguous`) et n'a pas encore acquitté l'alerte depuis le dernier scan réussi.
  - `MemberFbaCell.tsx` : affiché dans `MembersManagementTab.tsx` (club FBA réel, badge de statut, synchro unitaire).
- **Droits d'accès :**
  - Lecture/acquittement de son propre bandeau : pilote authentifié.
  - Synchro globale et lecture de `fba_sync_runs` : administrateurs (`admin`).
  - Route Cron `POST /api/cron/fba-sync` : `Authorization: Bearer <CRON_SECRET>`.

## C. Architecture FBA v2 (`src/modules/members/fba/`)
- `fba-schemas.ts` : schémas Zod et libellés des statuts (`FbaMemberVerificationStatus`, `FbaScrapedMember`, `FbaSyncRunSummary`).
- `fba-scraper.ts` : extraction dynamique des clubs (`<select name="managed_club_id">`) et des licences via `jet_engine_ajax`, cache mémoire 30 min, garde-fous anti-troncature (`< 100` licences et chute `> 30 %` par rapport au dernier scan `success`).
- `fba-matcher.ts` : moteur unique de rapprochement `numéro + nom/prénom` (zéro préfixe de club codé en dur ; gère `verified`, `name_mismatch`, `license_mismatch`, `ambiguous`, `not_found`, `missing_from_registry`).
- `fba-sync-service.ts` : orchestration réutilisée par la Server Action admin (`syncAllMembersFbaLicenses`) et la route Cron (`/api/cron/fba-sync`). Ne modifie jamais `payment_status` ni un rejet manuel `rejected_supplement_due`.
- `fba-ack-actions.ts` : acquittement pilote validé Zod + lecture sécurisée de la date du dernier scan via `get_latest_fba_sync_at()`.

## D. Contrat de Données & RLS
- **Tables :** `sbc_members` (colonnes `fba_*`), `fba_sync_runs` (RLS admin uniquement), `membership_payments`, `gdpr_consent_logs` (`consent_type = 'fba_missing_warning_ack'`).
- **RPC :** `public.get_latest_fba_sync_at()` (`STABLE SECURITY DEFINER`, retourne uniquement `finished_at` du dernier scan `success`).
- **Trigger :** `public.sbc_protect_sensitive_member_columns()` verrouille les colonnes `fba_*` sensibles côté non-admin.
- **Migration :** `supabase/migration_fba_verification_v2.sql`.

## E. Variables d'Environnement & Vault
- `CRON_SECRET` (`.env` serveur, min. 16 caractères, recommandé 32+).
- Supabase Vault (pour `pg_cron` + `pg_net`) : `app_url` et `cron_secret`.
