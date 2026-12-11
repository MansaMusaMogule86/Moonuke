import "server-only";
import Stripe from "stripe";
import { env } from "@/server/env";
import { AppError } from "@/server/errors";

/**
 * Stripe Connect SAMPLE: test mode, development only.
 *
 * Reference code, not the launch payment path. Stripe is excluded for adult
 * content (docs/DECISION_REGISTER.md, P-1), so this never runs in production
 * and never accepts a live key. The real engine (src/server/payments) is untouched.
 */

/** The sample exists only outside production builds. Every page, action and webhook checks this. */
export const sampleEnabled = () => env().NODE_ENV !== "production";

/** The platform keeps this share of each storefront sale (application fee on a destination charge). */
export const PLATFORM_FEE_PERCENT = 10;
export const applicationFee = (amountInCents: number) => Math.round((amountInCents * PLATFORM_FEE_PERCENT) / 100);

let client: Stripe | null = null;

/**
 * The single Stripe Client used for every Stripe request in the sample.
 * The API version is not set here: the SDK pins its own (2026-11-18.endive for stripe@23).
 */
export function stripeClient(): Stripe {
  if (!sampleEnabled()) throw new AppError("forbidden", "The Stripe sample is not available in production.");
  // PLACEHOLDER: put your TEST secret key in .env.local as STRIPE_SECRET_KEY=sk_test_...
  // (Stripe Dashboard → Developers → API keys, with the test/sandbox toggle on). Never commit it.
  const key = env().STRIPE_SECRET_KEY;
  if (!key) {
    throw new AppError("validation", "STRIPE_SECRET_KEY is missing. Add your Stripe test key (sk_test_…) to .env.local and restart the dev server.");
  }
  return (client ??= new Stripe(key));
}

/**
 * Webhook signing secrets. PLACEHOLDER: `stripe listen` prints one (whsec_…); put it in .env.local.
 * Snapshot events and thin events are separate destinations in the Dashboard, so each has its own secret.
 * With the Stripe CLI both use the same one.
 */
export function webhookSecret(kind: "snapshot" | "thin"): string {
  const name = kind === "thin" ? "STRIPE_THIN_WEBHOOK_SECRET" : "STRIPE_WEBHOOK_SECRET";
  const secret = env()[name];
  if (!secret) throw new AppError("validation", `${name} is missing. Run \`stripe listen\` and copy the whsec_… secret it prints into .env.local.`);
  return secret;
}
