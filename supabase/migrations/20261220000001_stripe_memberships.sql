-- Memberships billed by Stripe (test mode only until live payments are approved).
-- One row per checkout we opened. It records, on our side, who is buying which tier, so a
-- webhook never has to trust names or ids that travel through the browser.
create table app.stripe_memberships (
  session_id      text primary key check (session_id ~ '^cs_'),
  fan_id          uuid not null references app.users(id),
  creator_id      uuid not null references app.users(id),
  tier_id         uuid not null references app.tiers(id),
  subscription_id text unique check (subscription_id ~ '^sub_'),  -- null until the first payment
  ended_at        timestamptz,                                    -- Stripe no longer bills it
  created_at      timestamptz not null default now(),
  check (fan_id <> creator_id)
);
create index stripe_memberships_fan on app.stripe_memberships (fan_id, creator_id);

-- A fan may see which of their memberships renew. Only the server (no viewer) writes.
alter table app.stripe_memberships enable row level security;
grant select on app.stripe_memberships to mk_app;
create policy stripe_memberships_select on app.stripe_memberships for select to mk_app
  using (fan_id = app.uid() and app.is_active());
