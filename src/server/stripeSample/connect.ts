import "server-only";
import type Stripe from "stripe";
import { asViewer, system } from "@/server/db";
import { env } from "@/server/env";
import { AppError } from "@/server/errors";
import { applicationFee, stripeClient } from "./stripe";

/**
 * Stripe Connect SAMPLE service (test mode, development only). See ./stripe.ts.
 *
 * Model: a marketplace. The platform owns pricing and checkout (it is the
 * merchant of record), sellers are "recipient" connected accounts that receive
 * transfers, and each sale is a destination charge with an application fee.
 */

type Viewer = { id: string; aal?: 1 | 2 };
export type SampleAccountRow = {
  stripe_account_id: string;
  subscription_status: string | null;
  subscription_price_id: string | null;
  cancel_at_period_end: boolean;
};

const url = (path: string) => `${env().APP_URL}${path}`;

// ─────────────────────────────── 1. Connected accounts ───────────────────────────────

/** The signed-in user's row (user → connected account id, plus subscription status). RLS returns only their own. */
export function accountRow(viewer: Viewer): Promise<SampleAccountRow | undefined> {
  return asViewer(viewer, (q) =>
    q.one<SampleAccountRow>(
      `select stripe_account_id, subscription_status, subscription_price_id, cancel_at_period_end
         from app.stripe_sample_accounts where user_id = app.uid()`,
    ),
  );
}

/**
 * Create a connected account with the Accounts v2 API, then store user → account id.
 * No top-level `type`: v2 describes the account with independent settings instead.
 */
export async function createAccount(viewer: Viewer, displayName: string, contactEmail: string): Promise<string> {
  if (await accountRow(viewer)) throw new AppError("conflict", "You already have a connected account.");
  const account = await stripeClient().v2.core.accounts.create({
    display_name: displayName,
    contact_email: contactEmail,
    identity: { country: "us" },
    // Sellers get the lightweight Express dashboard.
    dashboard: "express",
    defaults: {
      responsibilities: {
        // The platform sets pricing and pays Stripe's fees…
        fees_collector: "application",
        // …and covers a seller's negative balance (needed for destination charges).
        losses_collector: "application",
      },
    },
    configuration: {
      // "customer": the platform can bill this same account (the subscription in step 6).
      customer: {},
      // "recipient": the account can receive transfers from the platform's sales.
      recipient: { capabilities: { stripe_balance: { stripe_transfers: { requested: true } } } },
    },
  });
  await asViewer(viewer, (q) =>
    q.query(`insert into app.stripe_sample_accounts (user_id, stripe_account_id) values (app.uid(), $1)`, [account.id]),
  );
  return account.id;
}

// ─────────────────────────────── 2. Onboarding ───────────────────────────────

/** A one-time Stripe-hosted onboarding link (v2 Account Links). Create a new one for every click. */
export async function onboardingUrl(accountId: string): Promise<string> {
  const link = await stripeClient().v2.core.accountLinks.create({
    account: accountId,
    use_case: {
      type: "account_onboarding",
      account_onboarding: {
        // (stripe@23 dropped the older `configurations` field: the link covers what the account has requested.)
        // Stripe sends the user here if the link expired; the page just offers the button again.
        refresh_url: url("/stripe-sample"),
        return_url: url(`/stripe-sample?accountId=${accountId}`),
      },
    },
  });
  return link.url;
}

/**
 * Onboarding status, always read live from Stripe (never stored).
 * v2 status paths only: `charges_enabled` / `payouts_enabled` are v1 fields.
 */
export async function accountStatus(accountId: string) {
  const account = await stripeClient().v2.core.accounts.retrieve(accountId, {
    include: ["configuration.recipient", "requirements"],
  });
  const transfers = account.configuration?.recipient?.capabilities?.stripe_balance?.stripe_transfers?.status;
  const requirements = account.requirements?.summary?.minimum_deadline?.status;
  return {
    displayName: account.display_name ?? accountId,
    /** True once the account can receive money from sales. */
    readyToReceivePayments: transfers === "active",
    /** True when Stripe is not waiting on any information from the seller. */
    onboardingComplete: requirements !== "currently_due" && requirements !== "past_due",
    transfersStatus: transfers ?? "not requested",
    requirementsStatus: requirements ?? "none",
  };
}

/** Every connected account on the platform (shown on the storefront). */
export async function listAccounts() {
  const page = await stripeClient().v2.core.accounts.list({ limit: 20 });
  return page.data.map((a) => ({ id: a.id, displayName: a.display_name ?? a.id }));
}

// ─────────────────────────────── 3. Products ───────────────────────────────

/**
 * Products live on the PLATFORM account (not on the connected account).
 * The product → seller mapping is kept in the product's metadata.
 */
export async function createProduct(accountId: string, name: string, description: string, priceInCents: number) {
  return stripeClient().products.create({
    name,
    ...(description && { description }),
    default_price_data: { unit_amount: priceInCents, currency: "usd" },
    metadata: { connected_account_id: accountId },
  });
}

/** All active storefront products that belong to a seller, with their price. */
export async function listProducts() {
  const page = await stripeClient().products.list({ active: true, limit: 100, expand: ["data.default_price"] });
  return page.data.flatMap((p) => {
    const price = p.default_price as Stripe.Price | null;
    const accountId = p.metadata.connected_account_id;
    if (!accountId || !price?.unit_amount) return [];
    return [{ id: p.id, name: p.name, description: p.description, accountId, unitAmount: price.unit_amount, currency: price.currency }];
  });
}

// ─────────────────────────────── 4. Charges ───────────────────────────────

/**
 * Hosted Checkout for one product, as a destination charge:
 * the customer pays the platform, Stripe moves the money to the seller, and
 * the platform keeps `application_fee_amount`. Price and seller are read from
 * Stripe on the server; nothing from the browser is trusted except the product id.
 */
export async function buyUrl(productId: string): Promise<string> {
  const client = stripeClient();
  const product = await client.products.retrieve(productId, { expand: ["default_price"] });
  const price = product.default_price as Stripe.Price | null;
  const destination = product.metadata.connected_account_id;
  if (!product.active || !destination || !price?.unit_amount) throw new AppError("not_found", "That product isn't for sale.");
  // Re-check the capability right before charging: requirements can change after onboarding.
  if (!(await accountStatus(destination)).readyToReceivePayments) {
    throw new AppError("forbidden", "This seller hasn't finished onboarding, so they can't be paid yet.");
  }
  const session = await client.checkout.sessions.create({
    mode: "payment",
    ui_mode: "hosted_page",
    billing_address_collection: "auto",
    phone_number_collection: { enabled: false },
    automatic_tax: { enabled: false },
    allow_promotion_codes: false,
    submit_type: "auto",
    integration_identifier: "hosted_web_0001",
    origin_context: "web",
    line_items: [{ price_data: { currency: price.currency, unit_amount: price.unit_amount, product: product.id }, quantity: 1 }],
    payment_intent_data: {
      application_fee_amount: applicationFee(price.unit_amount),
      transfer_data: { destination },
    },
    // No payment_method_types: Stripe picks the methods enabled in the Dashboard.
    success_url: url("/stripe-sample/success?session_id={CHECKOUT_SESSION_ID}"),
    cancel_url: url("/stripe-sample/store"),
  });
  if (!session.url) throw new AppError("conflict", "Stripe didn't return a checkout page.");
  return session.url;
}

// ─────────────────────────────── 5. Platform subscription ───────────────────────────────

const PLAN_LOOKUP_KEY = "divafans_sample_seller_plan";

/**
 * The price sellers subscribe to. Created once on the platform account and
 * found again by lookup key, so there is no price id to copy into .env.local.
 */
async function sellerPlanPriceId(): Promise<string> {
  const client = stripeClient();
  const found = await client.prices.list({ lookup_keys: [PLAN_LOOKUP_KEY], active: true, limit: 1 });
  if (found.data[0]) return found.data[0].id;
  const price = await client.prices.create({
    lookup_key: PLAN_LOOKUP_KEY,
    currency: "usd",
    unit_amount: 1900,
    recurring: { interval: "month" },
    product_data: { name: "Seller plan (sample)" },
  });
  return price.id;
}

/**
 * Hosted Checkout that subscribes the CONNECTED ACCOUNT to the platform's plan.
 * With v2 accounts the same acct_ id is the customer: `customer_account`, no separate Customer object.
 */
export async function subscribeUrl(accountId: string): Promise<string> {
  const session = await stripeClient().checkout.sessions.create({
    customer_account: accountId,
    mode: "subscription",
    ui_mode: "hosted_page",
    billing_address_collection: "auto",
    phone_number_collection: { enabled: false },
    automatic_tax: { enabled: false },
    allow_promotion_codes: false,
    submit_type: "auto",
    integration_identifier: "hosted_web_0001",
    origin_context: "web",
    payment_method_collection: "always",
    line_items: [{ price: await sellerPlanPriceId(), quantity: 1 }],
    success_url: url("/stripe-sample/success?session_id={CHECKOUT_SESSION_ID}"),
    cancel_url: url("/stripe-sample"),
  });
  if (!session.url) throw new AppError("conflict", "Stripe didn't return a checkout page.");
  return session.url;
}

/** Stripe's billing portal, where the seller changes plan, payment method or cancels. */
export async function billingPortalUrl(accountId: string): Promise<string> {
  const session = await stripeClient().billingPortal.sessions.create({
    customer_account: accountId,
    return_url: url("/stripe-sample"),
  });
  return session.url;
}

/**
 * Store what a subscription webhook told us. Runs without a viewer (Stripe is
 * the caller), so it uses system(); the row is found by the connected account id.
 * `status: null` clears the subscription (it was deleted).
 */
export function saveSubscription(accountId: string, sub: { id: string; status: string | null; priceId: string | null; cancelAtPeriodEnd: boolean }) {
  return system((q) =>
    q.query(
      `update app.stripe_sample_accounts
          set subscription_id = $2, subscription_status = $3, subscription_price_id = $4, cancel_at_period_end = $5, updated_at = now()
        where stripe_account_id = $1`,
      [accountId, sub.id, sub.status, sub.priceId, sub.cancelAtPeriodEnd],
    ),
  );
}
