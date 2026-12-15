import { afterEach, describe, expect, it, vi } from "vitest";

const req = vi.hoisted(() => ({ headers: {} as Record<string, string> }));
vi.mock("next/headers", () => ({
  headers: async () => ({ get: (k: string) => req.headers[k.toLowerCase()] ?? null }),
  cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }),
}));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT:${to}`);
  },
}));

import { signOutAction } from "@/server/actions/auth";
import { appUrl } from "@/server/env";
import { VERIFIED_OWNER_USER_IDS, type Viewer } from "@/server/auth/permissions";
import { resolvePostLoginDestination } from "@/server/services/workspace";

describe("sign-in destination for a platform owner", () => {
  const owner = { id: VERIFIED_OWNER_USER_IDS.OWNER_001, role: "owner", status: "active", mfa: "verified", aal: 2 } as Viewer;

  it("on the CRM address lands on the CRM, not the main site's owner area", async () => {
    vi.stubEnv("CRM_HOST", "crm.divafans.io");
    req.headers = { host: "localhost:3000", "x-forwarded-host": "crm.divafans.io" };
    expect(await resolvePostLoginDestination(owner)).toBe("/crm");
    expect(await resolvePostLoginDestination({ ...owner, mfa: "pending" })).toBe("/signin/verify");
  });

  it("on the main address is sent to the CRM address, where the owner areas live (A34)", async () => {
    vi.stubEnv("CRM_HOST", "crm.divafans.io");
    req.headers = { host: "www.divafans.io" };
    expect(await resolvePostLoginDestination(owner)).toBe("https://crm.divafans.io/crm");
  });

  it("without a CRM address lands on the owner area", async () => {
    vi.stubEnv("CRM_HOST", "");
    req.headers = { host: "localhost:3000" };
    expect(await resolvePostLoginDestination(owner)).toBe("/owner");
  });
});

afterEach(() => vi.unstubAllEnvs());

describe("sign-out destination", () => {
  it("on the CRM address lands on the CRM sign-in page (relative, so it stays on that host)", async () => {
    vi.stubEnv("CRM_HOST", "crm.divafans.io");
    req.headers = { host: "crm.divafans.io" };
    await expect(signOutAction()).rejects.toThrow(/^REDIRECT:\/signin$/);
  });

  it("on the main address lands on the website", async () => {
    vi.stubEnv("CRM_HOST", "crm.divafans.io");
    req.headers = { host: "www.divafans.io" };
    await expect(signOutAction()).rejects.toThrow(`REDIRECT:${appUrl()}/`);
  });

  it("right after a server-action redirect (internal Host, visitor's address in x-forwarded-host) it is still the CRM", async () => {
    vi.stubEnv("CRM_HOST", "crm.divafans.io");
    req.headers = { host: "localhost:3000", "x-forwarded-host": "crm.divafans.io" };
    await expect(signOutAction()).rejects.toThrow(/^REDIRECT:\/signin$/);
  });

  it("forged headers can never produce a redirect to another site", async () => {
    vi.stubEnv("CRM_HOST", "crm.divafans.io");
    const allowed = ["REDIRECT:/signin", `REDIRECT:${appUrl()}/`];
    const forged: Record<string, string>[] = [
      { host: "evil.example" },
      { host: "www.divafans.io", "x-forwarded-host": "evil.example", origin: "https://evil.example", referer: "https://evil.example/" },
      { host: "www.divafans.io", "x-forwarded-host": "crm.divafans.io, evil.example" },
      { host: "crm.divafans.io.evil.example" },
    ];
    for (const headers of forged) {
      req.headers = headers;
      const to = await signOutAction().then(() => "", (e: Error) => e.message);
      expect(allowed).toContain(to);
    }
  });

  it("without CRM_HOST every host lands on the website", async () => {
    vi.stubEnv("CRM_HOST", "");
    req.headers = { host: "crm.divafans.io" };
    await expect(signOutAction()).rejects.toThrow(`REDIRECT:${appUrl()}/`);
  });
});
