import { fireEvent, render, screen, within } from "@testing-library/react";
import { Closing } from "@/components/home/Closing";
import { Discover } from "@/components/home/Discover";
import { ForCreators } from "@/components/home/ForCreators";
import { Hero } from "@/components/home/Hero";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { primaryNav } from "@/config/navigation";
import {
  isDiscoveryPath,
  RETURN_PATH_HEADER,
  returnPathFor,
  sanitizeInternalPath,
  signInHref,
} from "@/lib/safePath";

const hrefsOf = (name: string, scope?: HTMLElement) =>
  (scope ? within(scope) : screen).getAllByRole("link", { name }).map((a) => a.getAttribute("href"));

describe("return-path safety (DF-01)", () => {
  it("keeps only same-origin internal paths", () => {
    expect(sanitizeInternalPath("/discover")).toBe("/discover");
    expect(sanitizeInternalPath("/discover?category=music")).toBe("/discover?category=music");
    const bad = ["https://evil.com", "//evil.com", "/\\evil.com", "javascript:alert(1)", "discover", "", null, undefined, "/a\nb", "/" + "a".repeat(600)];
    for (const b of bad) expect(sanitizeInternalPath(b as string)).toBeNull();
  });

  it("recognises the directory and its filtered views only", () => {
    expect(isDiscoveryPath("/discover")).toBe(true);
    expect(isDiscoveryPath("/discover?q=a")).toBe(true);
    expect(isDiscoveryPath("/discovery")).toBe(false);
    expect(isDiscoveryPath("/home")).toBe(false);
    expect(isDiscoveryPath("//discover")).toBe(false);
  });

  it("builds sign-in links that carry the destination, and a plain one otherwise", () => {
    expect(signInHref("/discover")).toBe("/signin?next=%2Fdiscover");
    expect(signInHref("/discover?category=music")).toBe("/signin?next=%2Fdiscover%3Fcategory%3Dmusic");
    expect(signInHref(null)).toBe("/signin");
    expect(signInHref("https://evil.com")).toBe("/signin");
  });

  it("never remembers credential URLs as a return path", () => {
    expect(returnPathFor("/discover", "?q=x")).toBe("/discover?q=x");
    for (const p of ["/invite/abc123", "/reset/abc123", "/verify-email/abc123"]) expect(returnPathFor(p, "")).toBeNull();
    expect(RETURN_PATH_HEADER).toBe("x-return-path");
  });
});

describe("single navigation map (DF-03)", () => {
  const expected = [
    ["How It Works", "/#how-it-works"],
    ["Sign In to Browse", "/discover"],
    ["Creator Access", "/#creators"],
    ["Features", "/#features"],
  ] as const;

  it("uses the required labels and destinations", () => {
    expect(primaryNav(false).map((n) => [n.label, n.href])).toEqual(expected);
    expect(primaryNav(true)[1]).toMatchObject({ label: "Browse Creators", href: "/discover" });
  });

  it("footer links every policy page", () => {
    render(<SiteFooter />);
    const footer = screen.getByRole("contentinfo");
    for (const [label, href] of [["Terms", "/terms"], ["Privacy Policy", "/privacy"], ["Content Policy", "/content-policy"], ["Community Guidelines", "/guidelines"], ["Refunds", "/refunds"], ["Contact", "/contact"]]) {
      expect(hrefsOf(label, footer)).toEqual([href]);
    }
  });

  it("header and footer agree on every label and destination", () => {
    render(
      <>
        <SiteHeader />
        <SiteFooter />
      </>,
    );
    const header = screen.getByRole("navigation", { name: "Primary", hidden: true });
    const footer = screen.getByRole("contentinfo");
    for (const [label, href] of expected) {
      expect(hrefsOf(label, header)).toEqual([href]);
      expect(hrefsOf(label, footer)).toEqual([href]);
    }
    for (const old of ["Discover", "Creators", "For Creators", "Join as a Creator"]) {
      expect(screen.queryByRole("link", { name: old, hidden: true })).toBeNull();
    }
  });

  it("signed-in members see Browse Creators everywhere", () => {
    render(
      <>
        <SiteHeader canBrowse />
        <SiteFooter canBrowse />
      </>,
    );
    expect(screen.queryByRole("link", { name: "Sign In to Browse", hidden: true })).toBeNull();
    expect(screen.getAllByRole("link", { name: "Browse Creators", hidden: true }).length).toBeGreaterThanOrEqual(2);
  });

  it("mobile menu lists the same links, closes after selection, and shows focus", () => {
    render(<SiteHeader />);
    fireEvent.click(screen.getByRole("button", { name: "Open menu" }));
    const mobile = within(screen.getByRole("dialog")).getByRole("navigation", { name: "Mobile" });

    const links = within(mobile).getAllByRole("link");
    expect(links.map((l) => l.textContent)).toEqual(expected.map(([l]) => l));
    for (const l of links) expect(l.className).toContain("focus-visible:outline");
    fireEvent.click(links[2]);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("homepage CTAs (DF-01 / DF-02)", () => {
  it("hero: Join DivaFans → /signup and Sign In to Browse → /discover", () => {
    render(<Hero />);
    expect(hrefsOf("Join DivaFans")).toEqual(["/signup"]);
    expect(hrefsOf("Sign In to Browse")).toEqual(["/discover"]);
    expect(screen.queryByRole("link", { name: /Discover Creators|Become a Diva/ })).toBeNull();
  });

  it("hero shows Browse Creators for signed-in members, same destination", () => {
    render(<Hero canBrowse />);
    expect(hrefsOf("Browse Creators")).toEqual(["/discover"]);
  });

  it("Discover and Closing sections use the same directory label and destination", () => {
    render(
      <>
        <Discover />
        <Closing />
      </>,
    );
    expect(hrefsOf("Sign In to Browse")).toEqual(["/discover", "/discover"]);
  });

  it("Creator Access section gives invited creators and applicants a next step", () => {
    const { container } = render(<ForCreators />);
    expect(container.querySelector("#creators")).not.toBeNull();
    const steps = screen.getByTestId("creator-access-steps");
    expect(within(steps).getByText("Already invited?")).toBeInTheDocument();
    expect(within(steps).getByText(/personal onboarding link/i)).toBeInTheDocument();
    expect(within(steps).getByText(/only asks our team for a review/i)).toBeInTheDocument();
    expect(hrefsOf("Request Creator Access", steps)).toEqual(["/signup?mode=creator"]);
    expect(hrefsOf("Creator sign in", steps)).toEqual(["/signin"]);
  });
});

