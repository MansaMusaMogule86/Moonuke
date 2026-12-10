import { crmRoute, sharedCookieDomain } from "@/lib/crmHost";

const CRM = "crm.divafans.io";

describe("CRM host gate", () => {
  it("passes everything when CRM_HOST is unset", () => {
    expect(crmRoute("www.divafans.io", "/crm", undefined)).toBe("pass");
    expect(crmRoute("localhost:3000", "/crm", "")).toBe("pass");
  });

  it("sends the CRM root to /crm and serves only CRM, house console and sign-in", () => {
    expect(crmRoute(CRM, "/", CRM)).toBe("home");
    expect(crmRoute("CRM.divafans.io:443", "/crm", CRM)).toBe("pass");
    for (const p of ["/crm/x", "/signin", "/signin/verify", "/account/security", "/pending"]) {
      expect(crmRoute(CRM, p, CRM)).toBe("pass");
    }
    for (const p of ["/admin", "/admin/onboarding", "/discover", "/c/mira", "/studio", "/owner", "/owner/payouts", "/account", "/crmx", "/adminx", "/divamira"]) {
      expect(crmRoute(CRM, p, CRM)).toBe("main");
    }
  });

  it("hides /crm on every other host", () => {
    expect(crmRoute("www.divafans.io", "/crm", CRM)).toBe("block");
    expect(crmRoute("www.divafans.io", "/crm/anything", CRM)).toBe("block");
    expect(crmRoute("www.divafans.io", "/crmx", CRM)).toBe("pass");
    expect(crmRoute("www.divafans.io", "/admin", CRM)).toBe("pass");
  });
});

describe("sharedCookieDomain (A28)", () => {
  it("returns the parent domain shared by the main site and the CRM host", () => {
    expect(sharedCookieDomain("https://www.divafans.io", "crm.divafans.io")).toBe("divafans.io");
    expect(sharedCookieDomain("https://divafans.io", "CRM.divafans.io:443")).toBe("divafans.io");
  });
  it("shares nothing without a CRM host, across different domains, or on localhost/IPs", () => {
    expect(sharedCookieDomain("https://www.divafans.io", undefined)).toBeUndefined();
    expect(sharedCookieDomain("https://www.divafans.io", "crm.other.io")).toBeUndefined();
    expect(sharedCookieDomain("http://localhost:3000", "crm.localhost")).toBeUndefined();
    expect(sharedCookieDomain("http://127.0.0.1:3000", "127.0.0.1")).toBeUndefined();
    expect(sharedCookieDomain("not a url", "crm.divafans.io")).toBeUndefined();
  });
});
