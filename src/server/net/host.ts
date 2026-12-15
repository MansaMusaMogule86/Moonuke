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

/** Origin of the owners' address, or "" when everything is served on one host (local dev). */
export function crmOrigin(): string {
  const crm = hostnameOf(process.env.CRM_HOST);
  return crm ? `https://${crm}` : "";
}

/** Origin of the main site for links out of the owners' address, or "" on one host. */
export function mainOrigin(): string {
  return crmOrigin() ? appUrl() : "";
}

/** Origin for links emailed to this visitor: the CRM address when they asked from it, else the main site. */
export async function linkOrigin(): Promise<string> {
  return (await onCrmHost()) ? crmOrigin() : appUrl();
}

/** Where the CRM lives: its own address in production, /crm locally. */
export function crmHref(): string {
  return `${crmOrigin()}/crm`;
}
