import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/layout/LegalPage";
import { brand } from "@/config/brand";

export const metadata: Metadata = { title: "Community Guidelines", alternates: { canonical: `${brand.siteUrl}/guidelines` } };

const mail = <a href={`mailto:${brand.supportEmail}`}>{brand.supportEmail}</a>;

export default function Page() {
  return (
    <LegalPage title="Community Guidelines" updated="11 December 2026">
      <p>The short version of how to be a good member of {brand.name}. The full rules are in the <Link href="/content-policy">Content Policy</Link> and the <Link href="/terms">Terms</Link>.</p>
      <ul>
        <li><strong>18 and over.</strong> You must be 18 or older to hold an account.</li>
        <li><strong>Keep it clean.</strong> No nudity or sexually explicit content, and don&apos;t ask creators for it.</li>
        <li><strong>Be respectful.</strong> No harassment, threats or hate, in comments or in messages.</li>
        <li><strong>Keep it here.</strong> Don&apos;t share contact details, links or other payment services in messages.</li>
        <li><strong>Respect creators&apos; work.</strong> Don&apos;t copy, record or share members-only posts.</li>
        <li><strong>Be yourself.</strong> No impersonation. Creators see the name you chose, not your legal name.</li>
        <li><strong>Report what&apos;s wrong.</strong> Use Report on any post, profile, message or comment. Reports are confidential.</li>
        <li><strong>You&apos;re in control.</strong> Block anyone, and opt out of Blasts at any time.</li>
      </ul>
      <p>Need help? {mail}.</p>
    </LegalPage>
  );
}
