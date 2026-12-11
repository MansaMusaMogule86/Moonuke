-- ============================================================================
-- Migration: 20261217000001_creator_application_telegram_messages.sql
-- Purpose: remember which Telegram messages announced an application
--   ([{chat_id, message_id}]), so they can be closed (outcome shown, buttons
--   removed) when the application is decided on the site or by the other owner.
-- ============================================================================

alter table app.creator_applications
  add column if not exists telegram_messages jsonb not null default '[]'::jsonb;
