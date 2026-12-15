// Real membership payment in the Stripe SANDBOX, end to end: join, pay, renew,
// cancel, refund; then a creator's bank setup and withdrawal. Needs the internet and STRIPE_SECRET_KEY=sk_test_... in .env.local, so it is
// run by hand and is not part of `pnpm verify`. Uses the `<db>_e2e` database, never the dev one.
//   node scripts/e2e-stripe.mjs             (SHOTS=./screenshots to keep pictures)
//   node scripts/e2e-stripe.mjs --by-hand   (you fill in Stripe's payment page yourself; covers the whole path)
import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import { createRequire } from "node:module";
import { freshCode, devTotpSecretFor } from "./lib/totp.mjs";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const { Client } = require("pg");
const Stripe = require("stripe").default ?? require("stripe");
const axePath = require.resolve("axe-core/axe.min.js");

for (const line of fs.readFileSync(".env.local", "utf8").split(/\r?\n/)) {
  const m = /^([A-Z_]+)=(.*)$/.exec(line);
  if (m) process.env[m[1]] ??= m[2].replace(/^["']|["']$/g, "");
}
const KEY = process.env.STRIPE_SECRET_KEY ?? "";
if (!/^(sk|rk)_test_/.test(KEY)) throw new Error("STRIPE_SECRET_KEY must be a test key.");
const BY_HAND = process.argv.includes("--by-hand");
const SHOTS = process.env.SHOTS;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const PORT = 3217;
const BASE = `http://localhost:${PORT}`;
const db = new URL(process.env.DATABASE_URL);
db.pathname = `${db.pathname.replace(/_e2e$/, "")}_e2e`;
const SECRET = `whsec_${randomBytes(24).toString("hex")}`;
const CONNECT_SECRET = `whsec_${randomBytes(24).toString("hex")}`;
const env = { ...process.env, DATABASE_URL: db.href, APP_URL: BASE, CRM_HOST: "", FEATURE_PAYMENTS: "on", STRIPE_WEBHOOK_SECRET: SECRET, STRIPE_CONNECT_WEBHOOK_SECRET: CONNECT_SECRET, NODE_ENV: "development" };

const stripe = new Stripe(KEY);
const results = [];
const check = (name, ok, detail = "") => { results.push(!!ok); console.log(`${ok ? "✓" : "✗"} ${name}${ok || !detail ? "" : `\n    ${detail}`}`); };
const sent = new Set((await stripe.events.list({ limit: 100 })).data.map((e) => e.id)); // older events are not ours
let creatorAccount = null; // once set, that account's own events are delivered too
/** Stands in for Stripe's webhook delivery (localhost isn't reachable): fetch real events, sign them, post them. */
async function deliver() {
  await post(await stripe.events.list({ limit: 100 }), SECRET);
  if (creatorAccount) await post(await stripe.events.list({ limit: 100 }, { stripeAccount: creatorAccount }), CONNECT_SECRET);
}
async function post(list, secret) {
  for (const e of list.data.reverse()) {
    if (sent.has(e.id)) continue;
    const body = JSON.stringify(e);
    const r = await fetch(`${BASE}/api/payments/webhook/stripe`, { method: "POST", body, headers: { "stripe-signature": stripe.webhooks.generateTestHeaderString({ payload: body, secret }) } });
    if (r.ok) sent.add(e.id);
    else console.log(`  webhook ${e.type} → ${r.status}`);
  }
}
async function until(fn, ms = 60_000) {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 2000))) {
    await deliver();
    const v = await fn();
    if (v) return v;
  }
  return null;
}

const seed = spawnSync("pnpm -s db:seed", { shell: true, env, encoding: "utf8" });
if (seed.status !== 0) throw new Error(`seed failed\n${seed.stdout}${seed.stderr}`);
const server = spawn(process.execPath, [require.resolve("next/dist/bin/next"), "dev", "-p", String(PORT)], { env, stdio: ["ignore", "pipe", "pipe"] });
let serverLog = "";
server.stdout.on("data", (d) => (serverLog += d));
server.stderr.on("data", (d) => (serverLog += d));
const sql = new Client({ connectionString: db.href });
const browser = await chromium.launch();
let subscription = null;
let clock = null;
try {
  await sql.connect();
  const one = async (q, p = []) => (await sql.query(q, p)).rows[0] ?? null;
  for (let i = 0; i < 60 && !(await fetch(`${BASE}/api/health`).then((r) => r.ok, () => false)); i++) await new Promise((r) => setTimeout(r, 1000));

  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" })).newPage();
  page.setDefaultTimeout(60_000);
  const shot = async (n) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${n}.png` }); };
  const axe = async (label) => {
    await page.waitForTimeout(1400);
    await page.addScriptTag({ path: axePath });
    const r = await page.evaluate(() => window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } }));
    check(`axe ${label}`, r.violations.length === 0, r.violations.map((v) => `${v.id}: ${v.nodes[0].target}`).join("; "));
  };

  await page.goto(`${BASE}/signin`, { waitUntil: "networkidle" });
  await page.getByLabel("Email").fill("velvet@divafans.test");
  await page.getByLabel("Password").fill("divafans-dev-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL(/\/(home|discover)/);

  await page.goto(`${BASE}/c/isadora`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /^Subscribe · / }).first().click();
  const payButton = page.getByRole("dialog").getByRole("button", { name: /\$/ }).first();
  await payButton.waitFor();
  await axe("checkout sheet");
  await shot("1-sheet");
  await payButton.click();
  await page.waitForURL(/checkout\.stripe\.com/);
  check("the fan is sent to Stripe's payment page", true);
  const tier = await one(`select t.id, t.price_cents from app.tiers t join app.creators c on c.user_id = t.creator_id where c.handle = 'isadora' and t.kind = 'member'`);

  await page.waitForTimeout(5000);
  await shot("2-stripe");
  if (BY_HAND) {
    console.log(`PAY HERE within 10 minutes, card 4242 4242 4242 4242: ${page.url()}`);
  } else {
    // Stripe blocks scripted browsers on its payment page, so subscribe through the test API and link it like the webhook would.
    const { id: session } = await one(`select session_id as id from app.stripe_memberships`);
    const item = (await stripe.checkout.sessions.listLineItems(session)).data[0];
    const price = await stripe.prices.create({ currency: item.price.currency, unit_amount: item.price.unit_amount, recurring: { interval: "month" }, product_data: { name: item.description } });
    clock = await stripe.testHelpers.testClocks.create({ frozen_time: Math.floor(Date.now() / 1000) });
    const customer = await stripe.customers.create({ test_clock: clock.id, email: "fan@example.com", payment_method: "pm_card_visa", invoice_settings: { default_payment_method: "pm_card_visa" } });
    const sub = await stripe.subscriptions.create({ customer: customer.id, items: [{ price: price.id }] });
    await sql.query(`update app.stripe_memberships set subscription_id = $1`, [sub.id]);
    await stripe.checkout.sessions.expire(session);
  }

  const row = await until(() => one(`select * from app.stripe_memberships where subscription_id is not null and exists (select 1 from app.payments where provider = 'stripe' and status = 'succeeded')`), BY_HAND ? 600_000 : 60_000);
  subscription = row?.subscription_id ?? null;
  const first = await one(`select * from app.payments where provider = 'stripe'`);
  check("the signed webhook records the payment at the database price", first?.status === "succeeded" && first.amount_cents === tier.price_cents, JSON.stringify(first));
  const share = Number((await one(`select coalesce(abs(sum(amount_cents)), 0) as n from app.ledger_entries where payment_id = $1 and account like 'creator:%'`, [first.id])).n);
  check("the creator is credited 80%", share === tier.price_cents - Math.floor(tier.price_cents * 0.2), String(share));
  await page.goto(`${BASE}/library/memberships?checkout=done`, { waitUntil: "networkidle" });
  const mine = page.getByRole("article").filter({ hasText: "Renews every month" });
  check("the membership shows as renewing", (await mine.count()) === 1);
  await shot("3-membership");
  await axe("memberships, billed");
  await page.setViewportSize({ width: 390, height: 844 });
  await axe("memberships, billed (390)");
  await page.setViewportSize({ width: 1440, height: 900 });

  if (clock) {
    const ends = async () => (await one(`select current_period_end as t from app.subscriptions where fan_id = $1 and creator_id = $2 and status = 'active'`, [first.fan_id, first.creator_id])).t.getTime();
    const before = await ends();
    await stripe.testHelpers.testClocks.advance(clock.id, { frozen_time: clock.frozen_time + 32 * 86_400 });
    check("a month later Stripe renews it, recorded as its own payment", await until(async () => Number((await one(`select count(*) as n from app.payments where provider = 'stripe' and status = 'succeeded'`)).n) === 2, 120_000));
    const days = Math.round((await ends() - before) / 86_400_000);
    check("the renewal extends access by one billing month", days >= 28 && days <= 31, `${days} days`);
  }

  await mine.getByRole("button", { name: /Change card/ }).click();
  const portal = await page.waitForURL(/billing\.stripe\.com/, { timeout: 30_000 }).then(() => true, () => false);
  check("Stripe's card and invoice page opens", portal, portal ? "" : await mine.getByRole("alert").innerText().catch(() => "no message"));
  await page.goto(`${BASE}/library/memberships`, { waitUntil: "networkidle" });

  await mine.getByRole("button", { name: /Cancel membership/ }).click();
  await mine.getByRole("button", { name: "Yes, cancel" }).click();
  await page.getByText("Your membership will end at the close of this period").waitFor();
  check("cancelling here stops renewal at Stripe", (await stripe.subscriptions.retrieve(subscription)).cancel_at_period_end === true);

  await stripe.refunds.create({ payment_intent: first.provider_ref });
  check("a refund is recorded", await until(async () => (await one(`select status from app.payments where id = $1`, [first.id])).status === "refunded"));
  check("the books balance", Number((await one(`select coalesce(sum(amount_cents), 0) as n from app.ledger_entries`)).n) === 0);

  await stripe.subscriptions.cancel(subscription);
  subscription = null;
  check("a membership ended at Stripe is marked ended here", await until(() => one(`select 1 from app.stripe_memberships where ended_at is not null and subscription_id is not null`)));

  // ---- a creator sets up a bank account and withdraws
  await page.context().clearCookies();
  await page.goto(`${BASE}/signin`, { waitUntil: "networkidle" });
  await page.getByLabel("Email").fill("isadora@divafans.test");
  await page.getByLabel("Password").fill("divafans-dev-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL(/\/signin\/verify/);
  await page.getByLabel("Code").fill(await freshCode(devTotpSecretFor("isadora@divafans.test")));
  await page.getByRole("button", { name: "Verify" }).click();
  await page.waitForURL(/\/(studio|home|discover)/);
  const creator = first.creator_id;
  await page.goto(`${BASE}/studio/earnings`, { waitUntil: "networkidle" });
  await axe("earnings, no bank");
  await shot("5-earnings-no-bank");
  await page.getByLabel("Country you live in").selectOption("GB");
  await page.getByRole("button", { name: "Set up payouts" }).click();
  check("the creator is sent to Stripe's setup page", await page.waitForURL(/connect\.stripe\.com/, { timeout: 60_000 }).then(() => true, () => false));
  await page.waitForTimeout(4000);
  await shot("6-stripe-setup");
  const started = await one(`select * from app.creator_payout_accounts where creator_id = $1`, [creator]);
  check("starting setup verifies nobody", started && !started.kyc_verified && !started.payouts_enabled, JSON.stringify(started));

  // Stripe's setup page is for people, so use a ready-made test creator from here on.
  const who = { given_name: "Jenny", surname: "Rosen", email: "creator@example.com", phone: "+12015550123", date_of_birth: { day: 1, month: 1, year: 1901 }, address: { line1: "address_full_match", city: "San Francisco", state: "CA", postal_code: "94111", country: "us" }, id_numbers: [{ type: "us_ssn", value: "000000000" }] };
  const made = await stripe.v2.core.accounts.create({
    display_name: "Test creator", contact_email: "creator@example.com", contact_phone: who.phone, dashboard: "none",
    identity: { country: "us", entity_type: "individual", individual: who, attestations: { terms_of_service: { account: { date: new Date().toISOString(), ip: "8.8.8.8" } } } },
    defaults: { profile: { business_url: "https://accessible.stripe.com", product_description: "test" }, responsibilities: { fees_collector: "application", losses_collector: "application" } },
    configuration: { recipient: { capabilities: { stripe_balance: { stripe_transfers: { requested: true } } } } },
  });
  await stripe.accounts.createExternalAccount(made.id, { external_account: { object: "bank_account", country: "US", currency: "usd", routing_number: "110000000", account_number: "000123456789" } });
  await stripe.balanceSettings.update({ payments: { payouts: { schedule: { interval: "manual" } } } }, { stripeAccount: made.id });
  await sql.query(`update app.creator_payout_accounts set provider_account_ref = $2, residence_country = 'US' where creator_id = $1`, [creator, made.id]);
  creatorAccount = made.id;
  check("Stripe's webhook marks the creator ready", await until(() => one(`select 1 from app.creator_payout_accounts where creator_id = $1 and payouts_enabled and kyc_verified`, [creator]), 120_000));

  await stripe.paymentIntents.create({ amount: 10_000, currency: "usd", confirm: true, payment_method: "pm_card_bypassPending", automatic_payment_methods: { enabled: true, allow_redirects: "never" } });
  await sql.query(`insert into app.ledger_entries (txn_id, account, amount_cents, currency, memo) select t, a, n, 'USD', 'test earnings' from gen_random_uuid() t, (values ('creator:' || $1, 8000), ('provider_clearing', -8000)) v(a, n)`, [creator]);
  await page.goto(`${BASE}/studio/earnings`, { waitUntil: "networkidle" });
  check("the page shows the bank", (await page.getByRole("heading", { name: /STRIPE TEST BANK \(•••• 6789\)/ }).count()) === 1);
  await axe("earnings, ready");
  await page.setViewportSize({ width: 390, height: 844 });
  await axe("earnings, ready (390)");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByLabel(/^Amount/).fill("60.00");
  await page.getByRole("button", { name: "Request Withdrawal" }).click();
  check("the withdrawal is accepted", await page.getByText("is on its way").waitFor({ timeout: 60_000 }).then(() => true, () => false));
  await shot("7-withdrawal");
  const w = await one(`select * from app.payouts where creator_id = $1`, [creator]);
  check("Stripe has the transfer and the bank payout", w?.status === "processing" && /^tr_/.test(w.transfer_ref) && /^po_/.test(w.bank_payout_ref), JSON.stringify(w));
  check("it becomes paid when Stripe confirms", await until(async () => (await one(`select status from app.payouts where id = $1`, [w.id])).status === "paid", 120_000));
  check("exactly $60 left for the bank", (await stripe.payouts.list({ limit: 10 }, { stripeAccount: made.id })).data.map((p) => p.amount).join() === "6000");
  check("the books still balance", Number((await one(`select coalesce(sum(amount_cents), 0) as n from app.ledger_entries`)).n) === 0);
} catch (e) {
  check("run finished", false, String(e?.stack ?? e));
  console.log(serverLog.slice(-1500).replaceAll(KEY, "<key>"));
  const p = browser.contexts()[0]?.pages()[0];
  if (p && SHOTS) await p.screenshot({ path: `${SHOTS}/error.png`, timeout: 5000 }).catch(() => {});
} finally {
  if (subscription) await stripe.subscriptions.cancel(subscription).catch(() => {});
  if (clock) await stripe.testHelpers.testClocks.del(clock.id).catch(() => {});
  await browser.close();
  await sql.end();
  if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(server.pid), "/T", "/F"]);
  else server.kill();
}
console.log(`${results.filter(Boolean).length}/${results.length} checks`);
process.exit(results.every(Boolean) ? 0 : 1);
