import "server-only";
import { headers } from "next/headers";
import { appUrl } from "@/server/env";
import { hostnameOf, visitorHost } from "@/lib/crmHost";

/** True when this request came in on the CRM address (CRM_HOST). */
export async function onCrmHost(): Promise<boolean> {
  const crm = hostnameOf(process.env.CRM_HOST);
  if (!crm) return false;
  // Presentation and same-host redirects only, never authorization: a forged value gains nothing.
  return visitorHost(await headers()) === crm;
}

/** Where the CRM lives: its own address in production, /crm locally. */
/** Origin for links emailed to this visitor: the CRM address when they asked from it, else the main site. */
export async function linkOrigin(): Promise<string> {
  return (await onCrmHost()) ? `https://${hostnameOf(process.env.CRM_HOST)}` : appUrl();
}

export function crmHref(): string {
  const crm = process.env.CRM_HOST?.trim();
  return crm ? `https://${crm}/crm` : "/crm";
}
