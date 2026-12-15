/**
 * Host gate for the owners' address (CRM_HOST, e.g. crm.divafans.io).
 * Pure so the proxy and tests share it. Routing only — never authorization:
 * every page still calls requireViewer.
 *
 * - On the CRM host only the CRM, the owner areas (/owner, /admin), their notifications and the sign-in/MFA pages
 *   are served; everything else is sent to the same page on the main site. "/" goes to /crm.
 * - On any other host /crm 404s, and the owner areas are sent to the CRM host (A34: owners
 *   work on one address, with a login separate from the main site's).
 * - Without CRM_HOST (local dev) everything is served on the normal host.
 */

/** Paths served on the CRM host. Sign-in, MFA challenge and MFA setup must stay reachable. */
const OWNER_AREA_PREFIXES = ["/owner", "/admin"];
/** Files from public/ that every page uses: the browser blocks images redirected to another address. */
const PUBLIC_FILES = ["/assets", "/brand", "/icons", "/images", "/manifest.webmanifest"];
const CRM_HOST_PREFIXES = ["/crm", ...OWNER_AREA_PREFIXES, "/signin", "/account/security", "/notifications", "/forgot", "/reset", "/pending", ...PUBLIC_FILES];

export type CrmRoute = "pass" | "home" | "main" | "block" | "crm";

const underPrefix = (path: string, prefix: string) => path === prefix || path.startsWith(`${prefix}/`);

/** Lowercased hostname without port. */
export function hostnameOf(hostHeader: string | null | undefined): string {
  return (hostHeader ?? "").trim().toLowerCase().replace(/:\d+$/, "");
}

/**
 * The address the visitor used. Next renders the page after a server-action redirect through an internal
 * request whose Host is the server's own (0.0.0.0:3000 in the container); the visitor's address is then only
 * in x-forwarded-host, which Next and the reverse proxy fill on every request. Routing and presentation only.
 */
export function visitorHost(headers: { get(name: string): string | null }): string {
  return hostnameOf((headers.get("x-forwarded-host") ?? headers.get("host"))?.split(",")[0]);
}

export function crmRoute(hostHeader: string | null | undefined, path: string, crmHost: string | undefined): CrmRoute {
  const crm = hostnameOf(crmHost);
  if (!crm) return "pass";
  if (hostnameOf(hostHeader) === crm) {
    if (path === "/") return "home";
    return CRM_HOST_PREFIXES.some((p) => underPrefix(path, p)) ? "pass" : "main";
  }
  if (underPrefix(path, "/crm")) return "block";
  return OWNER_AREA_PREFIXES.some((p) => underPrefix(path, p)) ? "crm" : "pass";
}

