-- Forward-only migration: OAuth linked accounts (Google Sign-In)
-- Strictly maps immutable provider subject IDs (OIDC `sub`) to app.users(id).
-- Never grants creator or owner roles automatically; all role & MFA rules remain enforced.

create table if not exists app.oauth_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references app.users(id) on delete cascade,
  provider text not null check (provider in ('google')),
  provider_subject text not null,
  provider_email public.citext not null,
  email_verified boolean not null default false,
  created_at timestamptz not null default now(),
  last_used_at timestamptz not null default now(),
  unique (provider, provider_subject)
);

create index if not exists idx_oauth_accounts_user_id on app.oauth_accounts (user_id);

alter table app.oauth_accounts enable row level security;
alter table app.oauth_accounts force row level security;

revoke all on table app.oauth_accounts from public;
grant select on table app.oauth_accounts to mk_app;

drop policy if exists oauth_accounts_self_select on app.oauth_accounts;
create policy oauth_accounts_self_select on app.oauth_accounts
  for select
  to mk_app
  using (user_id = nullif(current_setting('app.user_id', true), '')::uuid);
