import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/layout/LegalPage";
import { brand } from "@/config/brand";

export const metadata: Metadata = { title: "Terms", alternates: { canonical: `${brand.siteUrl}/terms` } };

const mail = <a href={`mailto:${brand.supportEmail}`}>{brand.supportEmail}</a>;

export default function Page() {
  return (
    <LegalPage title="Terms of Service" updated="11 December 2026">
      <p>
        {brand.name} is operated by {brand.operator.legalName}, a company registered in {brand.operator.jurisdiction} (&ldquo;we&rdquo;, &ldquo;us&rdquo;). These terms apply to everyone who uses {brand.name}. By creating an account you agree to them, and to the <Link href="/privacy">Privacy Policy</Link>, the <Link href="/content-policy">Content Policy</Link> and the <Link href="/guidelines">Community Guidelines</Link>.
      </p>

      <h2>1. Who can use {brand.name}</h2>
      <p>
        You must be at least 18 years old, and able to enter a binding contract where you live, to create or use an account. This is a condition of holding an account. We may ask you to confirm your age and may close accounts that don&apos;t meet this condition.
      </p>
      <p>One person, one account. Keep your password private; you are responsible for what happens under your account. Tell us at once if you think someone else has used it.</p>

      <h2>2. What {brand.name} is</h2>
      <p>
        {brand.name} is a membership platform. Creators publish posts and offer memberships; fans follow creators, join memberships and message creators where the creator allows it. Creators join by invitation after we review their application. Fans see creators&apos; profiles after signing in.
      </p>

      <h2>3. Memberships and purchases</h2>
      <ul>
        <li>Following a creator is free.</li>
        <li>Paid memberships and individual post purchases are offered at prices set by each creator and shown before you pay.</li>
        <li>A membership renews each month until you cancel. You can cancel at any time from your account; you keep access until the end of the period you have paid for.</li>
        <li>Refunds are described in the <Link href="/refunds">Refund policy</Link>.</li>
        <li>Paid features are switched on only once our payment provider is active. Until then, nothing on {brand.name} can be charged for.</li>
      </ul>

      <h2>4. Rules for everyone</h2>
      <p>
        You agree to follow the <Link href="/content-policy">Content Policy</Link> and the <Link href="/guidelines">Community Guidelines</Link>. In particular: no nudity or sexually explicit content, nothing involving anyone under 18, nothing shared without consent, no harassment, no impersonation, and no moving members to other apps or payment services.
      </p>
      <p>Members-only content is for your personal viewing. Don&apos;t copy, record, share or resell it.</p>

      <h2>5. Creators</h2>
      <p>If you publish on {brand.name}, you confirm that:</p>
      <ul>
        <li>you are 18 or older and the person you told us you are;</li>
        <li>you own, or have permission to publish and sell, everything you post;</li>
        <li>every person who appears in your content is 18 or older and has agreed to appear, and you will show us proof if we ask;</li>
        <li>your content contains no nudity or sexually explicit material and follows the Content Policy;</li>
        <li>your content is lawful where you live and where it is offered.</li>
      </ul>
      <p>
        You keep ownership of your content. You give us permission to host it, show it to the members entitled to see it, and use your profile name and public preview material to present your profile on {brand.name}.
      </p>
      <p>
        Your share of earnings, the platform fee and the payout schedule are confirmed with you in writing before your profile goes live. Payouts are made through our payment provider and may require you to complete that provider&apos;s identity checks.
      </p>

      <h2>6. Review and removal</h2>
      <p>
        We review content before and after publication. We may refuse, remove or restrict content, and suspend or close accounts, where these terms or our policies are broken or where the law requires it. Creators are told why and can appeal.
      </p>

      <h2>7. Reporting</h2>
      <p>
        Use Report on any post, profile, message or comment. If you don&apos;t have an account, use the <Link href="/takedown">Report content</Link> form.
      </p>

      <h2>8. Closing your account</h2>
      <p>You can stop using {brand.name} at any time and ask us to delete your account by writing to {mail}.</p>

      <h2>9. Changes</h2>
      <p>We may update these terms. If a change is significant we will tell you by email or in your account before it takes effect.</p>

      <h2>10. Contact</h2>
      <p>
        Questions about these terms: {mail}. Company details are on the <Link href="/contact">Contact</Link> page.
      </p>
    </LegalPage>
  );
}
