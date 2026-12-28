-- ==============================================================================
-- Migration : Adresse email d'impression partagée (admins uniquement)
-- Table : public.sbc_club_config (RLS déjà restreinte à public.is_sbc_admin())
-- Script idempotent (à exécuter dans le SQL Editor Supabase).
-- ==============================================================================

ALTER TABLE public.sbc_club_config
  ADD COLUMN IF NOT EXISTS print_shop_email text NULL;

ALTER TABLE public.sbc_club_config
  DROP CONSTRAINT IF EXISTS sbc_club_config_print_shop_email_len_check;

ALTER TABLE public.sbc_club_config
  ADD CONSTRAINT sbc_club_config_print_shop_email_len_check
  CHECK (print_shop_email IS NULL OR char_length(print_shop_email) <= 160);

COMMENT ON COLUMN public.sbc_club_config.print_shop_email IS
  'Adresse email d''impression partagée entre les administrateurs (ROI / Charte PDF).';
