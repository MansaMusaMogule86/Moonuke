import { crmRoute, visitorHost } from "@/lib/crmHost";

const CRM = "crm.divafans.io";

describe("visitorHost", () => {
  const h = (o: Record<string, string>) => ({ get: (k: string) => o[k] ?? null });
  it("prefers the forwarded host (internal render after a server-action redirect), first value only", () => {
    expect(visitorHost(h({ host: "0.0.0.0:3000", "x-forwarded-host": "crm.divafans.io" }))).toBe("crm.divafans.io");
    expect(visitorHost(h({ host: "www.divafans.io", "x-forwarded-host": "CRM.divafans.io:443, evil.example" }))).toBe("crm.divafans.io");
    expect(visitorHost(h({ host: "www.divafans.io" }))).toBe("www.divafans.io");
  });
});

describe("CRM host gate", () => {
  it("passes everything when CRM_HOST is unset", () => {
    expect(crmRoute("www.divafans.io", "/crm", undefined)).toBe("pass");
    expect(crmRoute("localhost:3000", "/crm", "")).toBe("pass");
  });

  it("sends the CRM root to /crm and serves only CRM, owner areas and sign-in", () => {
    expect(crmRoute(CRM, "/", CRM)).toBe("home");
    expect(crmRoute("CRM.divafans.io:443", "/crm", CRM)).toBe("pass");
    for (const p of ["/crm/x", "/owner", "/owner/payouts", "/admin", "/admin/onboarding", "/signin", "/signin/verify", "/account/security", "/notifications", "/pending", "/brand/atmosphere-smoke.jpg"]) {
      expect(crmRoute(CRM, p, CRM)).toBe("pass");
    }
    for (const p of ["/discover", "/c/mira", "/studio", "/account", "/crmx", "/adminx", "/ownerx", "/brandx", "/divamira"]) {
      expect(crmRoute(CRM, p, CRM)).toBe("main");
    }
  });

  it("hides /crm on every other host and sends the owner areas to the CRM host (A34)", () => {
    expect(crmRoute("www.divafans.io", "/crm", CRM)).toBe("block");
    expect(crmRoute("www.divafans.io", "/crm/anything", CRM)).toBe("block");
    expect(crmRoute("www.divafans.io", "/crmx", CRM)).toBe("pass");
    for (const p of ["/admin", "/admin/security", "/owner", "/owner/payouts"]) expect(crmRoute("www.divafans.io", p, CRM)).toBe("crm");
    for (const p of ["/adminx", "/ownerx", "/discover", "/signin"]) expect(crmRoute("www.divafans.io", p, CRM)).toBe("pass");
  });
});
