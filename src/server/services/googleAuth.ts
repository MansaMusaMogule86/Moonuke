import "server-only";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { appUrl, env, googleAuthEnabled } from "@/server/env";
import { system } from "@/server/db";
import { hashPassword, sha256 } from "@/server/auth/crypto";
import type { Viewer } from "@/server/auth/permissions";
import { AppError } from "@/server/errors";
import { featureEnabled } from "@/server/flags";
import { audit } from "./audit";
import { createSession } from "./sessions";
import {
  contextFromMeta,
  recordLoginSuccess,
  type SecurityContext,
} from "@/server/security/monitor";

export const GOOGLE_OAUTH_COOKIE = "df_oauth_google";

export type GoogleOAuthStatePayload = {
  state: string;
  nonce: string;
  verifier: string;
  next: string | null;
  creator: string | null;
  exp: number;
};

export type VerifiedGoogleProfile = {
  sub: string;
  email: string;
  emailVerified: boolean;
};

function signPayload(raw: string): string {
  return createHmac("sha256", env().APP_SECRET).update(raw).digest("base64url");
}

export function encodeGoogleOAuthCookie(payload: GoogleOAuthStatePayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = signPayload(encoded);
  return `${encoded}.${sig}`;
}

export function decodeGoogleOAuthCookie(raw: string | undefined): GoogleOAuthStatePayload | null {
  if (!raw) return null;
  const parts = raw.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expected = signPayload(encoded);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as GoogleOAuthStatePayload;
    if (!parsed || typeof parsed.state !== "string" || typeof parsed.nonce !== "string" || typeof parsed.verifier !== "string") {
      return null;
    }
    if (typeof parsed.exp !== "number" || parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function sanitizeOAuthNext(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) return null;
  if (/[\x00-\x1F\x7F]/.test(trimmed)) return null;
  return trimmed;
}

export function googleCallbackUrl(): string {
  return `${appUrl().replace(/\/+$/, "")}/api/auth/google/callback`;
}

/**
 * Creates a Google OAuth 2.0 + OIDC PKCE (S256) authorization URL and signed cookie payload.
 */
export function buildGoogleAuthorizeRequest(opts: {
  next?: string | null;
  creator?: string | null;
}): { authorizeUrl: string; cookieValue: string } {
  if (!googleAuthEnabled()) {
    throw new AppError("validation", "Google sign-in is not configured.");
  }
  const state = randomBytes(24).toString("base64url");
  const nonce = randomBytes(24).toString("base64url");
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");

  const payload: GoogleOAuthStatePayload = {
    state,
    nonce,
    verifier,
    next: sanitizeOAuthNext(opts.next),
    creator: opts.creator?.trim().toLowerCase() || null,
    exp: Date.now() + 10 * 60 * 1000, // 10 minutes
  };

  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", env().GOOGLE_CLIENT_ID!);
  url.searchParams.set("redirect_uri", googleCallbackUrl());
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid email profile");
  url.searchParams.set("state", state);
  url.searchParams.set("nonce", nonce);
  url.searchParams.set("code_challenge", challenge);
  url.searchParams.set("code_challenge_method", "S256");
  url.searchParams.set("prompt", "select_account");

  return {
    authorizeUrl: url.toString(),
    cookieValue: encodeGoogleOAuthCookie(payload),
  };
}

/**
 * Exchanges the Google authorization code using PKCE code_verifier and validates
 * the OIDC ID token claims (issuer, audience, expiry, nonce, email_verified, sub).
 */
export async function exchangeGoogleCode(
  code: string,
  expectedNonce: string,
  verifier: string,
): Promise<VerifiedGoogleProfile> {
  if (!googleAuthEnabled()) {
    throw new AppError("validation", "Google sign-in is not configured.");
  }

  const body = new URLSearchParams({
    code,
    client_id: env().GOOGLE_CLIENT_ID!,
    client_secret: env().GOOGLE_CLIENT_SECRET!,
    redirect_uri: googleCallbackUrl(),
    grant_type: "authorization_code",
    code_verifier: verifier,
  });

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: body.toString(),
    cache: "no-store",
  });

  if (!tokenRes.ok) {
    throw new AppError("invalid_credentials", "Google sign-in could not be verified.");
  }

  const tokenJson = (await tokenRes.json()) as { id_token?: string };
  if (!tokenJson.id_token) {
    throw new AppError("invalid_credentials", "Google did not return an identity token.");
  }

  // Verify token signature & claims via Google's OIDC tokeninfo endpoint
  const infoRes = await fetch(
    `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(tokenJson.id_token)}`,
    { cache: "no-store" },
  );
  if (!infoRes.ok) {
    throw new AppError("invalid_credentials", "Google identity token verification failed.");
  }

  const claims = (await infoRes.json()) as {
    aud?: string;
    iss?: string;
    sub?: string;
    email?: string;
    email_verified?: string | boolean;
    nonce?: string;
    exp?: string;
  };

  const validIssuer =
    claims.iss === "https://accounts.google.com" || claims.iss === "accounts.google.com";
  const validAudience = claims.aud === env().GOOGLE_CLIENT_ID;
  const validExp = Number(claims.exp ?? 0) * 1000 > Date.now();
  const validNonce =
    typeof claims.nonce === "string" &&
    claims.nonce.length === expectedNonce.length &&
    timingSafeEqual(Buffer.from(claims.nonce), Buffer.from(expectedNonce));
  const emailVerified = claims.email_verified === true || claims.email_verified === "true";

  if (!validIssuer || !validAudience || !validExp || !validNonce || !claims.sub || !claims.email) {
    throw new AppError("invalid_credentials", "Google identity claims failed verification.");
  }
  if (!emailVerified) {
    throw new AppError("invalid_credentials", "Your Google email address must be verified before signing in.");
  }

  return {
    sub: claims.sub,
    email: claims.email.trim().toLowerCase(),
    emailVerified: true,
  };
}

/**
 * Signs in an existing user linked to Google (or safely links a verified email
 * to an active existing account), or creates a new free FAN account (role='member').
 *
 * Security invariants:
 * - Never creates creator or owner accounts.
 * - Never activates pending/suspended/disabled accounts.
 * - Always preserves mandatory TOTP MFA for creators & owners (AAL1 session when MFA is enrolled or required).
 */
export async function authenticateWithGoogle(
  profile: VerifiedGoogleProfile,
  opts: { creatorHandle?: string | null },
  meta: { ipHash: string | null; userAgent: string | null; security?: SecurityContext },
): Promise<{
  sessionToken: string;
  viewer: Viewer;
  isNewUser: boolean;
  attributedHandle: string | null;
}> {
  if (!profile.emailVerified) {
    throw new AppError("invalid_credentials", "Google email must be verified.");
  }
  const email = profile.email.trim().toLowerCase();
  const handle = opts.creatorHandle?.trim().toLowerCase() || null;

  const result = await system(async (q) => {
    // 1. Existing OAuth link by immutable Google `sub`
    const linked = await q.one<{
      id: string;
      role: Viewer["role"];
      status: Viewer["status"];
      alias: string;
      email: string;
      email_verified: boolean;
      has_factor: boolean;
    }>(
      `select u.id, u.role, u.status, u.alias::text as alias, u.email::text as email,
              (u.email_verified_at is not null) as email_verified,
              exists (select 1 from app.mfa_factors f where f.user_id = u.id and f.confirmed_at is not null) as has_factor
         from app.oauth_accounts oa
         join app.users u on u.id = oa.user_id
        where oa.provider = 'google' and oa.provider_subject = $1`,
      [profile.sub],
    );

    if (linked) {
      if (linked.status !== "active") {
        throw new AppError("invalid_credentials", "This account is not active.");
      }
      await q.query(
        `update app.oauth_accounts set last_used_at = now(), provider_email = $2, email_verified = true
          where provider = 'google' and provider_subject = $1`,
        [profile.sub, email],
      );
      if (!linked.email_verified) {
        await q.query(`update app.users set email_verified_at = now(), updated_at = now() where id = $1`, [linked.id]);
      }
      const sessionToken = await createSession(linked.id, meta.userAgent, q);
      const session = await q.one<{ public_id: string }>(`select public_id from app.sessions where id_hash = $1`, [
        sha256(sessionToken),
      ]);
      await audit(q, {
        actorId: linked.id,
        action: "oauth.google_signin",
        targetType: "user",
        targetId: linked.id,
        ipHash: meta.ipHash,
      });
      const viewer: Viewer = {
        id: linked.id,
        role: linked.role,
        status: linked.status,
        alias: linked.alias,
        email: linked.email,
        emailVerified: true,
        aal: 1,
        mfa: linked.has_factor ? "pending" : "none",
        sessionId: session?.public_id,
      };
      return { sessionToken, viewer, isNewUser: false, attributedHandle: null as string | null };
    }

    // 2. Existing user with matching verified email -> link Google sub only if account is active
    const existing = await q.one<{
      id: string;
      role: Viewer["role"];
      status: Viewer["status"];
      alias: string;
      email: string;
      has_factor: boolean;
    }>(
      `select u.id, u.role, u.status, u.alias::text as alias, u.email::text as email,
              exists (select 1 from app.mfa_factors f where f.user_id = u.id and f.confirmed_at is not null) as has_factor
         from app.users u where u.email = $1`,
      [email],
    );

    if (existing) {
      if (existing.status !== "active") {
        throw new AppError("invalid_credentials", "This account is not active.");
      }
      await q.query(
        `insert into app.oauth_accounts (user_id, provider, provider_subject, provider_email, email_verified)
         values ($1, 'google', $2, $3, true)
         on conflict (provider, provider_subject) do update set last_used_at = now()`,
        [existing.id, profile.sub, email],
      );
      await q.query(
        `update app.users set email_verified_at = coalesce(email_verified_at, now()), updated_at = now() where id = $1`,
        [existing.id],
      );
      const sessionToken = await createSession(existing.id, meta.userAgent, q);
      const session = await q.one<{ public_id: string }>(`select public_id from app.sessions where id_hash = $1`, [
        sha256(sessionToken),
      ]);
      await audit(q, {
        actorId: existing.id,
        action: "oauth.google_link",
        targetType: "user",
        targetId: existing.id,
        ipHash: meta.ipHash,
      });
      const viewer: Viewer = {
        id: existing.id,
        role: existing.role,
        status: existing.status,
        alias: existing.alias,
        email: existing.email,
        emailVerified: true,
        aal: 1,
        mfa: existing.has_factor ? "pending" : "none",
        sessionId: session?.public_id,
      };
      return { sessionToken, viewer, isNewUser: false, attributedHandle: null as string | null };
    }

    // 3. Brand new user -> create free active FAN account (never creator/owner)
    const finalAlias = `Member ${randomBytes(3).toString("hex").toUpperCase()}`;
    const randomPasswordHash = await hashPassword(randomBytes(32).toString("base64url"));

    const user = await q.one<{ id: string }>(
      `insert into app.users (email, password_hash, role, status, alias, fan_alias, preferred_workspace, email_verified_at, adult_attested_at, approved_at)
       values ($1, $2, 'member', 'active', $3, $3, 'fan', now(), now(), now()) returning id`,
      [email, randomPasswordHash, finalAlias],
    );

    await q.query(
      `insert into app.oauth_accounts (user_id, provider, provider_subject, provider_email, email_verified)
       values ($1, 'google', $2, $3, true)`,
      [user!.id, profile.sub, email],
    );

    let attributedHandle: string | null = null;
    if (handle && /^[a-z0-9][a-z0-9-]{1,30}$/.test(handle)) {
      const c = await q.one<{ id: string; handle: string }>(
        `select c.user_id as id, c.handle::text as handle
           from app.creators c join app.users u on u.id = c.user_id
          where c.handle = $1 and c.visibility = 'listed' and c.published_at is not null
            and u.role = 'creator' and u.status = 'active'`,
        [handle],
      );
      if (c) {
        attributedHandle = c.handle;
        if (featureEnabled("creator_referrals")) {
          await q.query(
            `insert into app.creator_referrals (creator_id, user_id) values ($1, $2) on conflict do nothing`,
            [c.id, user!.id],
          );
        }
      }
    }

    const sessionToken = await createSession(user!.id, meta.userAgent, q);
    const session = await q.one<{ public_id: string }>(`select public_id from app.sessions where id_hash = $1`, [
      sha256(sessionToken),
    ]);
    await audit(q, {
      actorId: user!.id,
      action: "oauth.google_register",
      targetType: "user",
      targetId: user!.id,
      ipHash: meta.ipHash,
      metadata: { role: "member", attributedHandle },
    });

    const viewer: Viewer = {
      id: user!.id,
      role: "member",
      status: "active",
      alias: finalAlias,
      email,
      emailVerified: true,
      aal: 1,
      mfa: "none",
      sessionId: session?.public_id,
    };
    return { sessionToken, viewer, isNewUser: true, attributedHandle };
  });

  const ctx = contextFromMeta(meta);
  if (!result.isNewUser) {
    await recordLoginSuccess(
      {
        userId: result.viewer.id,
        role: result.viewer.role,
        sessionRef: result.viewer.sessionId ?? "google_oauth",
        method: "password",
      },
      ctx,
    );
  }

  return result;
}
