import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const hdrs = vi.hoisted(() => ({ value: null as string | null }));
vi.mock("next/headers", () => ({
  headers: async () => ({ get: (k: string) => (k.toLowerCase() === "x-return-path" ? hdrs.value : null) }),
  cookies: async () => ({ get: () => undefined }),
}));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT:${to}`);
  },
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));

import { requireViewer, signedOutDestination } from "@/server/auth/request";
import { sanitizeOAuthNext } from "@/server/services/googleAuth";
import { isSafeAuthorizedDeepLink, resolvePostLoginDestination } from "@/server/services/workspace";
import type { SeedResult } from "@/server/seed";
import { closePool, resetDb, viewer } from "./helpers";

let s: SeedResult;
beforeEach(async () => {
  hdrs.value = null;
  s = await resetDb();
});
afterAll(closePool);

describe("discovery return path (DF-01)", () => {
  it("signed-out visit to /discover redirects to sign-in carrying /discover", async () => {
    hdrs.value = "/discover";
    await expect(requireViewer("club.discover")).rejects.toThrow("REDIRECT:/signin?next=%2Fdiscover");
    hdrs.value = "/discover?category=music";
    expect(await signedOutDestination()).toBe("/signin?next=%2Fdiscover%3Fcategory%3Dmusic");
  });

  it("every other protected route keeps the plain /signin redirect", async () => {
    for (const p of ["/home", "/studio", "/library", "/account/security", "/owner", null]) {
      hdrs.value = p;
      expect(await signedOutDestination()).toBe("/signin");
    }
  });

  it("a forged or unsafe header can never produce an external redirect", async () => {
    for (const p of ["https://evil.com/discover", "//evil.com", "/\\discover"]) {
      hdrs.value = p;
      expect(await signedOutDestination()).toBe("/signin");
    }
  });

  it("an eligible fan lands on /discover after sign-in; generic sign-in still lands on /home", async () => {
    const fan = await viewer(s.memberId);
    expect(await resolvePostLoginDestination(fan, "/discover")).toBe("/discover");
    expect(await resolvePostLoginDestination(fan, "/discover?sort=newest")).toBe("/discover?sort=newest");
    expect(await resolvePostLoginDestination(fan)).toBe("/home");
    expect(await resolvePostLoginDestination(fan, null)).toBe("/home");
  });

  it("external, protocol-relative and role-gated destinations fall back to the default landing", async () => {
    const fan = await viewer(s.memberId);
    for (const bad of ["https://evil.com", "//evil.com/discover", "/\\evil.com", "/studio", "/owner", "/admin"]) {
      expect(await resolvePostLoginDestination(fan, bad)).toBe("/home");
    }
  });

  it("an account that cannot access the directory is not sent there", async () => {
    const fan = await viewer(s.memberId);
    const pending = { ...fan, status: "pending" as const };
    expect(isSafeAuthorizedDeepLink(pending, "/discover")).toBe(false);
    expect(await resolvePostLoginDestination(pending, "/discover")).toBe("/pending");
  });

  it("a pending two-step challenge keeps the destination through /signin/verify", async () => {
    const fan = await viewer(s.memberId);
    const challenged = { ...fan, mfa: "pending" as const };
    expect(await resolvePostLoginDestination(challenged, "/discover")).toBe("/signin/verify?next=%2Fdiscover");
  });

  it("Google OAuth keeps /discover and rejects unsafe values", () => {
    expect(sanitizeOAuthNext("/discover")).toBe("/discover");
    expect(sanitizeOAuthNext("https://evil.com")).toBeNull();
    expect(sanitizeOAuthNext("//evil.com")).toBeNull();
  });
});
