import { describe, expect, it } from "vitest";
import { isTrustToken, trustToken } from "@/server/auth/trustedDevice";

describe("trusted device token", () => {
  const A = "11111111-1111-4111-8111-111111111111";
  const B = "22222222-2222-4222-8222-222222222222";
  it("accepts its own account until it expires", () => {
    const t = trustToken(A, 0);
    expect(isTrustToken(t, A, 1000)).toBe(true);
    expect(isTrustToken(t, A, 31 * 86400 * 1000)).toBe(false);
  });
  it("rejects another account, tampering and junk", () => {
    const t = trustToken(A);
    expect(isTrustToken(t, B)).toBe(false);
    expect(isTrustToken(t.replace(/.$/, (c) => (c === "a" ? "b" : "a")), A)).toBe(false);
    expect(isTrustToken(`${A}.9999999999.x`, A)).toBe(false);
    expect(isTrustToken(undefined, A)).toBe(false);
  });
});
