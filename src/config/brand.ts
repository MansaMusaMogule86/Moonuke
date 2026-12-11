/**
 * Single source of truth for the product's identity.
 * To rebrand, change this file (and the logo files under public/images/brand,
 * plus the app icons in src/app, if the mark changes). Nothing else in the app should
 * hard-code the name, domain, or sender identity.
 */
export const brand = {
  /** Display name used in prose, titles and emails. */
  name: "DivaFans",
  /** Short descriptor that follows the name in the homepage title. */
  descriptor: "Your World. Your Fans. Your Rules.",
  tagline: "Memberships, posts and conversations with the creators you follow",
  /** Meta and social description. */
  description: "Memberships for fashion, fitness, music, beauty, gaming, lifestyle and art creators and their fans.",
  /**
   * Public canonical origin for SEO and social metadata (metadataBase, canonical,
   * robots, sitemap). Operational links (invitations, emails) use APP_URL instead.
   */
  siteUrl: "https://www.divafans.io",
  /** Social preview card (public/og-divafans.jpg). */
  ogImage: { url: "/og-divafans.jpg", width: 1200, height: 630, type: "image/jpeg", alt: "DivaFans — Your World. Your Fans. Your Rules." },
  /** Wordmark letters, rendered in Bodoni capitals. */
  wordmark: { text: "DIVA FANS" },
  /**
   * Approved logo art on a transparent background: render with the `logo-art` utility.
   * `logo` is the full lockup with its empty margin trimmed; `monogram` is the DF mark cropped from it.
   * Both derive from public/images/brand/diva-fans-logo.png (see docs/ASSETS.md); the -clear files turn its black into transparency.
   */
  logo: { src: "/images/brand/diva-fans-logo-clear.png", width: 1081, height: 877 },
  monogram: { src: "/images/brand/diva-fans-monogram-clear.png", width: 738, height: 738 },
  /** The company that operates the service. Shown on the policy and contact pages only, never the owners' own names. */
  operator: { legalName: "ADAMAS Talent & Media LLC", jurisdiction: "Wyoming, USA", address: ["30 N Gould St, Ste R", "Sheridan, WY 82801", "United States"] },
  /** Public contact address for members, creators, legal and privacy requests. */
  supportEmail: "support@divafans.io",
  /** How the platform owner is referred to in the UI. */
  houseName: "The House",
  /** Default sender display name for transactional email. */
  emailSenderName: "DivaFans",
  /**
   * Issuer label shown in authenticator apps for new MFA enrolments.
   * It is a label only: existing enrolments keep their old label and their codes still work.
   */
  mfaIssuer: "DivaFans",
  /** Prefix for cookie and storage keys. Kept from the old name: changing it signs everyone out. */
  cookiePrefix: "mk",
} as const;

export const pageTitle = (page?: string) => (page ? `${page} | ${brand.name}` : `${brand.name} | ${brand.descriptor}`);
