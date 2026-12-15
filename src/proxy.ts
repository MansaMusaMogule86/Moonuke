import { NextResponse, type NextRequest } from "next/server";
import { RETURN_PATH_HEADER, returnPathFor } from "@/lib/safePath";
import { buildCsp } from "@/server/net/csp";
import { crmRoute, hostnameOf, visitorHost } from "@/lib/crmHost";

/**
 * Per-request CSP nonce. Runs before every page render (not static assets,
 * prefetches or /api — the media route sets its own stricter CSP).
 * This is NOT an authorization layer: every page and action enforces access
 * itself on the server.
 */
export function proxy(request: NextRequest) {
  const host = visitorHost(request.headers);
  const route = crmRoute(host, request.nextUrl.pathname, process.env.CRM_HOST);
  if (route === "home") return NextResponse.redirect(new URL("/crm", request.url));
  // Owner areas opened on the main site (old email links, bookmarks) continue on the owners' address.
  if (route === "crm") {
    return NextResponse.redirect(new URL(request.nextUrl.pathname + request.nextUrl.search, `https://${hostnameOf(process.env.CRM_HOST)}`));
  }
  // Club and other main-site pages linked from the CRM open on the main site.
  if (route === "main" && process.env.APP_URL) {
    return NextResponse.redirect(new URL(request.nextUrl.pathname + request.nextUrl.search, process.env.APP_URL));
  }

  const nonce = btoa(crypto.randomUUID());
  const csp = buildCsp(nonce, {
    dev: process.env.NODE_ENV === "development",
    https: (process.env.APP_URL ?? "").startsWith("https://"),
  });

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  // Remember the requested page so a signed-out visitor is sent back to it after
  // sign-in. Never trusted from the client; token URLs are never kept.
  requestHeaders.delete(RETURN_PATH_HEADER);
  const returnPath = returnPathFor(request.nextUrl.pathname, request.nextUrl.search);
  if (returnPath) requestHeaders.set(RETURN_PATH_HEADER, returnPath);
  requestHeaders.set("Content-Security-Policy", csp);

  // "block" renders the normal branded 404 by rewriting to a path that doesn't exist.
  const response =
    route === "block"
      ? NextResponse.rewrite(new URL("/_not-found-crm", request.url), { request: { headers: requestHeaders } })
      : NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  if (process.env.CRM_HOST && host === hostnameOf(process.env.CRM_HOST)) response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
}

export const config = {
  matcher: [
    {
      source: "/((?!api|_next/static|_next/image|favicon.ico|icon.png|apple-icon.png).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
