import { log } from "@/server/log";
import { accountStatus } from "@/server/stripeSample/connect";
import { sampleEnabled, stripeClient, webhookSecret } from "@/server/stripeSample/stripe";

export const dynamic = "force-dynamic";

/**
 * Stripe Connect SAMPLE: webhook for "thin" events about CONNECTED ACCOUNTS (required for v2 accounts).
 * A thin event carries only an id and a type; the details are fetched from Stripe afterwards.
 *
 * Dashboard setup: Developers → Webhooks → Add destination → Events from "Connected accounts" →
 * advanced options → Payload style "Thin" → select the two v2 account events handled below.
 * Local testing: see the `stripe listen` command in ../route.ts.
 */
export async function POST(req: Request) {
  if (!sampleEnabled()) return new Response("Not found", { status: 404 });
  const client = stripeClient();

  // 1. Verify the signature against the RAW body and parse the thin event.
  let notification;
  try {
    notification = client.parseEventNotification(await req.text(), req.headers.get("stripe-signature") ?? "", webhookSecret("thin"));
  } catch (e) {
    log("warn", "stripe_sample.thin_webhook_rejected", { message: e instanceof Error ? e.message : String(e) });
    return new Response("Invalid signature", { status: 400 });
  }

  // 2. Fetch the full event, then act on its type.
  const event = await client.v2.core.events.retrieve(notification.id);
  switch (event.type) {
    // Stripe needs new or updated information from the seller (rules change over time).
    case "v2.core.account[requirements].updated":
    // The seller's ability to receive transfers changed (for example active → restricted).
    case "v2.core.account[configuration.recipient].capability_status_updated": {
      // related_object is the connected account the event is about.
      const accountId = event.related_object.id;
      // The dashboard reads this status live from Stripe, so there is nothing to store.
      // TODO: email the seller a fresh onboarding link when onboardingComplete turns false.
      const status = await accountStatus(accountId);
      log("info", "stripe_sample.account_changed", { type: event.type, account: accountId, ...status });
      break;
    }
    default:
      break;
  }

  return Response.json({ received: true });
}
