import "server-only";
import { system, type Q } from "@/server/db";
import { randomBytes } from "node:crypto";
import { dummyHash, hashPassword, sha256, verifyPassword } from "@/server/auth/crypto";
import { featureEnabled } from "@/server/flags";
import type { Role, Viewer } from "@/server/auth/permissions";
import { AppError } from "@/server/errors";
import { audit } from "./audit";
import { contextFromMeta, recordBlockedAttempt, recordLoginFailure, recordLoginSuccess, recordRegistration, type SecurityContext } from "@/server/security/monitor";
import { enqueue } from "@/server/email/outbox";
import { emails } from "@/server/email/templates";
import { appUrl } from "@/server/env";
import { emailVerificationToken } from "./emailVerification";
import { creatorEmailAllowed } from "@/server/auth/creatorAllowlist";
import { validateCreatorChosenName } from "@/lib/creatorName";
import { checkText } from "@/server/ai/safety";
import { createSession, revokeAllSessions } from "./sessions";

const INVALID = "This invitation is no longer valid.";
const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;

export type InvitationPreview = {
  role: Exclude<Role, "owner">;
  emailLocked: boolean;
  expiresAt: Date;
  activation: boolean;
  /** Creator link for an applicant the owner already approved: details come from the application, and Studio opens at once. */
  approvedApplicant: { email: string; name: string } | null;
};

/** The owner's approval of a public creator application for this address, if any (decision A30). */
async function approvedCreatorApplication(q: Q, email: string | null) {
  if (!email) return null;
  return q.one<{ name: string; reviewed_by: string | null }>(
    `select desired_creator_name as name, reviewed_by from app.creator_applications
      where email = $1 and status = 'approved' order by reviewed_at desc nulls last limit 1`,
    [email],
  );
}

/**
 * Checks an invitation token without consuming it. Every failure mode
 * (malformed, unknown, expired, revoked, exhausted) returns null so the
 * response never reveals which one applied.
 */
export async function inspectInvitation(token: string): Promise<InvitationPreview | null> {
  if (!TOKEN_RE.test(token)) return null;
  return system(async (q) => {
    const row = await q.one<{ intended_role: "member" | "creator"; email: string | null; expires_at: Date; activation: boolean }>(
      `select intended_role, email::text as email, expires_at, activates_user_id is not null as activation from app.invitations
        where token_hash = $1 and revoked_at is null and expires_at > now() and use_count < max_uses`,
      [sha256(token)],
    );
    if (!row) return null;
    const approved = row.intended_role === "creator" && !row.activation ? await approvedCreatorApplication(q, row.email) : null;
    return {
      role: row.intended_role,
      emailLocked: !!row.email,
      expiresAt: row.expires_at,
      activation: row.activation,
      approvedApplicant: approved && row.email ? { email: row.email, name: approved.name } : null,
    };
  });
}

export type Application = { alias: string; email: string; password: string };

/**
 * Redeems an invitation: atomically consumes one use, creates a PENDING
 * account and its application, opens a session, and audits — all in one
 * transaction. A creator whose public application the owner already approved
 * is not reviewed twice: the account opens ACTIVE (decision A30). Concurrent redemptions cannot exceed max_uses because the
 * consuming UPDATE re-checks every condition under a row lock.
 */
export async function redeemInvitation(
  token: string,
  input: Application,
  meta: { ipHash: string | null; userAgent: string | null; security?: SecurityContext },
): Promise<{ sessionToken: string; userId: string; active: boolean }> {
  if (!TOKEN_RE.test(token)) throw new AppError("invalid_invitation", INVALID);
  const passwordHash = await hashPassword(input.password);

  const done = await system(async (q) => {
    // Activation links complete a provisioned account (activateProvisionedAccount), never create one.
    const inv = await q.one<{ id: string; intended_role: Role; email: string | null }>(
      `update app.invitations set use_count = use_count + 1
        where token_hash = $1 and revoked_at is null and expires_at > now() and use_count < max_uses and activates_user_id is null
        returning id, intended_role, email::text as email`,
      [sha256(token)],
    );
    if (!inv) throw new AppError("invalid_invitation", INVALID);
    if (inv.email && inv.email.toLowerCase() !== input.email.toLowerCase()) {
      throw new AppError("validation", "This invitation was issued for a different email address.", "email");
    }
    // Creator invitations are bound to an allowlisted address (the database guard enforces the same).
    if (inv.intended_role === "creator" && (!inv.email || !(await creatorEmailAllowed(q, inv.email)))) {
      throw new AppError("invalid_invitation", INVALID);
    }

    let finalAlias = input.alias.trim();
    if (inv.intended_role === "creator") {
      const nameValidation = validateCreatorChosenName(input.alias);
      if (!nameValidation.ok) {
        throw new AppError("validation", nameValidation.error, "alias");
      }
      const safety = checkText(nameValidation.chosenName);
      if (!safety.ok) {
        throw new AppError("validation", safety.reason ?? "Choose another creator name.", "alias");
      }
      finalAlias = nameValidation.publicName;
    }

    const clash = await q.one<{ email_taken: boolean; alias_taken: boolean }>(
      `select exists(select 1 from app.users where email = $1) as email_taken,
              exists(select 1 from app.users where alias = $2) as alias_taken`,
      [input.email, finalAlias],
    );
    if (clash?.email_taken) {
      throw new AppError(
        "conflict",
        inv.intended_role === "creator"
          ? "You already have a fan account with this email. Sign in, then open this invitation link again to turn it into a creator account."
          : "An account with this email already exists. Sign in instead.",
        "email",
      );
    }
    if (clash?.alias_taken) throw new AppError("conflict", "That alias is taken. Choose another.", "alias");

    // The email-locked link was issued after the owner approved this person's application.
    const approved = inv.intended_role === "creator" ? await approvedCreatorApplication(q, inv.email) : null;
    const user = await q.one<{ id: string }>(
      approved
        ? `insert into app.users (email, password_hash, role, status, alias, adult_attested_at, invitation_id, approved_at, approved_by, email_verified_at, preferred_workspace)
           values ($1, $2, $3, 'active', $4, now(), $5, now(), $6, now(), 'studio') returning id`
        : `insert into app.users (email, password_hash, role, status, alias, adult_attested_at, invitation_id)
           values ($1, $2, $3, 'pending', $4, now(), $5) returning id`,
      approved ? [input.email, passwordHash, inv.intended_role, finalAlias, inv.id, approved.reviewed_by] : [input.email, passwordHash, inv.intended_role, finalAlias, inv.id],
    );
    const application = await q.one<{ id: string }>(
      approved
        ? `insert into app.applications (user_id, invitation_id, status, decided_at, decided_by, decision_note)
           values ($1, $2, 'approved', now(), $3, 'Approved with their creator application') returning id`
        : `insert into app.applications (user_id, invitation_id) values ($1, $2) returning id`,
      approved ? [user!.id, inv.id, approved.reviewed_by] : [user!.id, inv.id],
    );
    // White-glove: attach the new account to its onboarding case, if the house opened one.
    await q.query(`update app.onboarding_cases set user_id = $1, updated_at = now() where invitation_id = $2 and user_id is null`, [user!.id, inv.id]);
    await audit(q, {
      actorId: user!.id,
      action: "application.submit",
      targetType: "invitation",
      targetId: inv.id,
      ipHash: meta.ipHash,
      metadata: { role: inv.intended_role, preApproved: !!approved },
    });
    // Same transaction as the account: this email exists only if the account was really created.
    await enqueue(
      q,
      input.email,
      approved
        ? emails.approved({ alias: finalAlias, role: "creator", url: `${appUrl()}/studio` })
        : emails.accountCreated({ alias: finalAlias, verifyUrl: `${appUrl()}/verify-email/${emailVerificationToken(user!.id)}` }),
      user!.id,
    );
    const sessionToken = await createSession(user!.id, meta.userAgent, q);
    return { sessionToken, userId: user!.id, role: inv.intended_role, invitationId: inv.id, applicationId: application!.id, active: !!approved };
  });
  // Recorded only after the account committed; an invalid invitation never gets here.
  await recordRegistration(
    { userId: done.userId, role: done.role, invitationId: done.invitationId, applicationId: done.applicationId },
    contextFromMeta(meta),
  );
  return { sessionToken: done.sessionToken, userId: done.userId, active: done.active };
}

/**
 * A signed-in fan accepts a creator invitation bound to their own address
 * (decision A27). In one transaction: consumes the invitation, turns the
 * account into a PENDING creator under the chosen Diva name (the fan alias is
 * kept for Fan View), and puts its application back in the owner's queue.
 * Runs privileged because the app role can't change roles; the database guard
 * still requires the address to be on the creator allowlist.
 */
export async function upgradeToCreatorWithInvitation(
  token: string,
  viewer: Viewer,
  chosenName: string,
  meta: { ipHash: string | null },
): Promise<{ active: boolean }> {
  if (!TOKEN_RE.test(token)) throw new AppError("invalid_invitation", INVALID);
  if (viewer.role !== "member") throw new AppError("forbidden", "Only a fan account can be turned into a creator account.");
  const name = validateCreatorChosenName(chosenName);
  if (!name.ok) throw new AppError("validation", name.error, "alias");
  const safety = checkText(name.chosenName);
  if (!safety.ok) throw new AppError("validation", safety.reason ?? "Choose another creator name.", "alias");

  return system(async (q) => {
    const inv = await q.one<{ id: string }>(
      `update app.invitations set use_count = use_count + 1
        where token_hash = $1 and intended_role = 'creator' and email = $2 and revoked_at is null
          and expires_at > now() and use_count < max_uses and activates_user_id is null
        returning id`,
      [sha256(token), viewer.email],
    );
    // Same message for every failure, including a link issued to another address.
    if (!inv || !(await creatorEmailAllowed(q, viewer.email))) throw new AppError("invalid_invitation", INVALID);
    const taken = await q.one(`select 1 from app.users where id <> $1 and (alias = $2 or fan_alias = $2)`, [viewer.id, name.publicName]);
    if (taken) throw new AppError("conflict", "That creator name is taken. Choose another.", "alias");
    // Already approved through a public creator application: no second review (A30).
    const approved = await approvedCreatorApplication(q, viewer.email);
    const user = await q.one<{ id: string }>(
      `update app.users
          set role = 'creator', status = $4::text::app.user_status, fan_alias = coalesce(fan_alias, alias), alias = $2,
              preferred_workspace = 'studio', invitation_id = $3, updated_at = now(),
              approved_at = case when $4::text = 'active' then now() else approved_at end,
              approved_by = case when $4::text = 'active' then $5::uuid else approved_by end
        where id = $1 and role = 'member' and status = 'active' returning id`,
      [viewer.id, name.publicName, inv.id, approved ? "active" : "pending", approved?.reviewed_by ?? null],
    );
    if (!user) throw new AppError("forbidden", "Only an active fan account can be turned into a creator account.");
    await q.query(
      `insert into app.applications (user_id, invitation_id, status, decided_at, decided_by, decision_note) values ($1, $2, $3, $4, $5, $6)
       on conflict (user_id) do update set invitation_id = excluded.invitation_id, status = excluded.status,
         submitted_at = now(), decided_at = excluded.decided_at, decided_by = excluded.decided_by, decision_note = excluded.decision_note`,
      approved
        ? [viewer.id, inv.id, "approved", new Date(), approved.reviewed_by, "Approved with their creator application"]
        : [viewer.id, inv.id, "pending", null, null, null],
    );
    await q.query(`update app.onboarding_cases set user_id = $1, updated_at = now() where invitation_id = $2 and user_id is null`, [viewer.id, inv.id]);
    await audit(q, { actorId: viewer.id, action: "application.submit", targetType: "invitation", targetId: inv.id, ipHash: meta.ipHash, metadata: { role: "creator", upgradedFromMember: true, preApproved: !!approved } });
    return { active: !!approved };
  });
}

/**
 * Email + password sign-in. Same message and comparable timing whether the
 * email is unknown, the password is wrong, or the account is not allowed in.
 */
export async function signIn(
  email: string,
  password: string,
  meta: { ipHash: string | null; userAgent: string | null; security?: SecurityContext },
): Promise<{ sessionToken: string; viewer: Viewer }> {
  const fail = new AppError("invalid_credentials", "That email and password don't match an account.");
  const ctx = contextFromMeta(meta);
  const row = await system((q) =>
    q.one<Omit<Viewer, "aal" | "mfa"> & { password_hash: string; has_factor: boolean; must_change_password: boolean }>(
      `select u.id, u.role, u.status, u.alias::text as alias, u.email::text as email, u.password_hash, u.must_change_password,
              exists (select 1 from app.mfa_factors f where f.user_id = u.id and f.confirmed_at is not null) as has_factor
         from app.users u where u.email = $1`,
      [email],
    ),
  );
  const ok = await verifyPassword(password, row?.password_hash ?? (await dummyHash()));
  // A provisioned account must be activated (temporary password replaced) before any session exists.
  if (row && ok && row.must_change_password) {
    await system((q) => audit(q, { actorId: row.id, action: "auth.signin_activation_required", ipHash: meta.ipHash }));
    throw new AppError("forbidden", "Finish activating your account with the link in your invitation email first.");
  }
  if (!row || !ok) {
    await system((q) => audit(q, { actorId: row?.id ?? null, action: "auth.signin_failed", ipHash: meta.ipHash }));
    await recordLoginFailure(email, row?.id ?? null, ctx, "bad_credentials");
    throw fail;
  }
  if (row.status === "suspended" || row.status === "rejected") {
    await system((q) => audit(q, { actorId: row.id, action: "auth.signin_blocked", ipHash: meta.ipHash, metadata: { status: row.status } }));
    await recordBlockedAttempt(email, row.id, row.status, ctx);
    throw new AppError("forbidden", "This account can't sign in. Contact the house if you think this is a mistake.");
  }
  const out = await system(async (q) => {
    const sessionToken = await createSession(row.id, meta.userAgent, q);
    await audit(q, { actorId: row.id, action: "auth.signin", ipHash: meta.ipHash });
    const session = await q.one<{ public_id: string }>(`select public_id from app.sessions where id_hash = $1`, [sha256(sessionToken)]);
    const { password_hash: _ph, has_factor, must_change_password: _mc, ...rest } = row;
    const viewer: Viewer = { ...rest, mfa: has_factor ? "pending" : "none", aal: 1, sessionId: session!.public_id };
    return { sessionToken, viewer };
  });
  // Complete only when no second factor is needed. Enrolled accounts complete at the challenge;
  // an owner without a factor completes when enrolment succeeds (MFA is mandatory for owners).
  if (out.viewer.mfa === "none" && out.viewer.role !== "owner") {
    await recordLoginSuccess({ userId: out.viewer.id, role: out.viewer.role, sessionRef: out.viewer.sessionId!, method: "password" }, ctx);
  }
  return out;
}

export type Activation = { temporaryPassword: string; password: string };

/**
 * Activate a provisioned creator from their single-use, email-bound link:
 * the link proves the address, the temporary password proves the bootstrap
 * secret, and the new password replaces it. A wrong temporary password
 * doesn't consume the link (the transaction rolls back); attempts are rate
 * limited by the caller. Same message for every failure.
 */
export async function activateProvisionedAccount(token: string, input: Activation, meta: { ipHash: string | null }): Promise<void> {
  if (!TOKEN_RE.test(token)) throw new AppError("invalid_invitation", INVALID);
  if (input.temporaryPassword === input.password) throw new AppError("validation", "Choose a new password, different from the temporary one.", "password");
  const passwordHash = await hashPassword(input.password);
  await system(async (q) => {
    const inv = await q.one<{ id: string; user_id: string; email: string }>(
      `update app.invitations set use_count = use_count + 1
        where token_hash = $1 and revoked_at is null and expires_at > now() and use_count < max_uses and activates_user_id is not null
        returning id, activates_user_id as user_id, email::text as email`,
      [sha256(token)],
    );
    // Bound to its address: the account must still have exactly that email and be awaiting activation.
    const u = inv && (await q.one<{ id: string; password_hash: string; created_by: string | null }>(
      `select u.id, u.password_hash, i.created_by from app.users u join app.invitations i on i.id = $3
        where u.id = $1 and u.email = $2 and u.must_change_password and u.status = 'pending'`,
      [inv.user_id, inv.email, inv.id],
    ));
    if (!inv || !u || !(await verifyPassword(input.temporaryPassword, u.password_hash))) throw new AppError("invalid_invitation", INVALID);
    if (!(await creatorEmailAllowed(q, inv.email))) throw new AppError("invalid_invitation", INVALID);
    await q.query(
      `update app.users set password_hash = $2, must_change_password = false, email_verified_at = coalesce(email_verified_at, now()),
              adult_attested_at = now(), status = 'active', approved_at = coalesce(approved_at, now()), approved_by = coalesce(approved_by, $3), updated_at = now()
        where id = $1`,
      [u.id, passwordHash, u.created_by],
    );
    await revokeAllSessions(u.id, q);
    await audit(q, { actorId: u.id, action: "account.activate", targetType: "invitation", targetId: inv.id, ipHash: meta.ipHash });
  });
}

/** Bootstrap the single platform owner (CLI / seed only). */
/**
 * Creates one of the two platform owners on its reserved account id (the database only
 * lets those ids hold the owner role). Once both exist, registers them in
 * app.platform_owners with the 50/50 allocation; with only one, that step waits.
 */
export async function createOwner(input: { id: string; email: string; password: string; alias: string }) {
  const passwordHash = await hashPassword(input.password);
  return system(async (q) => {
    const row = await q.one<{ id: string }>(
      `insert into app.users (id, email, password_hash, role, status, alias, adult_attested_at, approved_at, email_verified_at)
       values ($1, $2, $3, 'owner', 'active', $4, now(), now(), now()) returning id`,
      [input.id, input.email, passwordHash, input.alias],
    );
    await audit(q, { actorId: row!.id, action: "owner.bootstrap", targetType: "user", targetId: row!.id });
    await q.query(`select app.enroll_verified_owners()`);
    const n = await q.one<{ n: number }>(`select count(*)::int as n from app.platform_owners where status = 'active'`);
    return { id: row!.id, registered: n!.n === 2 };
  });
}

export type PublicFanSignupInput = {
  email: string;
  password: string;
  alias?: string;
  creatorHandle?: string | null;
};

/**
 * Open fan registration (decision A30): role = 'member', status = 'active' at once.
 * - A creator's invite link (published, active creator; FEATURE_CREATOR_REFERRALS on)
 *   records that creator as the referrer; otherwise the fan simply joins.
 * - Supports optional anonymous fan alias (auto-generates 'Member <6-hex>' if omitted).
 * - Always creates role = 'member' (never creator/staff/owner).
 * - Enqueues a 7-day HMAC email verification link in the same transaction.
 */
export async function registerPublicFan(
  input: PublicFanSignupInput,
  meta: { ipHash: string | null; userAgent: string | null; security?: SecurityContext },
): Promise<{ sessionToken: string; userId: string; viewer: Viewer; creatorHandle: string | null }> {
  const email = input.email.trim().toLowerCase();
  const requestedAlias = input.alias?.trim();
  const finalAlias = requestedAlias || `Member ${randomBytes(3).toString("hex").toUpperCase()}`;

  if (requestedAlias) {
    if (/^diva(\s+|[:._·—–-]+|$)/i.test(requestedAlias)) {
      throw new AppError("validation", "Fan aliases cannot start with 'Diva'.", "alias");
    }
    const safety = checkText(requestedAlias);
    if (!safety.ok) {
      throw new AppError("validation", safety.reason ?? "Choose another alias.", "alias");
    }
  }

  // Open fan sign-up (decision A30). A creator's invite link only credits that creator as the referrer.
  const handle = input.creatorHandle?.trim().toLowerCase() || null;
  const passwordHash = await hashPassword(input.password);

  const done = await system(async (q) => {
    const c =
      handle && featureEnabled("creator_referrals") && /^[a-z0-9][a-z0-9-]{1,30}$/.test(handle)
        ? await q.one<{ id: string; handle: string }>(
            `select c.user_id as id, c.handle::text as handle
               from app.creators c join app.users u on u.id = c.user_id
              where c.handle = $1 and c.visibility = 'listed' and c.published_at is not null
                and u.role = 'creator' and u.status = 'active'`,
            [handle],
          )
        : null;

    const clash = await q.one<{ email_taken: boolean; alias_taken: boolean }>(
      `select exists(select 1 from app.users where email = $1) as email_taken,
              exists(select 1 from app.users where alias = $2 or fan_alias = $2) as alias_taken`,
      [email, finalAlias],
    );
    if (clash?.email_taken) {
      throw new AppError("conflict", "An account with this email already exists. Sign in instead.", "email");
    }
    if (clash?.alias_taken) {
      throw new AppError("conflict", "That fan alias is already taken. Choose another.", "alias");
    }

    // Fans are active at once (A30); creators still need an invitation and owner approval.
    const user = await q.one<{ id: string }>(
      `insert into app.users (email, password_hash, role, status, alias, fan_alias, preferred_workspace, adult_attested_at)
       values ($1, $2, 'member', 'active', $3, $3, 'fan', now()) returning id`,
      [email, passwordHash, finalAlias],
    );

    const attributedHandle = c?.handle ?? null;
    if (c) await q.query(`insert into app.creator_referrals (creator_id, user_id) values ($1, $2) on conflict do nothing`, [c.id, user!.id]);

    await enqueue(
      q,
      email,
      emails.accountCreated({ alias: finalAlias, verifyUrl: `${appUrl()}/verify-email/${emailVerificationToken(user!.id)}` }),
      user!.id,
    );
    const sessionToken = await createSession(user!.id, meta.userAgent, q);
    const session = await q.one<{ public_id: string }>(`select public_id from app.sessions where id_hash = $1`, [sha256(sessionToken)]);
    await audit(q, {
      actorId: user!.id,
      action: "account.fan_signup",
      targetType: "user",
      targetId: user!.id,
      ipHash: meta.ipHash,
      metadata: { attributedHandle },
    });

    const viewer: Viewer = {
      id: user!.id,
      role: "member",
      status: "active",
      alias: finalAlias,
      fanAlias: finalAlias,
      preferredWorkspace: "fan",
      email,
      aal: 1,
      mfa: "none",
      sessionId: session!.public_id,
      emailVerified: false,
    };

    return { sessionToken, userId: user!.id, viewer, creatorHandle: attributedHandle };
  });

  return done;
}

/** Resend email verification link for an authenticated unverified user. */
export async function resendVerificationEmail(viewer: Viewer, meta: { ipHash: string | null }): Promise<boolean> {
  if (viewer.emailVerified) return false;
  return system(async (q) => {
    const u = await q.one<{ email: string; alias: string; verified: boolean }>(
      `select email::text as email, alias::text as alias, email_verified_at is not null as verified
         from app.users where id = $1 and status in ('pending', 'active')`,
      [viewer.id],
    );
    if (!u || u.verified) return false;
    await enqueue(
      q,
      u.email,
      emails.accountCreated({ alias: u.alias, verifyUrl: `${appUrl()}/verify-email/${emailVerificationToken(viewer.id)}` }),
      viewer.id,
    );
    await audit(q, { actorId: viewer.id, action: "account.email_verification_resent", targetType: "user", targetId: viewer.id, ipHash: meta.ipHash });
    return true;
  });
}
