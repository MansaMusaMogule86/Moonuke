import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/crm" }));
import { OwnerWorkspaceTabs } from "@/components/owner/OwnerWorkspaceTabs";

const html = (crmBase?: string) => renderToStaticMarkup(createElement(OwnerWorkspaceTabs, { crmBase }));

it("on a separate CRM address the owner header has no link to the main site's login", () => {
  const separate = html("https://crm.example.com");
  expect(separate).not.toContain("Club");
  for (const path of ["/owner", "/admin", "/crm"]) expect(separate).toContain(`href="https://crm.example.com${path}"`);
  expect(html()).toContain('href="/discover"'); // one address, one login: Club works
});
