-- ============================================================================
-- Migration: 20261215000001_creator_application_blocks.sql
-- Purpose: "Block" decision on a public creator application (decision A31):
--   the application is rejected and its email address can no longer apply.
--   Owner-only (AAL2) under RLS, like app.creator_applications. The public
--   submit path checks this table through the privileged system() transaction.
-- ============================================================================

create table if not exists app.creator_application_blocks (
  email          public.citext primary key,
  application_id uuid references app.creator_applications(id) on delete set null,
  blocked_by     uuid references app.users(id) on delete set null,
  created_at     timestamptz not null default now()
);

alter table app.creator_application_blocks enable row level security;

revoke all on table app.creator_application_blocks from public;
grant select, insert on table app.creator_application_blocks to mk_app;

drop policy if exists creator_application_blocks_owner_select on app.creator_application_blocks;
create policy creator_application_blocks_owner_select on app.creator_application_blocks
  for select to mk_app
  using (app.is_owner());

drop policy if exists creator_application_blocks_owner_insert on app.creator_application_blocks;
create policy creator_application_blocks_owner_insert on app.creator_application_blocks
  for insert to mk_app
  with check (app.is_owner());
