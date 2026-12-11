import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/layout/LegalPage";
import { brand } from "@/config/brand";

export const metadata: Metadata = { title: "Privacy Policy", alternates: { canonical: `${brand.siteUrl}/privacy` } };

const mail = <a href={`mailto:${brand.supportEmail}`}>{brand.supportEmail}</a>;

export default function Page() {
  return (
    <LegalPage title="Privacy Policy" updated="11 December 2026">
      <p>
        {brand.name} is operated by {brand.operator.legalName}. This page explains what we collect, why, and what you can ask us to do. Privacy requests: {mail}.
      </p>

      <h2>What we collect</h2>
      <ul>
        <li><strong>Account details.</strong> Your email address, the name you choose to show, and your password (stored only in a scrambled form we can&apos;t read). If you sign in with Google, we receive your email address from Google.</li>
        <li><strong>Your confirmation that you are 18 or older</strong> and that you accepted these policies, with the date.</li>
        <li><strong>What you do here.</strong> Creators you follow, memberships, purchases, posts, comments, likes, messages and reports.</li>
        <li><strong>Creators only.</strong> Your full name, your social profile links, your application, and the information used to check your identity and age. Where a post features other people, a record of their age and consent.</li>
        <li><strong>Security records.</strong> Sign-ins and failed attempts, with the time, a coded form of your IP address, an approximate region, and your browser and device type. We don&apos;t keep your full IP address or precise location.</li>
      </ul>
      <p>We do not use advertising or analytics trackers. The only cookies we set keep you signed in and remember your language.</p>

      <h2>What creators see about fans</h2>
      <p>Creators see the name you chose. They do not see your email address, your legal name or your payment details.</p>

      <h2>How we use it</h2>
      <ul>
        <li>to run your account and show you what you are entitled to see;</li>
        <li>to review creators and content, handle reports, and keep members safe;</li>
        <li>to protect accounts from misuse;</li>
        <li>to send service emails such as sign-in, security and account notices;</li>
        <li>to meet legal obligations.</li>
      </ul>
      <p>We do not sell your personal information.</p>

      <h2>Who else handles it</h2>
      <ul>
        <li>our hosting provider, which runs the servers the service and its database sit on;</li>
        <li>our email delivery provider, for service emails;</li>
        <li>Google, if you choose to sign in with Google;</li>
        <li>Telegram, which delivers new creator applications to our review team;</li>
        <li>our payment provider, once paid features are active. We don&apos;t store card numbers;</li>
        <li>authorities, where the law requires it, including reports about child safety.</li>
      </ul>

      <h2>Messages</h2>
      <p>Messages are between you and the creator. Automatic checks block certain content such as links and contact details. Our staff read a conversation only as part of a safety review, and each such access is logged.</p>

      <h2>How long we keep it</h2>
      <p>
        We keep your account information while your account is open. When you ask us to delete your account we remove it, except what we must keep to meet legal obligations or to deal with safety reports and disputes. Records of age and consent for published content, and material held for a child-safety report, are kept as the law requires.
      </p>

      <h2>Your choices</h2>
      <p>
        You can ask for a copy of your information, ask us to correct or delete it, or object to how we use it, by writing to {mail}. We answer within 30 days. Depending on where you live you may also have the right to complain to your data protection authority.
      </p>

      <h2>Changes</h2>
      <p>If we change this policy in a way that matters, we will tell you by email or in your account.</p>
    </LegalPage>
  );
}
