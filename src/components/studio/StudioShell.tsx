"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { getWorkspaceCopy, type Locale } from "@/lib/i18n";

/**
 * Creator Studio workspace container.
 * Desktop navigation is rendered in the unified single left sidebar inside ClubShell.
 * On mobile viewports (< md), StudioShell renders a scrollable section strip beneath
 * the top header so every Creator Studio destination is reachable alongside the
 * Studio mobile bottom bar.
 */
type Section = {
  href: string;
  key: keyof ReturnType<typeof getWorkspaceCopy>["studioNav"];
  label: string;
  exact?: boolean;
};

export const STUDIO_SECTIONS: Section[] = [
  { href: "/studio", key: "overview", label: "Overview", exact: true },
  { href: "/studio/posts", key: "posts", label: "Posts" },
  { href: "/studio/vault", key: "mediaVault", label: "Media Vault" },
  { href: "/studio/messaging", key: "inbox", label: "Inbox" },
  { href: "/studio/blasts", key: "blasts", label: "Blasts" },
  { href: "/studio/analytics", key: "members", label: "Members" },
  { href: "/studio/tiers", key: "tiers", label: "Tiers" },
  { href: "/studio/earnings", key: "earnings", label: "Earnings" },
  { href: "/studio/referrals", key: "referrals", label: "Referrals" },
  { href: "/studio/notices", key: "notifications", label: "Notifications" },
  { href: "/studio/settings", key: "settings", label: "Settings" },
  { href: "/studio/participants", key: "participants", label: "Participants" },
];

function isActive(path: string, s: Section) {
  if (s.exact) return path === s.href;
  return path === s.href || path.startsWith(`${s.href}/`);
}

export function StudioShell({
  alias,
  locale = "en",
  children,
}: {
  alias: string;
  locale?: Locale;
  children: ReactNode;
}) {
  const path = usePathname();
  const copy = getWorkspaceCopy(locale);

  return (
    <>
      {/* Mobile: sticky section tabs under the header so all 12 Studio sections are accessible */}
      <nav
        aria-label={`${copy.studioWorkspaceBadge} — ${alias}`}
        className="sticky top-[68px] z-30 border-b border-line bg-ink/92 backdrop-blur-md md:hidden"
      >
        <ul className="flex gap-1 overflow-x-auto px-5 py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {STUDIO_SECTIONS.map((s) => {
            const active = isActive(path, s);
            return (
              <li key={s.href}>
                <Link
                  href={s.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "block whitespace-nowrap rounded-full px-3.5 py-1.5 text-[13px] transition-colors",
                    active ? "bg-gold/[0.12] text-gold-soft" : "text-stone hover:text-ivory",
                  )}
                >
                  {copy.studioNav[s.key]}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="smoke-minimal mx-auto flex w-full max-w-[1520px]">
        <div className="min-w-0 flex-1">{children}</div>
      </div>
    </>
  );
}
