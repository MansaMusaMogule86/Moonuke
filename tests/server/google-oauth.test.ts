import { randomBytes } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
  authenticateWithGoogle,
  decodeGoogleOAuthCookie,
  encodeGoogleOAuthCookie,
  sanitizeOAuthNext,
} from "@/server/services/googleAuth";
import { closePool, resetDb, system } from "./helpers";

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

  it("lets the privileged path write Google links (RLS is not forced on the owner)", async () => {
    // Tests run as a superuser, which skips RLS; production's owner login does not.
    const r = await system((q) => q.one<{ forced: boolean }>(`select relforcerowsecurity as forced from pg_class where oid = 'app.oauth_accounts'::regclass`));
    expect(r?.forced).toBe(false);
  });

  it("blocks open redirects in sanitizeOAuthNext", () => {
    expect(sanitizeOAuthNext("/c/isadora")).toBe("/c/isadora");
    expect(sanitizeOAuthNext("https://evil.example")).toBeNull();
    expect(sanitizeOAuthNext("//evil.example")).toBeNull();
    expect(sanitizeOAuthNext("/\\evil")).toBeNull();
  });

  it("creates an active fan for a new Google email (A30) and links an existing active account by verified email", async () => {
    const uniq = randomBytes(4).toString("hex");
    const sub = `google-sub-${uniq}`;
    const email = `gfan-${uniq}@divafans.test`;

    const fresh = await authenticateWithGoogle({ sub: `${sub}-new`, email, emailVerified: true }, { creatorHandle: "isadora" }, { ipHash: null, userAgent: "vitest-google" });
    expect(fresh.isNewUser).toBe(true);
    const created = await system((q) => q.one<{ role: string; status: string }>(`select role, status from app.users where email = $1`, [email]));
    expect(created).toEqual({ role: "member", status: "active" });
    // Signing in again with the same Google account reuses it.
    const again = await authenticateWithGoogle({ sub: `${sub}-new`, email, emailVerified: true }, {}, { ipHash: null, userAgent: "vitest-google" });
    expect(again.isNewUser).toBe(false);
    expect(again.viewer.id).toBe(fresh.viewer.id);

    // An existing, active member signs in and their Google sub is linked to the same user.
    const first = await authenticateWithGoogle(
      { sub, email: "nocturne@divafans.test", emailVerified: true },
      {},
      { ipHash: null, userAgent: "vitest-google" },
    );
    expect(first.isNewUser).toBe(false);
    expect(first.viewer.role).toBe("member");
    const second = await authenticateWithGoogle(
      { sub, email: "nocturne@divafans.test", emailVerified: true },
      {},
      { ipHash: null, userAgent: "vitest-google" },
    );
    expect(second.viewer.id).toBe(first.viewer.id);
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
