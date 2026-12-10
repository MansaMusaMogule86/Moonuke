-- Affiliation view for the house: per creator, who they brought in (creators and fans)
-- and what each recruited creator earned them in referral commission.
-- Only the two registered owners with two-step sign-in (app.is_crm_operator) get rows.
-- Fans are counted, never listed: no fan ids or aliases leave these functions.

create function app.crm_affiliate_totals()
returns table (creator_id uuid, fans_brought int, creators_brought int, creators_confirmed int)
language sql stable security definer set search_path = app, pg_temp as $$
  select c.user_id,
         (select count(*)::int from app.creator_referrals r where r.creator_id = c.user_id),
         (select count(*)::int from app.creator_recruitments k where k.referrer_creator_id = c.user_id and k.status <> 'revoked'),
         (select count(*)::int from app.creator_recruitments k where k.referrer_creator_id = c.user_id and k.status = 'confirmed')
    from app.creators c
   where app.is_crm_operator()
$$;

-- One row per (referrer, recruited creator, currency). A recruit with no sales yet has a null currency and zeros.
create function app.crm_affiliate_links()
returns table (
  referrer_id uuid, referred_id uuid, status text, captured_at timestamptz, confirmed_at timestamptz,
  currency text, sales_cents bigint, platform_fee_cents bigint, commission_cents bigint, refunded_cents bigint, rate_bps int
)
language sql stable security definer set search_path = app, pg_temp as $$
  select k.referrer_creator_id, k.referred_creator_id, k.status, k.captured_at, k.confirmed_at,
         lower(rc.currency),
         coalesce(sum(rc.eligible_purchase_cents), 0)::bigint,
         coalesce(sum(rc.platform_fee_cents), 0)::bigint,
         coalesce(sum(rc.commission_cents), 0)::bigint,
         coalesce(sum(rc.refunded_commission_cents), 0)::bigint,
         max(rc.referral_rate_bps_of_fee)::int
    from app.creator_recruitments k
    left join app.referral_commissions rc
      on rc.referrer_creator_id = k.referrer_creator_id and rc.referred_creator_id = k.referred_creator_id
   where app.is_crm_operator()
   group by k.referrer_creator_id, k.referred_creator_id, k.status, k.captured_at, k.confirmed_at, rc.currency
$$;

revoke all on function app.crm_affiliate_totals(), app.crm_affiliate_links() from public;
grant execute on function app.crm_affiliate_totals(), app.crm_affiliate_links() to mk_app;
