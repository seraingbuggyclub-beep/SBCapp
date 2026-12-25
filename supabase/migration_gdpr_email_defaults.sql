-- ==============================================================================
-- Migration : Alignement des valeurs DEFAULT des consentements e-mail (opt-in)
-- Date : 2026-12-25
-- Seraing Buggy Club (ASBL)
-- Script idempotent : ne modifie PAS les choix des membres déjà inscrits.
-- ==============================================================================

ALTER TABLE public.sbc_members
    ALTER COLUMN consent_email_club_news SET DEFAULT false,
    ALTER COLUMN consent_email_events SET DEFAULT false,
    ALTER COLUMN consent_image_rights SET DEFAULT false;
