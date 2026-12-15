import { afterAll, afterEach, beforeEach, expect, it, vi } from "vitest";
import type { SeedResult } from "@/server/seed";
import type { Viewer } from "@/server/auth/permissions";

// An in-memory Stripe Connect: accounts, transfers and bank payouts. Signatures and errors use the real SDK.
const fake = vi.hoisted(() => ({
  accounts: new Map<string, any>(), transfers: [] as any[], payouts: [] as any[], n: 0,
  fail: {} as Record<string, "refuse" | "timeout" | undefined>, funds: "available",
}));
vi.mock("stripe", async (orig) => {
  const Real = ((await orig()) as any).default;
  const trip = (what: string) => {
    if (fake.fail[what] === "refuse") throw new Real.errors.StripeInvalidRequestError({ type: "invalid_request_error", message: "no" });
    if (fake.fail[what] === "timeout") throw new Real.errors.StripeConnectionError({ type: "api_error", message: "timeout" });
  };
  return {
    default: class {
      static errors = Real.errors;
      webhooks = new Real("sk_test_unit").webhooks;
      v2 = {
        core: {
          accounts: {
            create: async (p: any) => {
              const a = { id: `acct_unit000${++fake.n}`, params: p, default_currency: "gbp", payouts_enabled: false, capabilities: { transfers: "inactive" }, external_accounts: { data: [] as any[] } };
              fake.accounts.set(a.id, a);
              return a;
            },
          },
          accountLinks: { create: async (p: any) => ({ url: `https://connect.stripe.test/${p.account}` }) },
        },
      };
      balanceSettings = { update: async (p: any, o: any) => void (fake.accounts.get(o.stripeAccount).schedule = p.payments.payouts.schedule.interval) };
      accounts = { retrieve: async (id: string) => fake.accounts.get(id), createLoginLink: async (id: string) => ({ url: `https://connect.stripe.test/login/${id}` }) };
      transfers = {
        retrieve: async (id: string) => fake.transfers.find((t) => t.id === id),
        list: async (p: any) => ({ data: fake.transfers.filter((t) => t.transfer_group === p.transfer_group) }),
        create: async (p: any) => {
          trip("transfer");
          const t = { id: `tr_${++fake.n}`, ...p, reversed: false, destination_payment: `py_${fake.n}` };
          fake.transfers.push(t);
          trip("after_transfer");
          return t;
        },
        createReversal: async (id: string) => { trip("reversal"); fake.transfers.find((t) => t.id === id).reversed = true; },
      };
      charges = { retrieve: async () => ({ balance_transaction: { status: fake.funds, net: 4000, currency: "gbp" } }) };
      payouts = {
        retrieve: async (id: string) => fake.payouts.find((p) => p.id === id),
        list: async (_: any, o: any) => ({ data: fake.payouts.filter((p) => p.account === o.stripeAccount) }),
        create: async (p: any, o: any) => {
          trip("payout");
          const x = { id: `po_${++fake.n}`, ...p, account: o.stripeAccount, status: "pending", arrival_date: 1_800_000_000 };
          fake.payouts.push(x);
          return x;
        },
      };
    },
  };
});

import { POST } from "@/app/api/payments/webhook/[provider]/route";
import { _resetEnvCache } from "@/server/env";
import { applyEvent, attachProviderRef, createPayment, creatorBalance } from "@/server/payments/engine";
import { updatePlatformFinancialConfig } from "@/server/payments/descriptors";
import { stripe } from "@/server/payments/stripe";
import { payoutDashboardUrl, payoutSetupUrl, refreshCreatorPayouts, settleOpenWithdrawals, withdraw } from "@/server/payments/stripePayouts";
import { asViewer, closePool, resetDb, system } from "./helpers";

const CONNECT = "whsec_connect_test";
let s: SeedResult;
let diva: Viewer;

beforeEach(async () => {
  s = await resetDb();
  vi.stubEnv("FEATURE_PAYMENTS", "on");
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_unit");
  vi.stubEnv("STRIPE_WEBHOOK_SECRET", "whsec_unit_test");
  vi.stubEnv("STRIPE_CONNECT_WEBHOOK_SECRET", CONNECT);
  _resetEnvCache();
  Object.assign(fake, { transfers: [], payouts: [], fail: {}, funds: "available" });
  fake.accounts.clear();
  diva = { id: s.creatorIds.isadora, role: "creator", status: "active", aal: 1 } as Viewer;
});
afterEach(() => { vi.unstubAllEnvs(); _resetEnvCache(); });
afterAll(closePool);

const uk = { country: "GB", entityType: "individual" as const };
const row = () => system((q) => q.one<any>(`select * from app.creator_payout_accounts where creator_id = $1`, [diva.id]));
const payoutRow = () => system((q) => q.one<any>(`select * from app.payouts where creator_id = $1 order by created_at desc limit 1`, [diva.id]));
const books = async () => Number((await system((q) => q.one<{ n: string }>(`select coalesce(sum(amount_cents), 0) as n from app.ledger_entries`)))!.n);
const bank = (last4: string) => ({ id: `ba_${last4}`, bank_name: "Test Bank", last4, currency: "gbp", default_for_currency: true });
/** The creator finishes Stripe's page. */
const finish = (last4 = "2345") => Object.assign([...fake.accounts.values()].at(-1), { payouts_enabled: true, capabilities: { transfers: "active" }, external_accounts: { data: [bank(last4)] } });
async function ready() {
  await payoutSetupUrl(diva, uk);
  finish();
  await refreshCreatorPayouts(diva.id);
  await updatePlatformFinancialConfig({ settlementHoldDays: 0 });
  const p = await createPayment({ kind: "tip", fanId: s.memberId, creatorId: diva.id, targetId: null, amountCents: 10000, currency: "USD", provider: "mock", idempotencyKey: "sale:isadora:100" }, { testing: true });
  await attachProviderRef(p.id, "ref_1", { testing: true });
  await applyEvent("mock", { eventId: "ev_1", type: "payment.succeeded", providerRef: "ref_1", amountCents: 10000, currency: "USD" }, "{}", { testing: true });
}
let key = 0;
const ask = (amountCents = 6000) => withdraw(diva, { amountCents, currency: "USD", idempotencyKey: `key_${++key}` });
const event = (type: string, object: any, account: string, secret = CONNECT) => {
  const body = JSON.stringify({ id: `evt_${++fake.n}`, object: "event", type, account, data: { object } });
  const signature = stripe().webhooks.generateTestHeaderString({ payload: body, secret });
  return POST(new Request("http://x/api", { method: "POST", body, headers: { "stripe-signature": signature } }), { params: Promise.resolve({ provider: "stripe" }) });
};

it("starting setup never verifies anyone; only Stripe's answer enables payouts", async () => {
  await system((q) => q.query(`update app.creator_verifications set status = 'submitted' where user_id = $1`, [diva.id]));
  const url = await payoutSetupUrl(diva, uk);
  expect(url).toContain("acct_unit");
  expect(await row()).toMatchObject({ kyc_verified: false, payouts_enabled: false, bank_name: null });
  expect([...fake.accounts.values()][0]).toMatchObject({ schedule: "manual", params: { identity: { country: "gb" } } });
  finish();
  await refreshCreatorPayouts(diva.id);
  expect(await row()).toMatchObject({ kyc_verified: true, payouts_enabled: true, masked_account: "•••• 2345", currency: "GBP" });
  // Our own creator approval is a separate decision, and withdrawals need both.
  expect((await system((q) => q.one<any>(`select status from app.creator_verifications where user_id = $1`, [diva.id]))).status).toBe("submitted");
  await expect(ask()).rejects.toMatchObject({ message: expect.stringContaining("creator verification") });
});

it("creators can't write their own payout account, and fans can't open one", async () => {
  await payoutSetupUrl(diva, uk);
  await expect(asViewer(diva, (q) => q.query(`update app.creator_payout_accounts set kyc_verified = true, payouts_enabled = true`))).rejects.toThrow(/permission denied/);
  await expect(asViewer(diva, (q) => q.query(`insert into app.creator_payout_accounts (creator_id, residence_country, provider_account_ref, currency) values (app.uid(), 'GB', 'acct_mine123', 'GBP')`))).rejects.toThrow(/permission denied/);
  const fan = { id: s.memberId, role: "member", status: "active", aal: 1 } as Viewer;
  await expect(payoutSetupUrl(fan, uk)).rejects.toMatchObject({ code: "forbidden" });
  await expect(withdraw(fan, { amountCents: 6000, currency: "USD", idempotencyKey: "fan_key" })).rejects.toMatchObject({ code: "forbidden" });
  expect(await asViewer(fan, (q) => q.query(`select * from app.creator_payout_accounts`))).toHaveLength(0);
});

it("is closed while payments are off, and unsupported countries join the waitlist", async () => {
  await expect(payoutSetupUrl(diva, { ...uk, country: "MA" })).rejects.toMatchObject({ code: "validation" });
  expect(await system((q) => q.one(`select 1 from app.creator_monetization_waitlist where creator_id = $1`, [diva.id]))).toBeTruthy();
  vi.stubEnv("FEATURE_PAYMENTS", "off");
  _resetEnvCache();
  await expect(payoutSetupUrl(diva, uk)).rejects.toMatchObject({ code: "forbidden" });
  await expect(ask()).rejects.toMatchObject({ code: "forbidden" });
  expect(fake.accounts.size).toBe(0);
});

it("sends the money once and shows paid only when the bank payment is confirmed", async () => {
  await ready();
  expect(await ask()).toBe("processing");
  expect(fake.transfers).toMatchObject([{ amount: 6000, currency: "usd" }]);
  expect(fake.payouts).toMatchObject([{ amount: 4000, currency: "gbp", destination: "ba_2345" }]);
  expect(await creatorBalance(diva.id)).toEqual({ available: 2000, onHold: 0 });
  await refreshCreatorPayouts(diva.id);
  expect(await payoutRow()).toMatchObject({ status: "processing", bank_payout_ref: fake.payouts[0].id });

  fake.payouts[0].status = "paid";
  const account = fake.payouts[0].account;
  expect((await event("payout.paid", fake.payouts[0], account, "whsec_wrong")).status).toBe(400);
  expect((await event("payout.paid", fake.payouts[0], "acct_someoneelse")).status).toBe(200);
  expect((await payoutRow()).status).toBe("processing");
  for (let i = 0; i < 2; i++) expect((await event("payout.paid", fake.payouts[0], account)).status).toBe(200);
  expect((await payoutRow()).status).toBe("paid");
  expect([fake.transfers.length, fake.payouts.length, await books()]).toEqual([1, 1, 0]);

  // The bank returns it days later: everything comes back, once.
  fake.payouts[0].status = "failed";
  for (let i = 0; i < 2; i++) await event("payout.failed", fake.payouts[0], account);
  expect((await payoutRow()).status).toBe("failed");
  expect(fake.transfers[0].reversed).toBe(true);
  expect(await creatorBalance(diva.id)).toEqual({ available: 8000, onHold: 0 });
  expect(await books()).toBe(0);
});

it("a refused transfer or bank payment puts the money back", async () => {
  await ready();
  fake.fail = { transfer: "refuse" };
  await expect(ask()).rejects.toMatchObject({ message: expect.stringContaining("balance was not reduced") });
  fake.fail = { payout: "refuse" };
  await expect(ask()).rejects.toMatchObject({ code: "conflict" });
  expect(fake.transfers).toMatchObject([{ reversed: true }]);
  expect(await creatorBalance(diva.id)).toEqual({ available: 8000, onHold: 0 });
  expect(await books()).toBe(0);
});

it("a timeout keeps the money reserved and the retry never sends twice", async () => {
  await ready();
  fake.fail = { after_transfer: "timeout" }; // Stripe made the transfer but we never heard back
  expect(await ask()).toBe("processing");
  expect(await creatorBalance(diva.id)).toEqual({ available: 2000, onHold: 0 });
  fake.fail = {};
  fake.funds = "pending";
  await settleOpenWithdrawals();
  expect([fake.transfers.length, fake.payouts.length]).toEqual([1, 0]);
  fake.funds = "available";
  await Promise.all([settleOpenWithdrawals(), settleOpenWithdrawals()]);
  expect([fake.transfers.length, fake.payouts.length]).toEqual([1, 1]);
});

it("a give-back interrupted halfway finishes later instead of paying again", async () => {
  await ready();
  fake.fail = { payout: "refuse", reversal: "timeout" };
  expect(await ask()).toBe("processing");
  fake.transfers[0].reversed = true; // it had gone through
  fake.fail = {};
  await settleOpenWithdrawals();
  expect(fake.payouts).toHaveLength(0);
  expect((await payoutRow()).status).toBe("failed");
  expect(await creatorBalance(diva.id)).toEqual({ available: 8000, onHold: 0 });
});

it("changing the bank needs the password, pauses withdrawals, and can't redirect one already on its way", async () => {
  await ready();
  await expect(payoutDashboardUrl(diva, "wrong-password")).rejects.toMatchObject({ code: "forbidden" });
  expect(await payoutDashboardUrl(diva, "divafans-dev-password")).toContain("/login/acct_unit");
  fake.funds = "pending";
  await ask(5000);
  finish("9999");
  await expect(ask(5000)).rejects.toMatchObject({ message: expect.stringContaining("24 hours") });
  expect(await row()).toMatchObject({ masked_account: "•••• 9999" });
  expect((await system((q) => q.one<any>(`select data from app.notifications where user_id = $1 order by available_at desc limit 1`, [diva.id]))).data.title).toContain("9999");
  fake.funds = "available";
  await settleOpenWithdrawals();
  expect(fake.payouts).toMatchObject([{ destination: "ba_2345" }]);
});
