-- Decision A33 (2026-12-12): platform fee 20%, creators keep 80%.
-- Payments already taken keep the terms snapshotted on app.payments; only the
-- setting for future payments changes, and only if it is still the old default.
alter table app.platform_financial_config
  alter column platform_fee_bps set default 2000,
  alter column creator_share_bps set default 8000;

update app.platform_financial_config
   set platform_fee_bps = 2000, creator_share_bps = 8000, updated_at = now()
 where platform_fee_bps = 1500 and creator_share_bps = 8500;
