-- Invitation + approval for every account: fans who join through a creator's
-- invite link start 'pending' and wait in the owner's application queue, like
-- invitation applicants. Such an application has no invitation; it records the
-- creator whose link was used (kept as null if that creator is later deleted,
-- so the fan's application stays reviewable).
alter table app.applications alter column invitation_id drop not null;
alter table app.applications add column referral_creator_id uuid references app.users(id) on delete set null;
create index applications_referral_creator_idx on app.applications (referral_creator_id) where referral_creator_id is not null;
