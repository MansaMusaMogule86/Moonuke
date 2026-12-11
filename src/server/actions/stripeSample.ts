"use server";

import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { requireViewer } from "@/server/auth/request";
import { isAppError } from "@/server/errors";
import { hit, LIMITS } from "@/server/services/rateLimit";
import * as connect from "@/server/stripeSample/connect";
import { sampleEnabled } from "@/server/stripeSample/stripe";

/**
 * Server actions for the Stripe Connect SAMPLE (/stripe-sample; test mode, development only).
 * Plain <form action> handlers: each one validates, checks the viewer, rate-limits,
 * calls the service and redirects (to Stripe, or back with ?error= / ?notice=).
 */

const HOME = "/stripe-sample";

/** Gate + viewer, shared by every action. */
async function start() {
  if (!sampleEnabled()) notFound();
  return requireViewer();
}

/** Rate-limit, run a step and send the user on; expected failures (and Stripe's own messages) come back as ?error=. */
async function go(viewer: { id: string }, back: string, step: () => Promise<string>): Promise<never> {
  let to: string;
  try {
    await hit(`stripe-sample:${viewer.id}`, LIMITS.stripeSample);
    to = await step();
  } catch (e) {
    // StripeError messages are written for developers and are safe to show in this dev-only sample.
    const stripeError = e instanceof Error && e.constructor.name.startsWith("Stripe");
    if (!isAppError(e) && !stripeError) throw e;
    to = `${back}?error=${encodeURIComponent((e as Error).message)}`;
  }
  redirect(to);
}

/** The viewer's own connected account id, from the database (never from the form). */
async function ownAccountId(viewer: { id: string }): Promise<string> {
  const row = await connect.accountRow(viewer);
  if (!row) notFound();
  return row.stripe_account_id;
}

const accountInput = z.object({ displayName: z.string().trim().min(2).max(80), contactEmail: z.email() });

export async function createAccountAction(fd: FormData) {
  const viewer = await start();
  const input = accountInput.safeParse({ displayName: fd.get("displayName"), contactEmail: fd.get("contactEmail") });
  if (!input.success) redirect(`${HOME}?error=${encodeURIComponent("Enter a name (2–80 characters) and a valid email.")}`);
  await go(viewer, HOME, async () => {
    await connect.createAccount(viewer, input.data.displayName, input.data.contactEmail);
    return `${HOME}?notice=${encodeURIComponent("Connected account created. Next: onboard to collect payments.")}`;
  });
}

export async function onboardAction() {
  const viewer = await start();
  await go(viewer, HOME, async () => connect.onboardingUrl(await ownAccountId(viewer)));
}

const productInput = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500),
  // Typed in dollars, stored in cents. Stripe's minimum charge is $0.50.
  price: z.coerce.number().min(0.5).max(10_000),
});

export async function createProductAction(fd: FormData) {
  const viewer = await start();
  const input = productInput.safeParse({ name: fd.get("name"), description: fd.get("description") ?? "", price: fd.get("price") });
  if (!input.success) redirect(`${HOME}?error=${encodeURIComponent("Enter a product name and a price between $0.50 and $10,000.")}`);
  await go(viewer, HOME, async () => {
    await connect.createProduct(await ownAccountId(viewer), input.data.name, input.data.description, Math.round(input.data.price * 100));
    return `${HOME}?notice=${encodeURIComponent("Product created. It's now on the storefront.")}`;
  });
}

export async function buyAction(fd: FormData) {
  const viewer = await start();
  const productId = z.string().regex(/^prod_[A-Za-z0-9]+$/).safeParse(fd.get("productId"));
  if (!productId.success) notFound();
  await go(viewer, `${HOME}/store`, () => connect.buyUrl(productId.data));
}

export async function subscribeAction() {
  const viewer = await start();
  await go(viewer, HOME, async () => connect.subscribeUrl(await ownAccountId(viewer)));
}

export async function billingPortalAction() {
  const viewer = await start();
  await go(viewer, HOME, async () => connect.billingPortalUrl(await ownAccountId(viewer)));
}
