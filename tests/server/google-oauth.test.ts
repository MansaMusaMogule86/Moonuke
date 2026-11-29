import { randomBytes } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
  authenticateWithGoogle,
  decodeGoogleOAuthCookie,
  encodeGoogleOAuthCookie,
  sanitizeOAuthNext,
} from "@/server/services/googleAuth";
import { closePool, resetDb } from "./helpers";

beforeEach(async () => {
  await resetDb();
});

afterAll(closePool);

describe("Google OAuth 2.0 / OIDC Authentication", () => {
  it("signs, verifies, and rejects tampered or expired OAuth state cookies", () => {
    const payload = {
      state: "state-123",
      nonce: "nonce-456",
      verifier: "verifier-789",
      next: "/home",
      creator: "isadora",
      exp: Date.now() + 60_000,
    };
    const encoded = encodeGoogleOAuthCookie(payload);
    expect(decodeGoogleOAuthCookie(encoded)).toEqual(payload);
    expect(decodeGoogleOAuthCookie(`${encoded}tampered`)).toBeNull();

    const expired = encodeGoogleOAuthCookie({ ...payload, exp: Date.now() - 1000 });
    expect(decodeGoogleOAuthCookie(expired)).toBeNull();
  });

  it("blocks open redirects in sanitizeOAuthNext", () => {
    expect(sanitizeOAuthNext("/c/isadora")).toBe("/c/isadora");
    expect(sanitizeOAuthNext("https://evil.example")).toBeNull();
    expect(sanitizeOAuthNext("//evil.example")).toBeNull();
    expect(sanitizeOAuthNext("/\\evil")).toBeNull();
  });

  it("creates a free active FAN account for a new Google user and signs them back in via Google sub", async () => {
    const uniq = randomBytes(4).toString("hex");
    const sub = `google-sub-${uniq}`;
    const email = `gfan-${uniq}@divafans.test`;

    const first = await authenticateWithGoogle(
      { sub, email, emailVerified: true },
      { creatorHandle: "isadora" },
      { ipHash: null, userAgent: "vitest-google" },
    );

    expect(first.isNewUser).toBe(true);
    expect(first.viewer.role).toBe("member");
    expect(first.viewer.status).toBe("active");
    expect(first.viewer.emailVerified).toBe(true);
    expect(first.viewer.alias).toMatch(/^Member [0-9A-F]{6}$/);
    expect(first.attributedHandle).toBe("isadora");
    expect(first.sessionToken.length).toBeGreaterThan(20);

    // Returning sign-in via the same Google sub reuses the exact user UUID
    const second = await authenticateWithGoogle(
      { sub, email, emailVerified: true },
      {},
      { ipHash: null, userAgent: "vitest-google" },
    );
    expect(second.isNewUser).toBe(false);
    expect(second.viewer.id).toBe(first.viewer.id);
    expect(second.viewer.role).toBe("member");
  });

  it("rejects unverified Google emails", async () => {
    await expect(
      authenticateWithGoogle(
        { sub: "unverified-sub", email: "unverified@divafans.test", emailVerified: false },
        {},
        { ipHash: null, userAgent: "vitest-google" },
      ),
    ).rejects.toThrow(/verified/i);
  });
});
