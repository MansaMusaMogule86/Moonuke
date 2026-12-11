import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/layout/LegalPage";
import { brand } from "@/config/brand";

export const metadata: Metadata = { title: "Refunds", alternates: { canonical: `${brand.siteUrl}/refunds` } };

const mail = <a href={`mailto:${brand.supportEmail}`}>{brand.supportEmail}</a>;

export default function Page() {
  return (
    <LegalPage title="Refund and cancellation policy" updated="11 December 2026">
      <h2>Cancelling a membership</h2>
      <p>You can cancel a membership at any time from your account. It stays active until the end of the period you have already paid for, and it does not renew after that.</p>

      <h2>Refunds</h2>
      <p>Memberships and individual post purchases give immediate access to digital content, so payments are not refunded once access has been given, except where the law gives you that right.</p>
      <p>We will put it right if you were charged in error, charged twice, or charged after you cancelled. Write to {mail} with the email address on your account and the date of the charge.</p>

      <h2>If content is removed</h2>
      <p>If we remove a post you bought because it broke our <Link href="/content-policy">Content Policy</Link>, write to us and we will review the purchase.</p>

      <h2>Before you dispute a charge</h2>
      <p>Please contact us first at {mail}. Most problems are quicker to fix directly.</p>
    </LegalPage>
  );
}
