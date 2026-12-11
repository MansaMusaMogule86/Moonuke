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
