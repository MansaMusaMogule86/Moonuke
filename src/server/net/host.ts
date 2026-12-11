import "server-only";
import { headers } from "next/headers";
import { hostnameOf } from "@/lib/crmHost";

/** True when this request came in on the CRM address (CRM_HOST). */
export async function onCrmHost(): Promise<boolean> {
  const crm = hostnameOf(process.env.CRM_HOST);
  if (!crm) return false;
  // The page after a server-action redirect is rendered through Next's internal request, whose Host is the
  // server's own; the visitor's address is then only in x-forwarded-host (Next fills it from Host on every request).
  // Presentation and same-host redirects only, never authorization: a forged value gains nothing.
  const h = await headers();
  return hostnameOf((h.get("x-forwarded-host") ?? h.get("host"))?.split(",")[0]) === crm;
}

/** Where the CRM lives: its own address in production, /crm locally. */
export function crmHref(): string {
  const crm = process.env.CRM_HOST?.trim();
  return crm ? `https://${crm}/crm` : "/crm";
}
