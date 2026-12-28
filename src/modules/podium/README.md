# Module Podium (`src/modules/podium`)

Gestion des classements, résultats de courses, règlements sportifs et endurances par équipes.

## Lot 1 (Socle livré)
- `utils/default-rules.ts` : barème de points par défaut (`[25, 18, 15, 12, 10, 8, 6, 4, 2, 1]`, `0` au-delà), helper `getPointsForPosition`, et modèles de règlement Markdown de base (`solo` et `equipe`, jamais rendus en HTML brut).
- Schéma BDD (`supabase/migration_podium_lot1_foundation.sql`) :
  - Helpers RLS : `can_manage_race_results()`, `can_edit_race_rules()`.
  - Colonnes ajoutées à `sbc_event_titles` : `registration_mode`, `championship_rounds`, `drop_rounds_enabled`, `drop_rounds_count`, `points_scale`, `rules_markdown`, `rules_updated_at`.
  - Tables socle : `event_teams`, `event_team_members`, `race_result_sessions` (avec `season_year` pour isoler les saisons 2026 / 2027), `race_final_groups`, `race_result_entries`.
- Permissions référents : `can_manage_race_results`, `can_edit_race_rules` dans `ReferentPermissions`.
- Paramètres admin : édition complète des règles/barème/règlement dans `/admin?tab=event-params` via `EventTypeRulesEditor.tsx`.

## Lot 2 (Administration Résultats livré)
- Navigation admin : entrée **Résultats** (`/admin/resultats`) visible si `isAdmin || can_manage_race_results`.
- `schemas/podium.schema.ts` : validation Zod de session, finales, entrées solo/équipe et contrat `ParsedImportRow` pour le futur import CSV / Google Sheet.
- `utils/standings.ts` : enchaînement souple des finales (`computeDayOverallResults`), calcul des points, et cumul saison filtré par `season_year` (`computeSeasonStandings` avec manches flottantes et départage victoires / dernière manche).
- `actions/results-admin-actions.ts` : lecture contexte, chargement session, sauvegarde `brouillon` / `publie` avec recalcul serveur systématique et `revalidatePath('/podium')` + `revalidatePath('/')`.
- UI `/admin/resultats` : `ResultsAdminBoard.tsx`, `FinalGroupEditor.tsx`, `ResultsImportPlaceholder.tsx`.

## Lot 3 (Menu public Podium & Landing Page livré)
- Menu principal : lien **Podium** (`/podium`, icône `Trophy`) dans `AppSidebar.tsx`.
- `actions/podium-public-actions.ts` : requêtes publiques strictes (`status = 'publie'`, champs RGPD uniquement), génération des slides Top 3 (`getHomePodiumSlides`).
- Page `/podium` (`PodiumPublicView.tsx`, `PodiumByRaceTab.tsx`, `PodiumGeneralTab.tsx`) : onglets Par course / Classement général (filtres type, saison, catégorie, manches flottantes barrées, victoires et dernière manche), règlement Markdown rendu via `DocumentContentRenderer` (sans HTML brut).
- `HomePodiumCarousel.tsx` : bloc rotatif Top 3 (5,5 s, flèches, pause/lecture, pause survol, masqué si vide, clic vers `/podium`) intégré sur `src/app/page.tsx`.

## Lot 4 (Inscriptions équipes Endurance & QR codes SEPA livré)
- `schemas/team-registration.schema.ts` : validation Zod d'équipe (2 pilotes min., `global` / `individual`), normalisation et construction de communication SEPA (`Nom Prenom equipe NomEquipe`, max 140 car.).
- `actions/team-registration-actions.ts` : création atomique `event_teams` + `event_team_members` avec calcul serveur strict des montants depuis `sbc_events.categories`, action `markTeamPaymentStatus` réservée admin / référent `can_manage_event_registrations`.
- `components/TeamQrPaymentCard.tsx` et `components/TeamRegistrationForm.tsx` : saisie équipe + QR codes SEPA (`generateSepaQrPayload`) global ou individuel avec communication visible et copiable.

## Règlements & Grille de points avec audit interne
- `supabase/migration_podium_rules_audit.sql` : table `race_rules_audit_log` (RLS interne uniquement, `SELECT`/`INSERT` admin ou `can_edit_race_rules()`, `UPDATE`/`DELETE` admin seul).
- `actions/rules-audit-actions.ts` : `saveRaceRulesWithAudit` (diff `before`/`after` + motif obligatoire min. 3 car., validation Zod) et `getRaceRulesAuditLog`.
- `/admin/resultats` propose 2 onglets : **Saisie des résultats** (`can_manage_race_results`) et **Règlements & Grille de points** (`can_edit_race_rules`), avec `RaceRulesAdminTab.tsx` + `RaceRulesAuditHistory.tsx`.
- `/podium` affiche uniquement `Dernière mise à jour : JJ/MM/AAAA` (`rules_updated_at`) sans exposer l'historique interne.

## Prochaine étape
- Lot 5 : Import CSV / Google Sheet avec aperçu avant validation.
- Brancher `TeamRegistrationForm` dans le tunnel d'inscription événement dès qu'un `sbc_event_titles` est configuré en `registration_mode = 'equipe'`.
