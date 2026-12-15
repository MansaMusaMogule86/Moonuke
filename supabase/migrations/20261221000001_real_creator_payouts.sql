-- Creator payouts through Stripe (test mode only until live payments are approved).
-- Stripe collects and checks identity and bank details on its own page; we keep the account id,
-- the bank's name and the last 4 digits, copied from Stripe by the server.

-- Creators could write their own row, including "identity verified" and "payouts enabled".
drop policy if exists creator_payout_accounts_write on app.creator_payout_accounts;
revoke insert, update on table app.creator_payout_accounts from mk_app;

-- Rows made by the old simulated form point at accounts that don't exist.
delete from app.creator_payout_accounts where provider_account_ref like 'acct\_sandbox\_%';

-- Empty until the creator finishes Stripe's page.
alter table app.creator_payout_accounts
  alter column bank_name drop not null,
  alter column masked_account drop not null,
  add column bank_ref text check (bank_ref ~ '^[a-z]+_[A-Za-z0-9]+$'),  -- Stripe's id for the bank account
  add constraint creator_payout_accounts_ref_key unique (provider_account_ref);

-- The bank a withdrawal was requested for, so a later change can't redirect money already on its way.
alter table app.payouts add column bank_ref text;
