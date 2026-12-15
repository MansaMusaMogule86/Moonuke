/**
 * Host gate for the operations CRM subdomain (CRM_HOST, e.g. crm.divafans.io).
 * Pure so the proxy and tests share it. Routing only — never authorization:
 * every CRM page still calls requireViewer.
 *
 * - On the CRM host only the CRM and the sign-in/MFA pages
 *   are served; everything else is sent to the same page on the main site. "/" goes to /crm.
 * - On any other host /crm 404s, so the CRM has one address.
 * - Without CRM_HOST (local dev) /crm is served on the normal host.
 */

/** Paths served on the CRM host. Sign-in, MFA challenge and MFA setup must stay reachable. */
const CRM_HOST_PREFIXES = ["/crm", "/signin", "/account/security", "/forgot", "/reset", "/pending"];

export type CrmRoute = "pass" | "home" | "main" | "block";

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
  return underPrefix(path, "/crm") ? "block" : "pass";
}

/**
 * Parent domain shared by the main site and the CRM host (www.divafans.io + crm.divafans.io → divafans.io),
 * so one session cookie covers both addresses (decision A28). Undefined without a CRM host, on
 * localhost/IPs, or when the two hosts share no parent of at least two labels.
 * shortcut: no public-suffix list (sibling hosts under e.g. co.uk would yield "co.uk", which browsers reject), fine for divafans.io; add a PSL check before using a multi-label TLD.
 */
export function sharedCookieDomain(appUrl: string | undefined, crmHost: string | undefined): string | undefined {
  const crm = hostnameOf(crmHost);
  let app = "";
  try {
    app = new URL(appUrl ?? "").hostname.toLowerCase();
  } catch {
    return undefined;
  }
  if (!crm || !app || /^[\d.]+$/.test(app) || !app.includes(".")) return undefined;
  const a = app.split(".").reverse();
  const c = crm.split(".").reverse();
  const common: string[] = [];
  for (let i = 0; i < Math.min(a.length, c.length) && a[i] === c[i]; i++) common.push(a[i]);
  return common.length >= 2 ? common.reverse().join(".") : undefined;
}
