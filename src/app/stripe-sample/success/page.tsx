import Link from "next/link";
import { requireViewer } from "@/server/auth/request";

/**
 * Where Stripe sends the customer after checkout. This page only says thank you:
 * a customer may never reach it, so anything that must happen after a payment
 * belongs in the webhook (src/app/api/stripe-sample/webhook/route.ts).
 */
export default async function StripeSampleSuccess() {
  await requireViewer();
  return (
    <>
      <h1 className="font-display text-[32px] leading-tight">Thank you</h1>
      <p className="text-[15px] text-stone">Stripe is confirming your payment. This was a test-mode checkout, so no real money moved.</p>
      <p className="text-[14px]">
        <Link href="/stripe-sample/store" className="text-gold underline underline-offset-4">Back to the storefront</Link>
      </p>
    </>
  );
}
