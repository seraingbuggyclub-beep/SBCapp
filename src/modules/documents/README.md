# Module Documents Officiels (`src/modules/documents`)

Gestion éditable, versionnée, imprimable (`A3` / `A4`) et notifiée du **Règlement d'Ordre Intérieur (ROI)** et de la **Charte de bienveillance**.

## Architecture
- `schemas/document.schema.ts` : schémas Zod (`saveDraftSchema`, `publishDocumentSchema`, `acceptDocumentSchema`) et types.
- `utils/referents-placeholder.ts` : résolution dynamique du marqueur `{{LISTE_REFERENTS}}` dans le ROI (priorité colonne **Fonction** : `Titre - Pistes` → `Titre` → `Référent Pistes` → libellés RBAC existants).
- `utils/render-content.tsx` : rendu Markdown sobre en JSX pur (aucun `dangerouslySetInnerHTML`).
- `actions/document-read-actions.ts` : lecture via la vue `public_official_documents`, liste des référents via RPC RGPD `get_public_referents_list()`, statut d'acceptation.
- `actions/document-admin-actions.ts` : édition brouillon (sans notification), publication atomique (`publish_official_document`), envoi email CCI par lots de 50 (`URGENT_INFO`, `visitor` inclus, `daily_member` et `blacklist` exclus), historique des versions.
- `actions/document-accept-actions.ts` : revalidation du ROI et accusé de lecture de la Charte (`official_document_acceptances` + mise à jour `sbc_members.roi_accepted_at` + journal `gdpr_consent_logs`).
- `components/` : `AdminDocumentsTab`, `DocumentHistoryPanel`, `DocumentPrintView`, `DocumentUpdateBanner`, `DocumentValidationButton`.

## Sécurité & Règles
- Base : `supabase/migration_official_documents.sql`.
- Initialisation v1 en **brouillon** (`A3 portrait`), aucune notification déclenchée.
- Revalidation ROI vérifiée dans `AuthContext`, `useAutoCheckIn`, `/dashboard`, `/check-in` et `/events`.
