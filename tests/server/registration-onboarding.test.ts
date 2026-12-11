import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { _resetEnvCache } from "@/server/env";
import { inspectInvitation, redeemInvitation, registerPublicFan, resendVerificationEmail, upgradeToCreatorWithInvitation } from "@/server/services/accounts";
import { createInvitation } from "@/server/services/admin";
import { confirmEmail, emailVerificationToken } from "@/server/services/emailVerification";
import {
  approveCreatorApplicationAndInvite,
  decideCreatorApplication,
  listCreatorApplications,
  parseApplicationSocial,
  submitCreatorApplication,
} from "@/server/services/creatorApplications";
import { disableMfa, mfaStatus } from "@/server/services/mfa";
import { buildWhiteGloveConciergeDraft } from "@/server/ai/concierge";
import { isSafeAuthorizedDeepLink, resolvePostLoginDestination } from "@/server/services/workspace";
import type { SeedResult } from "@/server/seed";
import { closePool, meta, resetDb, system, viewer } from "./helpers";

let s: SeedResult;
beforeEach(async () => {
  s = await resetDb();
});
afterEach(() => {
  vi.unstubAllEnvs();
  _resetEnvCache();
});
afterAll(closePool);

describe("public fan registration & email verification", () => {
  const viaInvite = { creatorHandle: "isadora" };
  beforeEach(() => {
    vi.stubEnv("FEATURE_CREATOR_REFERRALS", "on");
    _resetEnvCache();
  });

  it("opens fan sign-up without an invite link (A30); an unknown or switched-off link is simply not credited", async () => {
    const open = await registerPublicFan({ email: "open@example.test", password: "very-secure-password-123" }, meta);
    expect(open.viewer.status).toBe("active");
    expect(open.creatorHandle).toBeNull();
    const unknown = await registerPublicFan({ email: "open2@example.test", password: "very-secure-password-123", creatorHandle: "nobody-here" }, meta);
    expect(unknown.creatorHandle).toBeNull();
    vi.stubEnv("FEATURE_CREATOR_REFERRALS", "off");
    _resetEnvCache();
    const off = await registerPublicFan({ email: "open3@example.test", password: "very-secure-password-123", ...viaInvite }, meta);
    expect(off.creatorHandle).toBeNull();
    const refs = await system((q) =>
      q.one<{ n: number }>(`select count(*)::int as n from app.creator_referrals where user_id = any($1::uuid[])`, [[open.userId, unknown.userId, off.userId]]),
    );
    expect(refs?.n).toBe(0);
  });

  it("creates an active fan account with auto-generated private alias and verification email", async () => {
    const r = await registerPublicFan(
      { email: "new.fan@example.test", password: "very-secure-password-123", ...viaInvite },
      meta,
    );
    expect(r.viewer.role).toBe("member");
    expect(r.viewer.status).toBe("active");
    expect(r.viewer.fanAlias).toMatch(/^Member [0-9A-F]{6}$/);

    const dbUser = await system((q) =>
      q.one<{ role: string; status: string; email_verified_at: Date | null }>(
        `select role, status, email_verified_at from app.users where id = $1`,
        [r.userId],
      ),
    );
    expect(dbUser?.role).toBe("member");
    expect(dbUser?.status).toBe("active");
    expect(dbUser?.email_verified_at).toBeNull();

    // Verification email was queued in outbox
    const outbox = await system((q) =>
      q.one<{ n: number }>(`select count(*)::int as n from app.email_outbox where user_id = $1`, [r.userId]),
    );
    expect(outbox?.n).toBe(1);

    // Confirming email marks verified; resending afterward is a no-op
    const ok = await confirmEmail(emailVerificationToken(r.userId), meta);
    expect(ok).toBe(true);
    const resentAfter = await resendVerificationEmail({ ...r.viewer, emailVerified: true }, meta);
    expect(resentAfter).toBe(false);
  });

  it("rejects Diva-prefixed fan aliases and duplicate emails", async () => {
    await expect(
      registerPublicFan({ email: "fan2@example.test", password: "very-secure-password-123", ...viaInvite, alias: "Diva Fake" }, meta),
    ).rejects.toMatchObject({ code: "validation", field: "alias" });

    await registerPublicFan({ email: "dup@example.test", password: "very-secure-password-123", ...viaInvite, alias: "UniqueFan" }, meta);
    await expect(
      registerPublicFan({ email: "dup@example.test", password: "very-secure-password-123", ...viaInvite, alias: "OtherFan" }, meta),
    ).rejects.toMatchObject({ code: "conflict", field: "email" });
  });

  it("preserves safe creator return URL and records referral attribution", async () => {

    const r = await registerPublicFan(
      { email: "bio.fan@example.test", password: "very-secure-password-123", creatorHandle: "isadora" },
      meta,
    );
    expect(r.creatorHandle).toBe("isadora");
    // Active at once, so the fan lands back on the creator's page.
    const dest = await resolvePostLoginDestination(r.viewer, `/c/${r.creatorHandle}`);
    expect(dest).toBe("/c/isadora");

    const ref = await system((q) =>
      q.one<{ creator_id: string }>(`select creator_id from app.creator_referrals where user_id = $1`, [r.userId]),
    );
    expect(ref?.creator_id).toBe(s.creatorIds.isadora);
  });

  it("blocks open redirects and unauthorized deep links for fans", async () => {
    const fan = await viewer(s.memberId);
    expect(isSafeAuthorizedDeepLink(fan, "https://evil.com")).toBe(false);
    expect(isSafeAuthorizedDeepLink(fan, "//evil.com/phish")).toBe(false);
    expect(isSafeAuthorizedDeepLink(fan, "/\\evil.com")).toBe(false);
    expect(isSafeAuthorizedDeepLink(fan, "/studio")).toBe(false);
    expect(isSafeAuthorizedDeepLink(fan, "/owner")).toBe(false);
    expect(isSafeAuthorizedDeepLink(fan, "/c/isadora")).toBe(true);
  });
});

describe("public creator applications & social profile validation", () => {
  it("normalizes handles and URLs across all 7 platforms and rejects malicious/mismatched links", () => {
    expect(parseApplicationSocial("instagram", "@Isadora.Lune")).toMatchObject({
      platform: "instagram",
      handle: "Isadora.Lune",
      url: "https://www.instagram.com/Isadora.Lune",
      verified: false,
    });
    expect(parseApplicationSocial("snapchat", "https://www.snapchat.com/add/isadora_snap")).toMatchObject({
      platform: "snapchat",
      handle: "isadora_snap",
      url: "https://www.snapchat.com/add/isadora_snap",
      verified: false,
    });
    expect(parseApplicationSocial("facebook", "https://facebook.com/isadorapage")).toMatchObject({
      platform: "facebook",
      handle: "isadorapage",
      url: "https://www.facebook.com/isadorapage",
      verified: false,
    });
    expect(parseApplicationSocial("website", "https://isadoralune.com/links")).toMatchObject({
      platform: "website",
      url: "https://isadoralune.com/links",
      verified: false,
    });

    expect(() => parseApplicationSocial("instagram", "javascript:alert(1)")).toThrow();
    expect(() => parseApplicationSocial("instagram", "https://evil.com/isadora")).toThrow();
    expect(() => parseApplicationSocial("website", "http://localhost:3000")).toThrow();
    expect(() => parseApplicationSocial("website", "https://127.0.0.1/admin")).toThrow();
  });

  it("creates a pending application without creating a user or granting creator privileges", async () => {
    const res = await submitCreatorApplication(
      {
        fullName: "Miriam Soleil",
        email: "miriam@example.test",
        desiredCreatorName: "Miriam Soleil",
        desiredHandle: "miriam-soleil",
        socials: { instagram: "@miriam.soleil", tiktok: "https://www.tiktok.com/@miriam" },
      },
      meta,
    );
    expect(res.publicName).toBe("Diva Miriam Soleil");
    expect(res.desiredHandle).toBe("miriam-soleil");

    // Must NOT create a user or creator row automatically
    const user = await system((q) => q.one(`select id from app.users where email = 'miriam@example.test'`));
    expect(user).toBeUndefined();

    // Duplicate pending application for same email is blocked cleanly
    await expect(
      submitCreatorApplication(
        {
          fullName: "Miriam Soleil",
          email: "miriam@example.test",
          desiredCreatorName: "Miriam Two",
          desiredHandle: "miriam-two",
          socials: { instagram: "@miriam2" },
        },
        meta,
      ),
    ).rejects.toMatchObject({ code: "conflict", field: "email" });
  });

  it("blocks reserved handles, taken creator handles, and zero-social submissions", async () => {
    await expect(
      submitCreatorApplication(
        { fullName: "Test", email: "r1@example.test", desiredCreatorName: "Celeste", desiredHandle: "admin", socials: { instagram: "@ok" } },
        meta,
      ),
    ).rejects.toMatchObject({ code: "validation", field: "desiredHandle" });

    await expect(
      submitCreatorApplication(
        { fullName: "Test", email: "r2@example.test", desiredCreatorName: "Isadora", desiredHandle: "isadora", socials: { instagram: "@ok" } },
        meta,
      ),
    ).rejects.toMatchObject({ code: "conflict", field: "desiredHandle" });

    await expect(
      submitCreatorApplication(
        { fullName: "Test", email: "r3@example.test", desiredCreatorName: "No Socials", desiredHandle: "no-socials", socials: {} },
        meta,
      ),
    ).rejects.toMatchObject({ code: "validation" });
  });

  it("enforces owner-only review authorization on creator applications", async () => {
    const created = await submitCreatorApplication(
      {
        fullName: "Elena Rose",
        email: "elena@example.test",
        desiredCreatorName: "Elena Rose",
        desiredHandle: "elena-rose",
        socials: { x: "@elenarose" },
      },
      meta,
    );

    const fan = await viewer(s.memberId);
    const creator = await viewer(s.creatorIds.isadora);
    const owner = await viewer(s.ownerId);

    await expect(listCreatorApplications(fan)).rejects.toMatchObject({ code: "forbidden" });
    await expect(listCreatorApplications(creator)).rejects.toMatchObject({ code: "forbidden" });
    await expect(decideCreatorApplication(fan, { id: created.id, decision: "approved" })).rejects.toMatchObject({ code: "forbidden" });

    const apps = await listCreatorApplications(owner);
    expect(apps.some((a) => a.id === created.id && a.status === "pending")).toBe(true);

    await decideCreatorApplication(owner, { id: created.id, decision: "rejected", note: "Not a fit yet" });
    await expect(decideCreatorApplication(owner, { id: created.id, decision: "approved" })).rejects.toMatchObject({ code: "conflict" });
  });

  it("approving a creator application allowlists the email and issues a private onboarding invitation without granting creator access yet", async () => {
    const created = await submitCreatorApplication(
      {
        fullName: "Mira Soleil",
        email: "mira.approved@example.test",
        desiredCreatorName: "Mira Soleil",
        desiredHandle: "mira-soleil",
        socials: { instagram: "@mirasoleil", tiktok: "@mirasoleil" },
      },
      meta,
    );

    const owner = await viewer(s.ownerId);
    const inv = await approveCreatorApplicationAndInvite(owner, { id: created.id, note: "Strong portfolio" }, meta);
    expect(inv.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(inv.caseId).toBeTruthy();

    // Email is now allowlisted, but NO creator user exists until the private invite is redeemed
    const allow = await system((q) =>
      q.one<{ email: string }>(`select email::text as email from app.creator_allowlist where email = 'mira.approved@example.test'`),
    );
    expect(allow?.email).toBe("mira.approved@example.test");
    const user = await system((q) => q.one(`select id from app.users where email = 'mira.approved@example.test'`));
    expect(user).toBeUndefined();
  });

  it("an approved applicant's invite is prefilled and opens an active creator account without a second review (A30)", async () => {
    const created = await submitCreatorApplication(
      { fullName: "Lune Doré", email: "lune.approved@example.test", desiredCreatorName: "Lune", desiredHandle: "lune-dore", socials: { instagram: "@lunedore" } },
      meta,
    );
    const owner = await viewer(s.ownerId);
    const inv = await approveCreatorApplicationAndInvite(owner, { id: created.id }, meta);

    const preview = await inspectInvitation(inv.token);
    expect(preview?.approvedApplicant).toEqual({ email: "lune.approved@example.test", name: "Lune" });

    const r = await redeemInvitation(inv.token, { alias: "Lune", email: "lune.approved@example.test", password: "a-long-test-password" }, { ipHash: null, userAgent: "vitest" });
    expect(r.active).toBe(true);
    const u = await system((q) =>
      q.one<{ role: string; status: string; approved_by: string | null; verified: boolean; app_status: string }>(
        `select u.role, u.status, u.approved_by, u.email_verified_at is not null as verified, a.status as app_status
           from app.users u join app.applications a on a.user_id = u.id where u.id = $1`,
        [r.userId],
      ),
    );
    expect(u).toEqual({ role: "creator", status: "active", approved_by: s.ownerId, verified: true, app_status: "approved" });
  });

  it("a creator invite without an approved application still waits for the owner's approval", async () => {
    const owner = await viewer(s.ownerId);
    await system((q) => q.query(`insert into app.creator_allowlist (email, source) values ('plain.invite@example.test', 'production') on conflict do nothing`));
    const inv = await createInvitation(owner, { role: "creator", email: "plain.invite@example.test", maxUses: 1, expiresInDays: 7 }, meta);
    expect((await inspectInvitation(inv.token))?.approvedApplicant).toBeNull();
    const r = await redeemInvitation(inv.token, { alias: "Plain", email: "plain.invite@example.test", password: "a-long-test-password" }, { ipHash: null, userAgent: "vitest" });
    expect(r.active).toBe(false);
    const u = await system((q) => q.one<{ status: string }>(`select status from app.users where id = $1`, [r.userId]));
    expect(u?.status).toBe("pending");
  });

  it("a signed-in fan whose creator application was approved becomes an active creator at once (A30)", async () => {
    const fan = await registerPublicFan({ email: "fan.applicant@example.test", password: "a-long-test-password" }, meta);
    const created = await submitCreatorApplication(
      { fullName: "Fan Applicant", email: "fan.applicant@example.test", desiredCreatorName: "Soline", desiredHandle: "soline", socials: { instagram: "@soline" } },
      meta,
    );
    const owner = await viewer(s.ownerId);
    const inv = await approveCreatorApplicationAndInvite(owner, { id: created.id }, meta);
    const out = await upgradeToCreatorWithInvitation(inv.token, await viewer(fan.viewer.id), "Soline", { ipHash: null });
    expect(out.active).toBe(true);
    const u = await system((q) => q.one<{ role: string; status: string }>(`select role, status from app.users where id = $1`, [fan.viewer.id]));
    expect(u).toEqual({ role: "creator", status: "active" });
  });
});

describe("optional creator MFA & zero-cost white-glove AI concierge", () => {
  it("lets creators into Creator Studio without TOTP MFA; only owner MFA is mandatory", async () => {
    const creator = await viewer(s.creatorIds.isadora);
    const creatorNoMfa = { ...creator, aal: 1 as const, mfa: "none" as const };

    expect(await resolvePostLoginDestination(creatorNoMfa)).not.toBe("/account/security?setup=required");
    expect(isSafeAuthorizedDeepLink(creatorNoMfa, "/studio")).toBe(true);
    expect(isSafeAuthorizedDeepLink(creator, "/studio")).toBe(true);

    expect((await mfaStatus(creator)).mandatory).toBe(false);
    expect((await mfaStatus(await viewer(s.ownerId))).mandatory).toBe(true);
    await expect(disableMfa(await viewer(s.ownerId), "000000")).rejects.toMatchObject({ code: "forbidden" });
  });

  it("generates zero-cost local white-glove AI concierge drafts and readiness checklist", async () => {
    const pkg = await buildWhiteGloveConciergeDraft({
      creatorName: "Mira",
      discipline: "Fashion & Editorial",
      city: "Paris",
      tone: "refined",
      socialCount: 2,
      mfaEnrolled: false,
      emailVerified: true,
      hasProfile: true,
      verificationSubmitted: false,
      tiersConfigured: 0,
    });
    expect(pkg.provider).toBe("template");
    expect(pkg.publicIdentity).toBe("Diva Mira");
    expect(pkg.taglines).toHaveLength(3);
    expect(pkg.suggestedTiers).toHaveLength(2);
    expect(pkg.welcomeMessage).toContain("Diva Mira");
    expect(pkg.readyToRequestReview).toBe(false);
    expect(pkg.readiness.find((r) => r.key === "mfa")?.done).toBe(false);
  });
});
