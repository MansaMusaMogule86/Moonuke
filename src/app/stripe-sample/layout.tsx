import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { sampleEnabled } from "@/server/stripeSample/stripe";

export const metadata: Metadata = { title: "Stripe Connect sample", robots: { index: false } };
export const dynamic = "force-dynamic";

/** Shell for the Stripe Connect SAMPLE. The whole area is a 404 in production builds. */
export default function StripeSampleLayout({ children }: { children: ReactNode }) {
  if (!sampleEnabled()) notFound();
  return (
    <main className="mx-auto max-w-3xl px-5 py-10 text-ivory sm:py-14">
      <p role="note" className="rounded-[var(--radius-md)] border border-gold/35 bg-gold/[0.06] px-4 py-3 text-[13px] text-gold-soft">
        Stripe Connect sample: test mode, development only. No real money moves and this is not the launch payment path.
      </p>
      <nav aria-label="Sample" className="mt-6 flex gap-6 text-[14px]">
        <Link href="/stripe-sample" className="text-stone underline-offset-4 hover:text-ivory hover:underline">Seller dashboard</Link>
        <Link href="/stripe-sample/store" className="text-stone underline-offset-4 hover:text-ivory hover:underline">Storefront</Link>
      </nav>
      <div className="mt-8 space-y-10">{children}</div>
    </main>
  );
}
