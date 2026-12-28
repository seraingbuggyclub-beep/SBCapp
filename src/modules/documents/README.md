# Module Documents Officiels (`src/modules/documents`)

Gestion éditable, versionnée, imprimable (`A3` / `A4`) et notifiée du **Règlement d'Ordre Intérieur (ROI)** et de la **Charte de bienveillance**.

## Architecture
- `schemas/document.schema.ts` : schémas Zod (`saveDraftSchema`, `publishDocumentSchema`, `acceptDocumentSchema`) et types.
- `utils/referents-placeholder.ts` : résolution dynamique du marqueur `{{LISTE_REFERENTS}}` dans le ROI (priorité colonne **Fonction** : `Titre - Pistes` → `Titre` → `Référent Pistes` → libellés RBAC existants).
- `utils/render-content.tsx` : rendu Markdown sobre en JSX pur (aucun `dangerouslySetInnerHTML`).
- `utils/generate-document-pdf.ts` : génération PDF N&B côté serveur via `pdf-lib` (A3/A4, portrait/paysage, normalisation WinAnsi, `Imprimé le JJ/MM/AAAA` pour le ROI).
- `actions/document-read-actions.ts` : lecture publique via la vue `public_official_documents` (`anon` + `authenticated`, `daily_member` inclus, versions publiées uniquement), liste des référents via RPC RGPD `get_public_referents_list()` (`anon` + `authenticated`, zéro email/téléphone), statut d'acceptation.
- `actions/document-notify.helper.ts` : calcul d'audience et envoi email CCI par lots de 50 (`URGENT_INFO`, `visitor` inclus, `daily_member` et `blacklist` exclus).
- `actions/document-admin-actions.ts` : édition brouillon (sans notification), publication atomique (`publish_official_document`), délégation notification, historique des versions.
- `actions/document-print-email-actions.ts` : gestion de `print_shop_email` (`sbc_club_config`) et envoi des PDF publiés en pièce jointe via Resend (`attachments`).
- `actions/document-accept-actions.ts` : revalidation du ROI et accusé de lecture de la Charte (`official_document_acceptances` + mise à jour `sbc_members.roi_accepted_at` pour le ROI + journal `gdpr_consent_logs` pour ROI et Charte).
- `components/` : `AdminDocumentsTab`, `DocumentAdminNav`, `DocumentHistoryPanel`, `DocumentPrintEmailCard`, `DocumentPrintView`, `DocumentUpdateBanner`, `DocumentValidationButton`.

## Sécurité & Règles
- Base : `supabase/migration_official_documents.sql` + `supabase/migration_official_documents_public_v1.sql`.
- Bascule initiale v1 : `roi` et `charte_bienveillance` publiés en v1 avec rattrapage silencieux des acceptations ROI déjà présentes (`sbc_members.roi_accepted = true`). Les versions suivantes (v2+) déclenchent email, bannière et blocage strict du ROI.
- Revalidation ROI vérifiée dans `AuthContext`, `useAutoCheckIn`, `/dashboard`, `/check-in` et `/events`.
