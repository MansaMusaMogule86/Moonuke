import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/layout/LegalPage";
import { brand } from "@/config/brand";

export const metadata: Metadata = { title: "Contact", alternates: { canonical: `${brand.siteUrl}/contact` } };

const mail = <a href={`mailto:${brand.supportEmail}`}>{brand.supportEmail}</a>;

export default function Page() {
  return (
    <LegalPage title="Contact" updated="11 December 2026">
      <p>The quickest way to reach us is by email: {mail}. We read it every day.</p>
      <ul>
        <li><strong>Account, membership or billing help:</strong> {mail}</li>
        <li><strong>Legal, copyright and privacy requests:</strong> {mail}</li>
        <li><strong>Reporting content:</strong> use the <Link href="/takedown">Report content</Link> form. You don&apos;t need an account.</li>
      </ul>

      <h2>Company</h2>
      <p>
        {brand.name} is operated by {brand.operator.legalName}, registered in {brand.operator.jurisdiction}.
      </p>
      <address className="mt-4 not-italic">
        {brand.operator.legalName}
        {brand.operator.address.map((line) => (
          <span key={line} className="block">{line}</span>
        ))}
      </address>
    </LegalPage>
  );
}
