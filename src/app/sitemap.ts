import type { MetadataRoute } from "next";
import { brand } from "@/config/brand";
import { LEGAL_LINKS } from "@/config/navigation";
import { isIndexable } from "@/server/env";

export const dynamic = "force-dynamic";

// Public pages: the homepage and the policy pages. Creators and posts are members-only by design.
export default function sitemap(): MetadataRoute.Sitemap {
  return isIndexable() ? [{ url: `${brand.siteUrl}/` }, ...LEGAL_LINKS.map((l) => ({ url: `${brand.siteUrl}${l.href}` }))] : [];
}
