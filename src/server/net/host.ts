import "server-only";
import { headers } from "next/headers";
import { hostnameOf } from "@/lib/crmHost";

/** True when this request came in on the CRM address (CRM_HOST). */
export async function onCrmHost(): Promise<boolean> {
  const crm = hostnameOf(process.env.CRM_HOST);
  return !!crm && hostnameOf((await headers()).get("host")) === crm;
}

/** Where the CRM lives: its own address in production, /crm locally. */
export function crmHref(): string {
  const crm = process.env.CRM_HOST?.trim();
  return crm ? `https://${crm}/crm` : "/crm";
}
