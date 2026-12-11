-- ============================================================================
-- Migration: 20261216000001_creator_application_telegram.sql
-- Purpose: optional Telegram username on a public creator application, so the
--   owner can contact the applicant there. Stored lowercase, without the "@".
-- ============================================================================

alter table app.creator_applications
  add column if not exists telegram text check (telegram is null or telegram ~ '^[a-z0-9_]{5,32}$');
