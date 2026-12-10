import { describe, expect, it } from "vitest";
import { returnPathFor, sanitizeInternalPath } from "@/lib/safePath";

describe("sanitizeInternalPath", () => {
  it("keeps ordinary internal paths, including common query characters", () => {
    expect(sanitizeInternalPath("/discover")).toBe("/discover");
    expect(sanitizeInternalPath("/discover?q=a+b&tags=x,y")).toBe("/discover?q=a+b&tags=x,y");
    expect(sanitizeInternalPath("/c/isadora")).toBe("/c/isadora");
  });

  it("refuses external, protocol-relative, backslash and injection-shaped paths", () => {
    for (const bad of ["https://evil.test", "//evil.test", "/\\evil.test", "/a\"b", "/a|b", "/a<script>", "/a b", "/a\nb", "", null, undefined]) {
      expect(sanitizeInternalPath(bad as string | null | undefined)).toBeNull();
    }
  });

  it("never remembers paths that carry a credential", () => {
    expect(returnPathFor("/invite/abc")).toBeNull();
    expect(returnPathFor("/reset/abc")).toBeNull();
    expect(returnPathFor("/studio/tiers")).toBe("/studio/tiers");
  });
});
