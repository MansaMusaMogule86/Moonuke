-- =====================================================================
-- DivaFans · Stripe Connect SAMPLE (test mode, development only)
--
-- Maps a signed-in user to the Stripe connected account created for them
-- by the sample at /stripe-sample, and keeps the status of that account's
-- platform subscription (written by the webhook).
--
-- This is reference code, not the launch payment path: Stripe is excluded
-- for adult content (docs/DECISION_REGISTER.md, P-1) and the real payment
-- engine (src/server/payments) is untouched.
-- =====================================================================

create table app.stripe_sample_accounts (
  user_id               uuid primary key references app.users(id) on delete cascade,
  stripe_account_id     text not null unique check (stripe_account_id ~ '^acct_'),
  subscription_id       text,
  subscription_status   text,
  subscription_price_id text,
  cancel_at_period_end  boolean not null default false,
  updated_at            timestamptz not null default now()
);

alter table app.stripe_sample_accounts enable row level security;

-- A user reads and creates only their own row. Subscription columns are written
-- by the webhook (no viewer), so mk_app gets no update grant.
grant select, insert (user_id, stripe_account_id) on app.stripe_sample_accounts to mk_app;
create policy stripe_sample_accounts_select on app.stripe_sample_accounts for select to mk_app
  using (user_id = app.uid());
create policy stripe_sample_accounts_insert on app.stripe_sample_accounts for insert to mk_app
  with check (user_id = app.uid());
