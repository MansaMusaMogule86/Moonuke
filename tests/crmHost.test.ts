import { crmRoute } from "@/lib/crmHost";

const CRM = "crm.divafans.io";

describe("CRM host gate", () => {
  it("passes everything when CRM_HOST is unset", () => {
    expect(crmRoute("www.divafans.io", "/crm", undefined)).toBe("pass");
    expect(crmRoute("localhost:3000", "/crm", "")).toBe("pass");
  });

  it("sends the CRM root to /crm and serves only CRM, house console and sign-in", () => {
    expect(crmRoute(CRM, "/", CRM)).toBe("home");
    expect(crmRoute("CRM.divafans.io:443", "/crm", CRM)).toBe("pass");
    for (const p of ["/crm/x", "/admin", "/admin/onboarding", "/signin", "/signin/verify", "/account/security", "/pending"]) {
      expect(crmRoute(CRM, p, CRM)).toBe("pass");
    }
    for (const p of ["/discover", "/c/mira", "/studio", "/owner", "/owner/payouts", "/account", "/crmx", "/adminx", "/divamira"]) {
      expect(crmRoute(CRM, p, CRM)).toBe("block");
    }
  });

  it("hides /crm on every other host", () => {
    expect(crmRoute("www.divafans.io", "/crm", CRM)).toBe("block");
    expect(crmRoute("www.divafans.io", "/crm/anything", CRM)).toBe("block");
    expect(crmRoute("www.divafans.io", "/crmx", CRM)).toBe("pass");
    expect(crmRoute("www.divafans.io", "/admin", CRM)).toBe("pass");
  });
});
