-- ==============================================================================
-- Migration : Meilleur temps au tour optionnel sur les résultats de courses
-- Script idempotent (à exécuter dans le SQL Editor Supabase).
-- ==============================================================================

ALTER TABLE public.race_result_entries
  ADD COLUMN IF NOT EXISTS best_lap text NULL;

ALTER TABLE public.race_result_entries
  DROP CONSTRAINT IF EXISTS race_result_entries_best_lap_len_check;

ALTER TABLE public.race_result_entries
  ADD CONSTRAINT race_result_entries_best_lap_len_check
  CHECK (best_lap IS NULL OR char_length(best_lap) <= 20);
