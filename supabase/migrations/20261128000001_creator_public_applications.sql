-- ============================================================================
-- Migration: 20261128000001_creator_public_applications.sql
-- Purpose:
--   1. Support public "Apply as a Diva" creator applications WITHOUT bypassing
--      the invite-only creator policy or creating unapproved creator accounts.
--   2. Store normalized and raw social media profiles (Instagram, TikTok, X,
--      YouTube, Snapchat, Facebook, Website) for administrator review without
--      claiming automatic ownership verification.
--   3. Prevent duplicate pending applications per email address.
--   4. Strictly enforce RLS so only verified platform owners at AAL2 can read
--      or review submitted applications via mk_app.
-- ============================================================================

create table if not exists app.creator_applications (
  id                   uuid primary key default gen_random_uuid(),
  email                public.citext not null,
  full_name            text not null check (char_length(btrim(full_name)) between 2 and 80),
  desired_creator_name text not null check (char_length(btrim(desired_creator_name)) between 2 and 50),
  desired_handle       public.citext not null check (desired_handle ~ '^[a-z0-9][a-z0-9-]{1,30}$'),
  social_profiles      jsonb not null default '[]'::jsonb check (jsonb_typeof(social_profiles) = 'array' and jsonb_array_length(social_profiles) >= 1),
  bio_pitch            text check (bio_pitch is null or char_length(bio_pitch) <= 1000),
  recruitment_code     public.citext check (recruitment_code is null or recruitment_code ~ '^[a-z0-9_-]{4,32}$'),
  status               text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'withdrawn')),
  reviewed_by          uuid references app.users(id) on delete set null,
  reviewed_at          timestamptz,
  review_note          text check (review_note is null or char_length(review_note) <= 500),
  adult_attested_at    timestamptz not null,
  terms_accepted_at    timestamptz not null,
  ip_hash              text,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);

create unique index if not exists creator_applications_pending_email_uidx
  on app.creator_applications (email)
  where status = 'pending';

create index if not exists creator_applications_status_created_idx
  on app.creator_applications (status, created_at desc);

alter table app.creator_applications enable row level security;

revoke all on table app.creator_applications from public;
grant select, update (status, reviewed_by, reviewed_at, review_note, updated_at)
  on table app.creator_applications to mk_app;

drop policy if exists creator_applications_owner_select on app.creator_applications;
create policy creator_applications_owner_select on app.creator_applications
  for select to mk_app
  using (app.is_owner());

drop policy if exists creator_applications_owner_update on app.creator_applications;
create policy creator_applications_owner_update on app.creator_applications
  for update to mk_app
  using (app.is_owner())
  with check (app.is_owner());

-- Extend app.social_connections to allow snapchat and facebook alongside existing platforms
alter table app.social_connections drop constraint if exists social_connections_platform_check;
alter table app.social_connections add constraint social_connections_platform_check
  check (platform in ('instagram', 'tiktok', 'x', 'youtube', 'twitch', 'threads', 'snapchat', 'facebook', 'website'));
