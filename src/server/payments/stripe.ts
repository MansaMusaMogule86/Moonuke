import "server-only";
import Stripe from "stripe";
import type { Viewer } from "@/server/auth/permissions";
import { asViewer, system } from "@/server/db";
import { appUrl, env } from "@/server/env";
import { AppError } from "@/server/errors";
import { featureEnabled, requireFeature } from "@/server/flags";
import { log } from "@/server/log";
import { applyEvent, applyRefund, attachProviderRef, createPayment } from "./engine";

/**
 * Stripe adapter for monthly memberships. TEST MODE ONLY: env.ts accepts only test keys, and
 * production refuses to start with FEATURE_PAYMENTS=on until the owner approves live payments (A10).
 *
 * Money model: the fan pays the platform. The engine's ledger credits the creator's share (A33) and
 * holds it until a withdrawal, so nothing is transferred to the creator at checkout.
 * Access is granted only by a signed `invoice.paid` webhook, never by the return page.
 */
export const STRIPE = "stripe";

/** Stripe charges a renewal about an hour after the period ends; without this, access would drop in between. */
const RENEWAL_GRACE_MS = 24 * 60 * 60 * 1000;

export const stripeMembershipsEnabled = () => featureEnabled("payments") && Boolean(env().STRIPE_SECRET_KEY && env().STRIPE_WEBHOOK_SECRET);

let client: Stripe | null = null;
export function stripe(): Stripe {
  requireFeature("payments");
  const key = env().STRIPE_SECRET_KEY;
  if (!key) throw new AppError("validation", "Card payments aren't configured.");
  return (client ??= new Stripe(key));
}

/** Stripe unreachable or refusing: the fan sees a plain message, the log keeps the reason. */
export async function friendly<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (!(e instanceof Stripe.errors.StripeError)) throw e;
    log("error", "stripe.request_failed", { type: e.type, code: e.code, message: e.message });
    throw new AppError("conflict", "The payment service didn't respond as expected. Nothing was changed. Please try again in a moment.");
  }
}

const idOf = (x: string | { id: string } | null | undefined) => (typeof x === "string" ? x : (x?.id ?? null));

type Membership = { session_id: string; fan_id: string; creator_id: string; tier_id: string; subscription_id: string | null; ended_at: Date | null };

// ---------------------------------------------------------------- checkout

/** Open Stripe's payment page for one tier. `item` comes from quote(): price and creator are read from our database. */
export const membershipCheckoutUrl = (viewer: Viewer, item: CheckoutItem) => friendly(() => openCheckout(viewer, item));

type CheckoutItem = { targetId: string; creatorId: string; creatorHandle: string; title: string; amountCents: number; currency: string };

async function openCheckout(viewer: Viewer, item: CheckoutItem): Promise<string> {
  const s = stripe();
  const rows = await asViewer(viewer, (q) =>
    q.query<Membership>(`select * from app.stripe_memberships where fan_id = $1 and creator_id = $2 and ended_at is null`, [viewer.id, item.creatorId]),
  );
  if (rows.some((r) => r.subscription_id)) {
    throw new AppError("conflict", "You already have a membership with this creator. To change it, cancel it in My Access and join again when it ends.");
  }
  // Close payment pages left open earlier, so one fan can't pay twice for the same creator.
  // shortcut: two checkouts started in the same instant can both stay open; lock per fan and creator if that ever happens.
  for (const r of rows) {
    const open = await s.checkout.sessions.retrieve(r.session_id);
    if (open.status === "complete") throw new AppError("conflict", "Your payment is being confirmed. Your membership will appear in My Access shortly.");
    if (open.status === "open") await s.checkout.sessions.expire(r.session_id);
    await system((q) => q.query(`update app.stripe_memberships set ended_at = now() where session_id = $1`, [r.session_id]));
  }

  const session = await s.checkout.sessions.create({
    ui_mode: "hosted_page",
    mode: "subscription",
    line_items: [
      {
        quantity: 1,
        price_data: { currency: item.currency.toLowerCase(), unit_amount: item.amountCents, recurring: { interval: "month" }, product_data: { name: item.title } },
      },
    ],
    // Checkout Studio settings (no payment_method_types: Stripe shows the methods enabled in the Dashboard).
    billing_address_collection: "auto",
    phone_number_collection: { enabled: false },
    automatic_tax: { enabled: false },
    adaptive_pricing: { enabled: false }, // prices and the ledger are USD (P1); otherwise Stripe charges in the fan's local currency
    allow_promotion_codes: false,
    payment_method_collection: "always",
    submit_type: "auto",
    integration_identifier: "hosted_web_0001",
    origin_context: "web",
    success_url: `${appUrl()}/library/memberships?checkout=done`,
    cancel_url: `${appUrl()}/c/${item.creatorHandle}`,
  });
  if (!session.url) throw new AppError("conflict", "The payment page couldn't be opened. Please try again.");
  await system((q) =>
    q.query(`insert into app.stripe_memberships (session_id, fan_id, creator_id, tier_id) values ($1, $2, $3, $4)`, [session.id, viewer.id, item.creatorId, item.targetId]),
  );
  return session.url;
}

// ---------------------------------------------------------------- cancel, resume, card

/** The newest Stripe subscription behind one of the viewer's memberships, if Stripe bills it. */
const billedBy = (viewer: Viewer, membershipId: string) =>
  asViewer(viewer, (q) =>
    q.one<{ subscription_id: string; ended_at: Date | null }>(
      `select m.subscription_id, m.ended_at
         from app.subscriptions s
         join app.stripe_memberships m on m.fan_id = s.fan_id and m.creator_id = s.creator_id and m.subscription_id is not null
        where s.id = $1 and s.fan_id = $2 and s.status = 'active' and s.current_period_end > now()
        order by m.ended_at is null desc, m.created_at desc limit 1`,
      [membershipId, viewer.id],
    ),
  );

/** Stop or restart renewal at Stripe. Runs before our own flag changes, so we never say "cancelled" while Stripe still bills. */
export async function setStripeRenewal(viewer: Viewer, membershipId: string, cancel: boolean): Promise<void> {
  const row = await billedBy(viewer, membershipId);
  if (!row) return;
  if (!row.ended_at) await friendly(() => stripe().subscriptions.update(row.subscription_id, { cancel_at_period_end: cancel }));
  else if (!cancel) throw new AppError("conflict", "This membership can't be restarted. You can join again when it ends.");
}

/** Stripe's page for changing the card or seeing invoices. */
export async function billingPortalUrl(viewer: Viewer, membershipId: string): Promise<string> {
  const row = await billedBy(viewer, membershipId);
  if (!row) throw new AppError("not_found", "This membership has no card on file.");
  return friendly(async () => {
    const sub = await stripe().subscriptions.retrieve(row.subscription_id);
    const portal = await stripe().billingPortal.sessions.create({ customer: idOf(sub.customer)!, return_url: `${appUrl()}/library/memberships` });
    return portal.url;
  });
}

// ---------------------------------------------------------------- webhooks

/** Our record for a Stripe subscription. Events can arrive in any order, so an unlinked one is found through its checkout. */
async function membershipFor(subscriptionId: string): Promise<Membership | null> {
  const known = await system((q) => q.one<Membership>(`select * from app.stripe_memberships where subscription_id = $1`, [subscriptionId]));
  if (known) return known;
  const session = (await stripe().checkout.sessions.list({ subscription: subscriptionId, limit: 1 })).data[0];
  if (!session) return null;
  return (
    (await system((q) =>
      q.one<Membership>(`update app.stripe_memberships set subscription_id = $2, ended_at = null where session_id = $1 returning *`, [session.id, subscriptionId]),
    )) ?? null
  );
}

/** Record one paid invoice (first payment or renewal) and extend access. Safe to repeat. */
async function recordInvoice(invoiceId: string): Promise<void> {
  const inv = await stripe().invoices.retrieve(invoiceId, { expand: ["payments"] });
  const subscriptionId = idOf(inv.parent?.subscription_details?.subscription);
  const m = subscriptionId ? await membershipFor(subscriptionId) : null;
  if (!m || inv.status !== "paid") return; // not one of ours (e.g. the /stripe-sample demo)
  const ref = idOf(inv.payments?.data.find((p) => p.status === "paid")?.payment.payment_intent);
  if (!ref || inv.amount_paid <= 0) {
    log("warn", "stripe.invoice_without_payment", { invoice: inv.id });
    return;
  }
  const currency = inv.currency.toUpperCase();
  const pay = await createPayment({
    kind: "subscription",
    fanId: m.fan_id,
    creatorId: m.creator_id,
    targetId: m.tier_id,
    amountCents: inv.amount_paid,
    currency,
    provider: STRIPE,
    idempotencyKey: `stripe:${inv.id}`,
  });
  await attachProviderRef(pay.id, ref);
  const periodEnd = Math.max(...inv.lines.data.map((l) => l.period.end)) * 1000;
  await applyEvent(
    STRIPE,
    { eventId: `${inv.id}:paid`, type: "payment.succeeded", providerRef: ref, amountCents: inv.amount_paid, currency, accessUntil: new Date(periodEnd + RENEWAL_GRACE_MS) },
    JSON.stringify({ invoice: inv.id, ref }),
  );
}

/** The payment behind a refund or dispute, recording its invoice first if that event hasn't arrived yet. */
async function paymentFor(paymentIntent: string | null) {
  if (!paymentIntent) return null;
  const find = () =>
    system((q) => q.one<{ status: string; amount_cents: number; currency: string }>(`select status, amount_cents, currency from app.payments where provider = $1 and provider_ref = $2`, [STRIPE, paymentIntent]));
  const known = await find();
  if (known && known.status !== "created") return known;
  const link = (await stripe().invoicePayments.list({ payment: { type: "payment_intent", payment_intent: paymentIntent }, limit: 1 })).data[0];
  if (link) await recordInvoice(idOf(link.invoice)!);
  return find();
}

/** A renewal is about to be charged: stop if the fan could no longer use it (either account closed, blocked, or page unpublished). */
async function stopIfUnusable(inv: Stripe.Invoice): Promise<void> {
  const subscriptionId = idOf(inv.parent?.subscription_details?.subscription);
  const m = subscriptionId ? await membershipFor(subscriptionId) : null;
  if (!m || !subscriptionId || m.ended_at) return;
  const usable = await system((q) =>
    q.one(
      `select 1 from app.users f, app.users cu join app.creators c on c.user_id = cu.id
        where f.id = $1 and cu.id = $2 and f.status = 'active' and cu.status = 'active'
          and c.published_at is not null and not app.is_blocked_between(f.id, cu.id)`,
      [m.fan_id, m.creator_id],
    ),
  );
  if (usable) return;
  await stripe().invoices.update(inv.id!, { auto_advance: false });
  await stripe().subscriptions.cancel(subscriptionId);
  log("info", "stripe.renewal_stopped", { subscription: subscriptionId });
}

/** Act on one event whose signature is already verified. Throwing makes Stripe retry it. */
export async function handleStripeEvent(event: Stripe.Event): Promise<void> {
  switch (event.type) {
    case "checkout.session.completed": {
      const sub = idOf(event.data.object.subscription);
      if (sub) await membershipFor(sub);
      return;
    }
    case "invoice.paid":
      return recordInvoice(event.data.object.id!);
    case "invoice.created":
      if (event.data.object.billing_reason === "subscription_cycle") await stopIfUnusable(event.data.object);
      return;
    // A failed renewal needs no action: access simply isn't extended, and Stripe retries the card.
    case "customer.subscription.updated":
    case "customer.subscription.deleted": {
      const m = await membershipFor(event.data.object.id);
      if (!m) return;
      // Read the current state: events may arrive late or out of order.
      const sub = await stripe().subscriptions.retrieve(event.data.object.id);
      const ended = sub.status === "canceled" || sub.status === "incomplete_expired";
      await system(async (q) => {
        if (ended) await q.query(`update app.stripe_memberships set ended_at = coalesce(ended_at, now()) where session_id = $1`, [m.session_id]);
        await q.query(
          `update app.subscriptions
              set cancel_at_period_end = $3, canceled_at = case when $3 then coalesce(canceled_at, now()) end
            where fan_id = $1 and creator_id = $2 and status = 'active' and cancel_at_period_end <> $3
              and not exists (select 1 from app.stripe_memberships o
                               where o.fan_id = $1 and o.creator_id = $2 and o.session_id <> $4 and o.subscription_id is not null and o.ended_at is null)`,
          [m.fan_id, m.creator_id, ended || sub.cancel_at_period_end || sub.cancel_at != null, m.session_id],
        );
      });
      return;
    }
    case "refund.created":
    case "refund.updated": {
      const r = event.data.object;
      const ref = idOf(r.payment_intent);
      if (r.status !== "succeeded" || !ref || !(await paymentFor(ref))) return;
      // Keyed by the refund, so "created" and "updated" count once.
      await applyRefund(STRIPE, { eventId: r.id, providerRef: ref, refundAmountCents: r.amount, currency: r.currency.toUpperCase() });
      return;
    }
    case "charge.dispute.created":
    case "charge.dispute.closed": {
      const d = event.data.object;
      const ref = idOf(d.payment_intent);
      if (d.status.startsWith("warning")) return; // an inquiry: no money has moved
      const pay = await paymentFor(ref);
      if (!pay || !ref) return;
      const type = event.type === "charge.dispute.created" ? "dispute.opened" : d.status === "won" ? "dispute.won" : "dispute.lost";
      // The whole payment is held, even for a partial dispute.
      await applyEvent(STRIPE, { eventId: `${d.id}:${type}`, type, providerRef: ref, amountCents: pay.amount_cents, currency: pay.currency }, JSON.stringify({ dispute: d.id, type }));
      return;
    }
  }
}
