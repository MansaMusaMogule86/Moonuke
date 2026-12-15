import type Stripe from "stripe";
import { env } from "@/server/env";
import { log } from "@/server/log";
import { handleStripeEvent, STRIPE, stripe, stripeMembershipsEnabled } from "@/server/payments/stripe";
import { handlePayoutEvent } from "@/server/payments/stripePayouts";

export const dynamic = "force-dynamic";

/**
 * Payment webhook endpoint. While payments are off (and for unknown providers)
 * every request gets the same bare 404, with no hint that the route exists.
 * The signature is checked against the raw body before anything is read.
 */
export async function POST(req: Request, { params }: { params: Promise<{ provider: string }> }) {
  if (!stripeMembershipsEnabled() || (await params).provider !== STRIPE) return new Response("Not found", { status: 404 });
  let event: Stripe.Event;
  try {
    const body = await req.text();
    const signature = req.headers.get("stripe-signature") ?? "";
    const own = env().STRIPE_WEBHOOK_SECRET!;
    const connect = env().STRIPE_CONNECT_WEBHOOK_SECRET; // Stripe signs events about creators' accounts with their own secret
    try {
      event = stripe().webhooks.constructEvent(body, signature, own);
    } catch (e) {
      if (!connect) throw e;
      event = stripe().webhooks.constructEvent(body, signature, connect);
    }
  } catch {
    log("warn", "stripe.webhook_rejected");
    return new Response("Invalid signature", { status: 400 });
  }
  try {
    await (event.account ? handlePayoutEvent(event) : handleStripeEvent(event));
  } catch (e) {
    log("error", "stripe.webhook_failed", { event: event.id, type: event.type, message: e instanceof Error ? e.message : String(e) });
    return new Response("Try again", { status: 500 }); // Stripe retries
  }
  return Response.json({ received: true });
}
