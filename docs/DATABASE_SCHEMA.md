# Schéma Base de Données & Sécurité RLS (SBC App)

Ce document décrit l'architecture des rôles, les tables principales d'administration (`sbc_members`, `sbc_club_config`) et les règles **Row-Level Security (RLS)** appliquées dans Supabase.

---

## 1. Architecture des Rôles (`sbc_members.role`)

| Rôle | Description | Portée d'accès |
| :--- | :--- | :--- |
| `admin` | Administrateur ASBL (Secrétaire, Président, administrateurs délégués) | Accès complet à `/admin/*`, gestion des membres, cotisations, comptabilité, AG, RGPD, buvette, pistes et code cadenas. Droits granulaires optionnels via `permissions` (JSONB). |
| `referent` | Référent piste / buvette / présences | Accès délégué et ciblé selon la matrice `referent_permissions` (JSONB) : ouverture/fermeture de pistes assignées, présences FBA, POS buvette, annonces Pit-Lane. |
| `member` | Membre / Pilote inscrit | Espace personnel (`/dashboard`), check-in site, inscriptions événements, consentements RGPD personnels. |
| `daily_member` | Pilote journalier | Accès limité à la journée / inscription ponctuelle. |
| `visitor` | Visiteur non inscrit | Vues publiques uniquement (vitrine, calendrier public, état des pistes). |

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
- `payment_status` (`text` : `'pending' | 'paid' | 'expired'`)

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
   - Bloque toute tentative d'un utilisateur non-admin authentifié (`auth.uid() IS NOT NULL AND NOT public.is_sbc_admin()`) de modifier `role`, `permissions`, `referent_permissions` ou `payment_status`, ou de s'auto-attribuer le rôle `admin` / `referent` à l'inscription.

---

## 4. Table `public.sbc_club_config`

Stocke la configuration globale du club : `lock_code` (code cadenas), `geofence_lat`, `geofence_lng`, `geofence_radius_meters`.

### Politiques RLS
1. **Lecture (`SELECT`) :** Publique (`USING (true)`).
2. **Écriture (`ALL`) :** Réservée aux administrateurs authentifiés via `public.is_sbc_admin()` (`USING` et `WITH CHECK`), permettant à tous les comptes `role = 'admin'` (dont Stéphane Galloy et Eli Piccolo) de mettre à jour le code cadenas.
