/**
 * Single label-to-destination map for the public site. The desktop header, the
 * mobile menu and the footer all render from this list, so a label can never
 * point somewhere different depending on where it is shown.
 *
 * The member directory is gated: signed-out visitors keep the same destination
 * (/discover) but the label says what happens on click.
 */
export const DIRECTORY_HREF = "/discover";

export type NavId = "how" | "directory" | "creators" | "features";
export type NavItem = { id: NavId; href: string; label: string };

export const HOW_IT_WORKS: NavItem = { id: "how", href: "/#how-it-works", label: "How It Works" };
export const CREATOR_ACCESS: NavItem = { id: "creators", href: "/#creators", label: "Creator Access" };
export const FEATURES: NavItem = { id: "features", href: "/#features", label: "Features" };

export const DIRECTORY_LABEL_MEMBER = "Browse Creators";
export const DIRECTORY_LABEL_SIGNED_OUT = "Sign In to Browse";

/** The directory CTA for this visitor. `canBrowse` = signed in with directory access. */
export function directoryItem(canBrowse: boolean): NavItem {
  return {
    id: "directory",
    href: DIRECTORY_HREF,
    label: canBrowse ? DIRECTORY_LABEL_MEMBER : DIRECTORY_LABEL_SIGNED_OUT,
  };
}

/**
 * Primary navigation, in display order. Signed-out directory links are not
 * prefetched: the gated page would answer the prefetch with a plain redirect.
 */
export function primaryNav(canBrowse: boolean): readonly NavItem[] {
  return [HOW_IT_WORKS, directoryItem(canBrowse), CREATOR_ACCESS, FEATURES];
}

/** Policy pages. One list feeds the footer, the sign-up forms and the sitemap. */
export const LEGAL_LINKS = [
  { id: "terms", href: "/terms", label: "Terms" },
  { id: "privacy-policy", href: "/privacy", label: "Privacy Policy" },
  { id: "content-policy", href: "/content-policy", label: "Content Policy" },
  { id: "guidelines", href: "/guidelines", label: "Community Guidelines" },
  { id: "refunds", href: "/refunds", label: "Refunds" },
  { id: "contact", href: "/contact", label: "Contact" },
] as const;

/** Footer columns reuse the primary items; only footer-specific links are listed here. */
export function footerColumns(canBrowse: boolean) {
  return [
    {
      title: "Explore",
      links: [HOW_IT_WORKS, directoryItem(canBrowse), FEATURES, { id: "faq", href: "/#faq", label: "FAQ" }] as const,
    },
    {
      title: "Creators",
      links: [CREATOR_ACCESS, { id: "privacy", href: "/#privacy", label: "Privacy and control" }] as const,
    },
    {
      title: "Account",
      links: [
        { id: "login", href: "/signin", label: "Log in" },
        { id: "reset", href: "/forgot", label: "Reset password" },
        { id: "report", href: "/takedown", label: "Report content" },
      ] as const,
    },
    { title: "Legal", links: LEGAL_LINKS },
  ] as const;
}

/** Whether Next.js should prefetch this link (never the gated directory for signed-out visitors). */
export function shouldPrefetch(item: { id: string }, canBrowse: boolean): boolean | undefined {
  return item.id === "directory" && !canBrowse ? false : undefined;
}
