import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SeedResult } from "@/server/seed";
import type { Viewer } from "@/server/auth/permissions";

// A tiny in-memory Stripe: only the calls the adapter makes. Signatures use the real SDK.
const fake = vi.hoisted(() => ({ sessions: new Map<string, any>(), subs: new Map<string, any>(), invoices: new Map<string, any>(), calls: [] as string[], n: 0 }));
vi.mock("stripe", async (orig) => {
  const Real = ((await orig()) as any).default;
  return {
    default: class {
      static errors = Real.errors;
      webhooks = new Real("sk_test_unit").webhooks;
      checkout = {
        sessions: {
          create: async (p: any) => {
            const s = { id: `cs_test_${++fake.n}`, url: "https://checkout.stripe.test/pay", status: "open", params: p };
            fake.sessions.set(s.id, s);
            return s;
          },
          retrieve: async (id: string) => fake.sessions.get(id),
          expire: async (id: string) => void (fake.sessions.get(id).status = "expired"),
          list: async ({ subscription }: any) => ({ data: [...fake.sessions.values()].filter((s) => s.subscription === subscription) }),
        },
      };
      subscriptions = {
        retrieve: async (id: string) => fake.subs.get(id),
        update: async (id: string, p: any) => { fake.calls.push(`update:${p.cancel_at_period_end}`); Object.assign(fake.subs.get(id), p); },
        cancel: async (id: string) => { fake.calls.push("cancel"); fake.subs.get(id).status = "canceled"; },
      };
      invoices = {
        retrieve: async (id: string) => fake.invoices.get(id),
        update: async (id: string, p: any) => void Object.assign(fake.invoices.get(id), p),
      };
      invoicePayments = {
        list: async ({ payment }: any) => ({
          data: [...fake.invoices.values()].filter((i) => i.payments.data[0].payment.payment_intent === payment.payment_intent).map((i) => ({ invoice: i.id })),
        }),
      };
    },
  };
});

import { POST } from "@/app/api/payments/webhook/[provider]/route";
import { _resetEnvCache } from "@/server/env";
import { creatorBalance } from "@/server/payments/engine";
import { handleStripeEvent, membershipCheckoutUrl, stripe } from "@/server/payments/stripe";
import { quote } from "@/server/services/club";
import { mySubscriptions, setSubscriptionCancel } from "@/server/services/fan";
import { asViewer, closePool, resetDb, system } from "./helpers";

const DAY = 86_400_000;
const SECRET = "whsec_unit_test";
let s: SeedResult;
let fan: Viewer;
let tier: string;

beforeEach(async () => {
  s = await resetDb();
  vi.stubEnv("FEATURE_PAYMENTS", "on");
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_unit");
  vi.stubEnv("STRIPE_WEBHOOK_SECRET", SECRET);
  _resetEnvCache();
  fake.sessions.clear(); fake.subs.clear(); fake.invoices.clear(); fake.calls.length = 0;
  fan = { id: s.member2Id, role: "member", status: "active", aal: 1 } as Viewer;
  tier = (await system((q) => q.one<{ id: string }>(`select id from app.tiers where creator_id = $1 and kind = 'member'`, [s.creatorIds.isadora])))!.id;
});
afterEach(() => { vi.unstubAllEnvs(); _resetEnvCache(); });
afterAll(closePool);

const ev = (type: string, object: unknown) => ({ id: `evt_${++fake.n}`, type, data: { object } }) as any;
const start = async () => membershipCheckoutUrl(fan, await quote(fan, { kind: "tier", id: tier }));
/** The fan finishes the payment page: Stripe now has a subscription and a paid invoice. */
function pay(id = "1", periodEnd = Date.now() + 30 * DAY) {
  const session = [...fake.sessions.values()].find((x) => x.status === "open" || x.subscription === "sub_1");
  Object.assign(session, { status: "complete", subscription: "sub_1" });
  if (!fake.subs.has("sub_1")) fake.subs.set("sub_1", { id: "sub_1", status: "active", cancel_at_period_end: false, cancel_at: null });
  const inv = {
    id: `in_${id}`, status: "paid", currency: "usd", amount_paid: session.params.line_items[0].price_data.unit_amount, billing_reason: "subscription_cycle",
    parent: { subscription_details: { subscription: "sub_1" } },
    payments: { data: [{ status: "paid", payment: { payment_intent: `pi_${id}` } }] },
    lines: { data: [{ period: { end: Math.floor(periodEnd / 1000) } }] },
  };
  fake.invoices.set(inv.id, inv);
  return inv;
}
const access = () => asViewer(fan, async (q) => (await q.one<{ ok: boolean }>(`select app.has_active_sub($1, false) as ok`, [s.creatorIds.isadora]))!.ok);
const mine = async () => (await mySubscriptions(fan)).find((m) => m.creator?.handle === "isadora" || m.renews)!;

describe("stripe memberships", () => {
  it("charges the database price and grants nothing until the invoice is paid", async () => {
    await start();
    const price = (await system((q) => q.one<{ price_cents: number }>(`select price_cents from app.tiers where id = $1`, [tier])))!.price_cents;
    expect([...fake.sessions.values()][0].params.line_items[0].price_data.unit_amount).toBe(price);
    expect(await access()).toBe(false);

    const inv = pay();
    await handleStripeEvent(ev("invoice.paid", inv)); // arrives before checkout.session.completed
    await handleStripeEvent(ev("invoice.paid", inv)); // and twice
    expect(await access()).toBe(true);
    expect(await creatorBalance(s.creatorIds.isadora)).toEqual({ available: price - Math.floor(price * 0.2), onHold: 0 });
    expect((await mine()).renews).toBe(true);
    await expect(start()).rejects.toMatchObject({ code: "conflict" }); // no second subscription
  });

  it("a renewal adds one payment and extends access to the billed period", async () => {
    await start();
    await handleStripeEvent(ev("invoice.paid", pay("1")));
    const end = Date.now() + 61 * DAY;
    await handleStripeEvent(ev("invoice.paid", pay("2", end)));
    expect(await system((q) => q.query(`select 1 from app.payments where provider = 'stripe' and status = 'succeeded'`))).toHaveLength(2);
    expect(Math.abs(Date.parse((await mine()).periodEnd) - (end + DAY))).toBeLessThan(2000);
  });

  it("closes an unpaid page before opening another, and refuses while a payment is confirming", async () => {
    await start();
    await start();
    expect([...fake.sessions.values()].map((x) => x.status)).toEqual(["expired", "open"]);
    pay();
    await expect(start()).rejects.toMatchObject({ code: "conflict" });
  });

  it("cancelling stops renewal at Stripe; cancelling at Stripe shows here", async () => {
    await start();
    await handleStripeEvent(ev("invoice.paid", pay()));
    const id = (await mine()).id;
    await setSubscriptionCancel(fan, id, true);
    expect(fake.calls).toEqual(["update:true"]);
    await setSubscriptionCancel(fan, id, false);
    expect((await mine()).state).toBe("active");
    fake.subs.get("sub_1").status = "canceled";
    await handleStripeEvent(ev("customer.subscription.deleted", { id: "sub_1" }));
    expect(await mine()).toMatchObject({ state: "ending", renews: false });
    expect(await access()).toBe(true); // paid time is kept
    await expect(setSubscriptionCancel(fan, id, false)).rejects.toMatchObject({ code: "conflict" });
  });

  it("one fan can't change another fan's billing", async () => {
    await start();
    await handleStripeEvent(ev("invoice.paid", pay()));
    const id = (await mine()).id;
    const other = { id: s.memberId, role: "member", status: "active", aal: 1 } as Viewer;
    await expect(setSubscriptionCancel(other, id, true)).rejects.toMatchObject({ code: "not_found" });
    expect(fake.calls).toEqual([]);
    expect(await asViewer(other, (q) => q.query(`select 1 from app.stripe_memberships`))).toHaveLength(0);
    await expect(asViewer(fan, (q) => q.query(`update app.stripe_memberships set ended_at = now()`))).rejects.toMatchObject({ code: "42501" });
  });

  it("refunds count once, even when they arrive before the invoice", async () => {
    await start();
    const inv = pay();
    const refund = { id: "re_1", status: "succeeded", payment_intent: "pi_1", amount: inv.amount_paid, currency: "usd" };
    await handleStripeEvent(ev("refund.created", refund));
    await handleStripeEvent(ev("refund.updated", refund));
    expect(await creatorBalance(s.creatorIds.isadora)).toEqual({ available: 0, onHold: 0 });
  });

  it("a dispute holds the creator's share until it closes", async () => {
    await start();
    const inv = pay();
    await handleStripeEvent(ev("invoice.paid", inv));
    const d = { id: "dp_1", status: "needs_response", payment_intent: "pi_1" };
    await handleStripeEvent(ev("charge.dispute.created", d));
    expect((await creatorBalance(s.creatorIds.isadora)).onHold).toBeGreaterThan(0);
    await handleStripeEvent(ev("charge.dispute.closed", { ...d, status: "lost" }));
    expect(await creatorBalance(s.creatorIds.isadora)).toEqual({ available: 0, onHold: 0 });
  });

  it("stops billing before a renewal when the creator is no longer available", async () => {
    await start();
    const inv = pay();
    await handleStripeEvent(ev("invoice.paid", inv));
    await handleStripeEvent(ev("invoice.created", inv));
    expect(fake.calls).toEqual([]);
    await system((q) => q.query(`update app.users set status = 'suspended' where id = $1`, [s.creatorIds.isadora]));
    await handleStripeEvent(ev("invoice.created", inv));
    expect(fake.calls).toEqual(["cancel"]);
  });

  it("ignores invoices that aren't ours", async () => {
    fake.invoices.set("in_x", { id: "in_x", status: "paid", parent: { subscription_details: { subscription: "sub_other" } } });
    await handleStripeEvent(ev("invoice.paid", { id: "in_x" }));
    expect(await system((q) => q.query(`select 1 from app.payments where provider = 'stripe'`))).toHaveLength(0);
  });
});

describe("stripe webhook route", () => {
  const post = (provider: string, body: string, sig: string) =>
    POST(new Request("http://x/", { method: "POST", body, headers: { "stripe-signature": sig } }), { params: Promise.resolve({ provider }) });

  it("accepts only signed bodies, and is a 404 while payments are off", async () => {
    const body = JSON.stringify(ev("product.created", { id: "prod_1", object: "product" }));
    const good = stripe().webhooks.generateTestHeaderString({ payload: body, secret: SECRET });
    expect((await post("stripe", body, good)).status).toBe(200);
    expect((await post("stripe", body + " ", good)).status).toBe(400);
    expect((await post("stripe", body, "")).status).toBe(400);
    expect((await post("other", body, good)).status).toBe(404);
    vi.stubEnv("FEATURE_PAYMENTS", "off");
    _resetEnvCache();
    expect((await post("stripe", body, good)).status).toBe(404);
    await expect(start()).rejects.toMatchObject({ code: "forbidden" });
  });
});
