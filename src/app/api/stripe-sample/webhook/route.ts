import type Stripe from "stripe";
import { log } from "@/server/log";
import { saveSubscription } from "@/server/stripeSample/connect";
import { sampleEnabled, stripeClient, webhookSecret } from "@/server/stripeSample/stripe";

export const dynamic = "force-dynamic";

/**
 * Stripe Connect SAMPLE: webhook for regular ("snapshot") events on the PLATFORM account.
 * Subscriptions change after checkout (renewals, failed payments, cancellations in the
 * billing portal), so this handler is the only reliable source of subscription status.
 *
 * Local testing (prints the whsec_… secret for .env.local):
 *   stripe listen --forward-to localhost:3000/api/stripe-sample/webhook \
 *     --thin-events "v2.core.account[requirements].updated,v2.core.account[configuration.recipient].capability_status_updated" \
 *     --forward-thin-to localhost:3000/api/stripe-sample/webhook/thin
 */
export async function POST(req: Request) {
  if (!sampleEnabled()) return new Response("Not found", { status: 404 });

  // 1. Verify the signature against the RAW body. Anything unsigned or altered is rejected.
  let event: Stripe.Event;
  try {
    event = stripeClient().webhooks.constructEvent(await req.text(), req.headers.get("stripe-signature") ?? "", webhookSecret("snapshot"));
  } catch (e) {
    log("warn", "stripe_sample.webhook_rejected", { message: e instanceof Error ? e.message : String(e) });
    return new Response("Invalid signature", { status: 400 });
  }

  // 2. Act on the event type.
  switch (event.type) {
    // Created, upgraded, downgraded, quantity changed, paused/resumed, or set to cancel at period end.
    case "customer.subscription.created":
    case "customer.subscription.updated": {
      const sub = event.data.object;
      // The subscriber is a connected account (customer_account), which maps to a row in our table.
      if (sub.customer_account) {
        await saveSubscription(sub.customer_account, {
          id: sub.id,
          // Collection paused in the portal: keep the subscription but show it as paused.
          status: sub.pause_collection ? "paused" : sub.status,
          // Which plan they are on now (after an upgrade or downgrade).
          priceId: sub.items.data[0]?.price.id ?? null,
          // true = cancels at the end of the period; false again if they changed their mind.
          cancelAtPeriodEnd: sub.cancel_at_period_end,
        });
      }
      break;
    }
    // The subscription has ended: revoke access.
    case "customer.subscription.deleted": {
      const sub = event.data.object;
      if (sub.customer_account) await saveSubscription(sub.customer_account, { id: sub.id, status: null, priceId: null, cancelAtPeriodEnd: false });
      break;
    }
    // A storefront sale or a subscription checkout finished.
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded": {
      const session = event.data.object;
      // Some payment methods confirm later: only a paid session counts.
      if (session.payment_status !== "unpaid") {
        // TODO: fulfil the order here (grant access, email a receipt). The sample has nothing to deliver.
        log("info", "stripe_sample.checkout_paid", { session: session.id, mode: session.mode });
      }
      break;
    }
    case "invoice.paid":
    case "invoice.payment_failed":
      // TODO: tell the seller when a renewal fails. Stripe retries automatically and updates the subscription status above.
      log("info", "stripe_sample.invoice", { type: event.type, invoice: event.data.object.id });
      break;
    // Billing details changed in the portal. The sample stores none of them, so these are only logged.
    // TODO: if you keep a local copy of billing details, update it here (never use the billing email as a login).
    case "payment_method.attached":
    case "payment_method.detached":
    case "customer.updated":
    case "customer.tax_id.created":
    case "customer.tax_id.deleted":
    case "customer.tax_id.updated":
    case "billing_portal.configuration.created":
    case "billing_portal.configuration.updated":
    case "billing_portal.session.created":
      log("info", "stripe_sample.billing_event", { type: event.type });
      break;
    default:
      break;
  }

  // 3. Always answer 2xx quickly for a verified event, or Stripe will retry it.
  return Response.json({ received: true });
}
