import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/layout/LegalPage";
import { brand } from "@/config/brand";

export const metadata: Metadata = { title: "Content Policy", alternates: { canonical: `${brand.siteUrl}/content-policy` } };

const mail = <a href={`mailto:${brand.supportEmail}`}>{brand.supportEmail}</a>;

export default function Page() {
  return (
    <LegalPage title="Content Policy" updated="11 December 2026">
      <p>This policy applies to everyone who posts, messages or comments on {brand.name}, and to everything on it: posts, paid posts, messages, profile images and profile text.</p>

      <h2>What {brand.name} is for</h2>
      <p>Creators in fashion, fitness, music, beauty, gaming, lifestyle and art sharing their work with the people who support them.</p>

      <h2>Not allowed</h2>
      <ul>
        <li><strong>Adult content.</strong> No nudity and no sexually explicit content, anywhere on {brand.name}. We don&apos;t accept creators whose linked social profiles contain it.</li>
        <li><strong>Anyone under 18,</strong> in any content, and anything that sexualises or endangers minors. We report child sexual abuse material to the authorities.</li>
        <li><strong>Content shared without consent.</strong> Everyone who appears must have agreed to appear.</li>
        <li><strong>Impersonation</strong> or a false identity.</li>
        <li><strong>Harassment, threats or hate.</strong></li>
        <li><strong>Spam, scams and fraud.</strong></li>
        <li><strong>Content you don&apos;t own</strong> or don&apos;t have the right to sell.</li>
        <li><strong>Anything illegal.</strong></li>
        <li><strong>Taking members elsewhere.</strong> No links, contact details, other apps or other payment services in messages.</li>
      </ul>
      <p>If you&apos;re not sure whether something is allowed, ask us before you post: {mail}.</p>

      <h2>How we check</h2>
      <ul>
        <li>Creators join by invitation only. Our team reads every application and confirms the creator&apos;s identity before a profile is published.</li>
        <li>Every post that contains an uploaded photo or video is reviewed by our team before any member can see it.</li>
        <li>Members can report any post, profile, message or comment. Reports about a possible minor, content shared without consent or illegal content hide the post at once while we review it.</li>
        <li>Anyone, with or without an account, can file a notice on the <Link href="/takedown">Report content</Link> page. We act on valid notices within 48 hours, and a file we remove can&apos;t be uploaded again.</li>
      </ul>

      <h2>What happens if the rules are broken</h2>
      <p>Content is refused or removed. Accounts can be suspended or closed. Creators are told the reason and can appeal.</p>

      <h2>Contact</h2>
      <p>Questions about this policy: {mail}.</p>
    </LegalPage>
  );
}
