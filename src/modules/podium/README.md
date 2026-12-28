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

## Lots à venir
- Lot 2 : Saisie des résultats (`/admin/resultats`), finales A/B/C souples, `brouillon` / `publie`.
- Lot 3 : Page publique `/podium` et carrousel Top 3 sur la landing page.
- Lot 4 : Inscriptions équipes Endurance et QR codes SEPA.
- Lot 5 : Import CSV / Google Sheet avec aperçu.
