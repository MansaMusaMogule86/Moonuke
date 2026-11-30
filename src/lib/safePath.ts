/**
 * Internal return-path helpers shared by the proxy, sign-in/sign-up pages, the
 * Google OAuth routes and the post-login resolver. Pure and dependency-free so
 * it can run in the proxy, on the server and in tests.
 *
 * A "return path" is only ever a same-origin, path-relative URL. Whether the
 * signed-in viewer may actually open it is decided separately by
 * `isSafeAuthorizedDeepLink` (src/server/services/workspace.ts).
 */

/** Request header the proxy sets so server code knows which page was requested. */
export const RETURN_PATH_HEADER = "x-return-path";

const MAX_LENGTH = 512;

/** Paths whose URL contains a credential: never copied into a return path. */
const TOKEN_PREFIXES = ["/invite/", "/reset/", "/verify-email/"];

/** Returns the trimmed path when it is a safe internal path, otherwise null. */
export function sanitizeInternalPath(raw: string | null | undefined): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_LENGTH) return null;
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) return null;
  if (/[\x00-\x1F\x7F]/.test(trimmed)) return null;
  // Disallow characters that could be used for injection (e.g., pipe or quote)
  if (/["|]/.test(trimmed)) return null;
  // Allow only typical URL path characters
  if (/[^A-Za-z0-9\/\-._~?=&%]/.test(trimmed)) return null;
  return trimmed;
}
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_LENGTH) return null;
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) return null;
  if (/[\x00-\x1F\x7F]/.test(trimmed)) return null;
  // Disallow characters that could be used for injection (e.g., pipe or quote)
  if (/["|]/.test(trimmed)) return null;
  // Allow only typical URL path characters
  if (/[^A-Za-z0-9\/\-._~?=&%]/.test(trimmed)) return null;
  return trimmed;
}
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_LENGTH) return null;
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) return null;
  if (/[\x00-\x1F\x7F]/.test(trimmed)) return null;
  // Disallow characters that could be used for injection (e.g., pipe or quote)\n  if (/[\"|]/.test(trimmed)) return null;
  if (/[^A-Za-z0-9\/\-._~?=&%]/.test(trimmed)) return null;
  return trimmed;
}
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_LENGTH) return null;
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) return null;
  if (/[\x00-\x1F\x7F]/.test(trimmed)) return null;
  return trimmed;
}

/** The return path to remember for a request, or null when none should be kept. */
export function returnPathFor(pathname: string, search = ""): string | null {
  if (TOKEN_PREFIXES.some((p) => pathname.startsWith(p))) return null;
  return sanitizeInternalPath(`${pathname}${search}`);
}

/** True when the (sanitised) path is the member directory or one of its filtered views. */
export function isDiscoveryPath(path: string | null | undefined): boolean {
  const safe = sanitizeInternalPath(path);
  if (!safe) return false;
  const pathname = safe.split("?")[0].split("#")[0];
  return pathname === "/discover" || pathname.startsWith("/discover/");
}

/** `/signin` URL that returns to `next` after authentication (plain `/signin` when none). */
export function signInHref(next: string | null | undefined): string {
  const safe = sanitizeInternalPath(next);
  return safe ? `/signin?next=${encodeURIComponent(safe)}` : "/signin";
}
