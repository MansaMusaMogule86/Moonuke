/**
 * Host gate for the operations CRM subdomain (CRM_HOST, e.g. crm.divafans.io).
 * Pure so the proxy and tests share it. Routing only — never authorization:
 * every CRM page still calls requireViewer.
 *
 * - On the CRM host only the CRM, the house console and the sign-in/MFA pages
 *   are served; everything else is sent to the same page on the main site. "/" goes to /crm.
 * - On any other host /crm 404s, so the CRM has one address.
 * - Without CRM_HOST (local dev) /crm is served on the normal host.
 */

/** Paths served on the CRM host. Sign-in, MFA challenge and MFA setup must stay reachable. */
const CRM_HOST_PREFIXES = ["/crm", "/admin", "/signin", "/account/security", "/forgot", "/reset", "/pending"];

export type CrmRoute = "pass" | "home" | "main" | "block";

const underPrefix = (path: string, prefix: string) => path === prefix || path.startsWith(`${prefix}/`);

/** Lowercased hostname without port. */
export function hostnameOf(hostHeader: string | null | undefined): string {
  return (hostHeader ?? "").trim().toLowerCase().replace(/:\d+$/, "");
}

export function crmRoute(hostHeader: string | null | undefined, path: string, crmHost: string | undefined): CrmRoute {
  const crm = hostnameOf(crmHost);
  if (!crm) return "pass";
  if (hostnameOf(hostHeader) === crm) {
    if (path === "/") return "home";
    return CRM_HOST_PREFIXES.some((p) => underPrefix(path, p)) ? "pass" : "main";
  }
  return underPrefix(path, "/crm") ? "block" : "pass";
}
