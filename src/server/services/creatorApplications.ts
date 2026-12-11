import "server-only";
import { asViewer, system } from "@/server/db";
import { can, type Viewer } from "@/server/auth/permissions";
import { AppError } from "@/server/errors";
import { enqueue } from "@/server/email/outbox";
import { emails } from "@/server/email/templates";
import { appUrl } from "@/server/env";
import { checkText } from "@/server/ai/safety";
import { validateCreatorChosenName } from "@/lib/creatorName";
import { normalizeSocial, type Platform } from "@/server/imports/social";
import { audit } from "./audit";
import { resolveRecruitmentCode } from "./creatorReferralsAndWithdrawals";
import { openWhiteGloveCase } from "./onboarding";

export const APPLICATION_SOCIAL_PLATFORMS = [
  "instagram",
  "tiktok",
  "x",
  "youtube",
  "snapchat",
  "facebook",
  "website",
] as const;
export type ApplicationSocialPlatform = (typeof APPLICATION_SOCIAL_PLATFORMS)[number];

export type SubmittedSocialProfile = {
  platform: ApplicationSocialPlatform;
  raw: string;
  handle: string;
  url: string;
  verified: false;
};

const HANDLE_RE = /^[a-z0-9][a-z0-9-]{1,30}$/;

/**
 * Reserved handles that cannot be requested by creator applicants to prevent
 * impersonation of system routes, staff, administrators, or brand identities.
 */
export const RESERVED_HANDLES = new Set([
  "admin",
  "administrator",
  "owner",
  "owners",
  "support",
  "help",
  "divafans",
  "diva",
  "system",
  "moderator",
  "mod",
  "staff",
  "studio",
  "api",
  "signin",
  "signup",
  "login",
  "logout",
  "register",
  "pending",
  "invite",
  "join",
  "recruit",
  "account",
  "settings",
  "discover",
  "home",
  "library",
  "messages",
  "notifications",
  "security",
  "privacy",
  "terms",
  "billing",
  "payouts",
  "official",
  "house",
  "thehouse",
]);

const PLATFORM_HOSTS: Record<Exclude<ApplicationSocialPlatform, "website">, string[]> = {
  instagram: ["instagram.com"],
  tiktok: ["tiktok.com"],
  x: ["x.com", "twitter.com"],
  youtube: ["youtube.com", "youtu.be"],
  snapchat: ["snapchat.com"],
  facebook: ["facebook.com", "fb.com"],
};

const PRIVATE_HOST_RE = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|0\.0\.0\.0|\[::1\]|::1)/i;

/**
 * Normalizes a single creator-application social input (either a bare @handle or
 * an https:// URL) into a canonical, validated profile record.
 * Never marks a profile as verified (URL validity != ownership proof).
 */
export function parseApplicationSocial(
  platform: ApplicationSocialPlatform,
  rawInput: string,
): SubmittedSocialProfile {
  const raw = rawInput.trim();
  if (!raw || raw.length > 300) {
    throw new AppError("validation", `Invalid ${platform} profile.`, platform);
  }
  if (/^(javascript|data|vbscript|file):/i.test(raw)) {
    throw new AppError("validation", `Unsafe link rejected for ${platform}.`, platform);
  }

  if (platform === "website") {
    const candidate = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    let u: URL;
    try {
      u = new URL(candidate);
    } catch {
      throw new AppError("validation", "Enter a valid https:// website URL.", "website");
    }
    if (u.protocol !== "https:" || u.username || u.password) {
      throw new AppError("validation", "Website must use https:// without embedded credentials.", "website");
    }
    const host = u.hostname.toLowerCase();
    if (!host.includes(".") || PRIVATE_HOST_RE.test(host)) {
      throw new AppError("validation", "Enter a public website domain.", "website");
    }
    u.hash = "";
    const normalized = normalizeSocial({ platform: "website", handle: host.replace(/^www\./, ""), url: u.toString() });
    return { platform: "website", raw, handle: normalized.handle, url: normalized.url, verified: false };
  }

  // Platform-specific: accept either @handle / handle OR an https:// URL on that platform's domain
  if (/^https?:\/\//i.test(raw)) {
    let u: URL;
    try {
      u = new URL(raw);
    } catch {
      throw new AppError("validation", `Enter a valid ${platform} handle or https:// URL.`, platform);
    }
    if (u.protocol !== "https:" || u.username || u.password) {
      throw new AppError("validation", `${platform} link must use https://.`, platform);
    }
    const host = u.hostname.toLowerCase().replace(/^(www\.|m\.|mobile\.)/, "");
    if (!PLATFORM_HOSTS[platform].includes(host)) {
      throw new AppError("validation", `That URL does not belong to ${platform}.`, platform);
    }
    const segs = u.pathname.split("/").filter(Boolean);
    const rawHandle =
      platform === "snapchat" && segs[0]?.toLowerCase() === "add"
        ? segs[1]
        : segs[0];
    const cleanHandle = (rawHandle ?? "").replace(/^@/, "");
    if (!cleanHandle) {
      throw new AppError("validation", `Include your profile username in the ${platform} URL.`, platform);
    }
    const normalized = normalizeSocial({ platform: platform as Platform, handle: cleanHandle });
    return { platform, raw, handle: normalized.handle, url: normalized.url, verified: false };
  }

  // Bare handle
  const cleanHandle = raw.replace(/^@/, "");
  try {
    const normalized = normalizeSocial({ platform: platform as Platform, handle: cleanHandle });
    return { platform, raw, handle: normalized.handle, url: normalized.url, verified: false };
  } catch (e) {
    if (e instanceof AppError) throw new AppError("validation", e.message, platform);
    throw e;
  }
}

export type CreatorApplicationInput = {
  fullName: string;
  email: string;
  desiredCreatorName: string;
  desiredHandle: string;
  socials: Partial<Record<ApplicationSocialPlatform, string>>;
  bioPitch?: string;
  /** Optional Telegram username (@name or a t.me link) so the owner can contact the applicant. */
  telegram?: string;
  recruitmentCode?: string | null;
};

export type CreatorApplicationRecord = {
  id: string;
  email: string;
  fullName: string;
  desiredCreatorName: string;
  desiredHandle: string;
  socialProfiles: SubmittedSocialProfile[];
  bioPitch: string | null;
  telegram: string | null;
  recruitmentCode: string | null;
  status: "pending" | "approved" | "rejected" | "withdrawn";
  reviewNote: string | null;
  createdAt: Date;
  reviewedAt: Date | null;
};

/**
 * Public creator application submission.
 * Strictly preserves the invite-only creator policy:
 * - Creates a pending application record in `app.creator_applications` ONLY.
 * - NEVER creates a creator user, NEVER grants creator/studio access, and NEVER
 *   bypasses owner approval or allowlist requirements.
 */
export async function submitCreatorApplication(
  input: CreatorApplicationInput,
  meta: { ipHash: string | null },
): Promise<{ id: string; desiredHandle: string; publicName: string }> {
  const email = input.email.trim().toLowerCase();
  const fullName = input.fullName.trim();
  const desiredHandle = input.desiredHandle.trim().toLowerCase().replace(/^@/, "");

  if (fullName.length < 2 || fullName.length > 80) {
    throw new AppError("validation", "Enter your name (2–80 characters).", "fullName");
  }
  const nameCheck = validateCreatorChosenName(input.desiredCreatorName);
  if (!nameCheck.ok) {
    throw new AppError("validation", nameCheck.error, "desiredCreatorName");
  }
  const safetyName = checkText(nameCheck.chosenName);
  if (!safetyName.ok) {
    throw new AppError("validation", safetyName.reason ?? "Choose another creator name.", "desiredCreatorName");
  }
  if (!HANDLE_RE.test(desiredHandle)) {
    throw new AppError("validation", "Username must be 2–31 lowercase letters, numbers, or hyphens.", "desiredHandle");
  }
  if (RESERVED_HANDLES.has(desiredHandle)) {
    throw new AppError("validation", "That username is reserved. Please choose another.", "desiredHandle");
  }

  const parsedSocials: SubmittedSocialProfile[] = [];
  for (const platform of APPLICATION_SOCIAL_PLATFORMS) {
    const val = input.socials[platform]?.trim();
    if (!val) continue;
    parsedSocials.push(parseApplicationSocial(platform, val));
  }
  if (parsedSocials.length === 0) {
    throw new AppError(
      "validation",
      "Provide at least one valid social media profile (Instagram, TikTok, X, YouTube, Snapchat, Facebook, or website).",
      "instagram",
    );
  }

  const telegram = input.telegram?.trim().replace(/^(https?:\/\/)?(t\.me|telegram\.me)\//i, "").replace(/^@/, "").toLowerCase() || null;
  if (telegram && !/^[a-z0-9_]{5,32}$/.test(telegram)) {
    throw new AppError("validation", "Enter your Telegram username, like @yourname (5–32 letters, numbers or _).", "telegram");
  }
  const bioPitch = input.bioPitch?.trim() ? input.bioPitch.trim().slice(0, 1000) : null;
  const rawCode = input.recruitmentCode?.trim().toLowerCase() || null;
  let validCode: string | null = null;
  if (rawCode) {
    if (!/^[a-z0-9_-]{4,32}$/.test(rawCode) || !(await resolveRecruitmentCode(rawCode))) {
      throw new AppError("validation", "That creator referral code is invalid or no longer active.", "recruitmentCode");
    }
    validCode = rawCode;
  }

  const id = await system(async (q) => {
    const blocked = await q.one(`select 1 from app.creator_application_blocks where email = $1`, [email]);
    if (blocked) throw new AppError("forbidden", "We can't accept an application from this email address.", "email");

    const existingPending = await q.one<{ id: string }>(
      `select id from app.creator_applications where email = $1 and status = 'pending'`,
      [email],
    );
    if (existingPending) {
      throw new AppError(
        "conflict",
        "An application with this email is already pending review. Our team will reach out once reviewed.",
        "email",
      );
    }

    const handleTaken = await q.one<{ taken: boolean }>(
      `select exists(select 1 from app.creators where handle = $1) as taken`,
      [desiredHandle],
    );
    if (handleTaken?.taken) {
      throw new AppError("conflict", "That username is already taken. Choose another.", "desiredHandle");
    }

    const row = await q
      .one<{ id: string }>(
        `insert into app.creator_applications (
           email, full_name, desired_creator_name, desired_handle,
           social_profiles, bio_pitch, recruitment_code,
           adult_attested_at, terms_accepted_at, ip_hash, telegram
         ) values ($1, $2, $3, $4, $5::jsonb, $6, $7, now(), now(), $8, $9)
         returning id`,
        [
          email,
          fullName,
          nameCheck.chosenName,
          desiredHandle,
          JSON.stringify(parsedSocials),
          bioPitch,
          validCode,
          meta.ipHash,
          telegram,
        ],
      )
      .catch((e: { code?: string }) => {
        if (e?.code === "23505") {
          throw new AppError(
            "conflict",
            "An application with this email is already pending review.",
            "email",
          );
        }
        throw e;
      });

    await audit(q, {
      actorId: null,
      action: "creator_application.submit",
      targetType: "creator_application",
      targetId: row!.id,
      ipHash: meta.ipHash,
      metadata: { desiredHandle, platforms: parsedSocials.map((s) => s.platform), hasRecruitmentCode: !!validCode },
    });

    // Tell every active owner (outbox: the email exists only if the application committed).
    const owners = await q.query<{ id: string; email: string }>(`select id, email::text as email from app.users where role = 'owner' and status = 'active'`);
    for (const o of owners) {
      await enqueue(q, o.email, emails.creatorApplicationReceived({ creatorName: nameCheck.publicName, handle: desiredHandle, fullName, email, telegram, url: `${appUrl()}/admin/onboarding` }), o.id);
    }

    return row!.id;
  });

  return { id, desiredHandle, publicName: nameCheck.publicName };
}

/** Owner-only list of public creator applications (enforced both here and by RLS). */
export async function listCreatorApplications(viewer: Viewer): Promise<CreatorApplicationRecord[]> {
  if (!can(viewer, "applications.review")) throw new AppError("forbidden", "Not allowed.");
  return asViewer(viewer, async (q) => {
    const rows = await q.query<{
      id: string;
      email: string;
      full_name: string;
      desired_creator_name: string;
      desired_handle: string;
      social_profiles: SubmittedSocialProfile[];
      bio_pitch: string | null;
      telegram: string | null;
      recruitment_code: string | null;
      status: "pending" | "approved" | "rejected" | "withdrawn";
      review_note: string | null;
      created_at: Date;
      reviewed_at: Date | null;
    }>(
      `select id, email::text as email, full_name, desired_creator_name, desired_handle::text as desired_handle,
              social_profiles, bio_pitch, telegram, recruitment_code::text as recruitment_code,
              status, review_note, created_at, reviewed_at
         from app.creator_applications
        order by (status = 'pending') desc, created_at desc
        limit 200`,
    );
    return rows.map((r) => ({
      id: r.id,
      email: r.email,
      fullName: r.full_name,
      desiredCreatorName: r.desired_creator_name,
      desiredHandle: r.desired_handle,
      socialProfiles: Array.isArray(r.social_profiles) ? r.social_profiles : [],
      bioPitch: r.bio_pitch,
      telegram: r.telegram,
      recruitmentCode: r.recruitment_code,
      status: r.status,
      reviewNote: r.review_note,
      createdAt: r.created_at,
      reviewedAt: r.reviewed_at,
    }));
  });
}

/**
 * Owner-only approval of a public creator application:
 * 1. Marks the pending application 'approved' with audit trail.
 * 2. Adds the applicant's email to `app.creator_allowlist` (owner-authorized).
 * 3. Opens a white-glove onboarding case and issues a single-use, email-locked,
 *    14-day private creator invitation link.
 * Never grants creator privileges automatically — the applicant must still
 * redeem the private invite, verify email, and pass verification (two-step sign-in is optional, A22).
 */
export async function approveCreatorApplicationAndInvite(
  owner: Viewer,
  input: { id: string; note?: string; sendEmail?: boolean },
  meta: { ipHash?: string | null } = {},
): Promise<{ caseId: string; token: string; expiresAt: Date; emailed: boolean }> {
  if (!can(owner, "applications.review") || !can(owner, "creators.verify")) {
    throw new AppError("forbidden", "Not allowed.");
  }

  const app = await asViewer(owner, async (q) => {
    const row = await q.one<{
      id: string;
      email: string;
      full_name: string;
      desired_creator_name: string;
      desired_handle: string;
      status: string;
    }>(
      `update app.creator_applications
          set status = 'approved',
              reviewed_by = $2,
              reviewed_at = now(),
              review_note = $3,
              updated_at = now()
        where id = $1 and status = 'pending'
        returning id, email::text as email, full_name, desired_creator_name, desired_handle::text as desired_handle, status`,
      [input.id, owner.id, input.note?.trim() || "Approved — private white-glove invitation issued."],
    );
    if (!row) throw new AppError("conflict", "Application was already reviewed or not found.");
    await audit(q, {
      actorId: owner.id,
      action: "creator_application.approved",
      targetType: "creator_application",
      targetId: row.id,
      ipHash: meta.ipHash ?? null,
    });
    return row;
  });

  // Authorize email in creator_allowlist (owner-approved) before issuing creator invitation
  await system(async (q) => {
    await q.query(
      `insert into app.creator_allowlist (email, source) values ($1, 'production') on conflict do nothing`,
      [app.email.toLowerCase()],
    );
  });

  return openWhiteGloveCase(
    owner,
    {
      name: app.desired_creator_name || app.full_name,
      email: app.email,
      note: input.note?.trim() || `Approved from public application (@${app.desired_handle})`,
      sendEmail: input.sendEmail,
    },
    meta,
  );
}
export async function decideCreatorApplication(
  viewer: Viewer,
  input: { id: string; decision: "approved" | "rejected"; note?: string },
  meta: { ipHash?: string | null } = {},
): Promise<void> {
  if (!can(viewer, "applications.review")) throw new AppError("forbidden", "Not allowed.");
  await asViewer(viewer, async (q) => {
    const updated = await q.one<{ id: string }>(
      `update app.creator_applications
          set status = $2,
              reviewed_by = $3,
              reviewed_at = now(),
              review_note = $4,
              updated_at = now()
        where id = $1 and status = 'pending'
        returning id`,
      [input.id, input.decision, viewer.id, input.note?.trim() || null],
    );
    if (!updated) throw new AppError("conflict", "Application was already reviewed or not found.");
    await audit(q, {
      actorId: viewer.id,
      action: `creator_application.${input.decision}`,
      targetType: "creator_application",
      targetId: input.id,
      ipHash: meta.ipHash ?? null,
    });
  });
}

/**
 * Owner-only "Block" (decision A31): reject the pending application and stop
 * its email address from applying again. One transaction under RLS.
 */
export async function blockCreatorApplication(
  viewer: Viewer,
  input: { id: string; note?: string },
  meta: { ipHash?: string | null } = {},
): Promise<void> {
  if (!can(viewer, "applications.review")) throw new AppError("forbidden", "Not allowed.");
  await asViewer(viewer, async (q) => {
    const row = await q.one<{ email: string }>(
      `update app.creator_applications
          set status = 'rejected', reviewed_by = $2, reviewed_at = now(), review_note = $3, updated_at = now()
        where id = $1 and status = 'pending'
        returning email::text as email`,
      [input.id, viewer.id, input.note?.trim() || "Blocked: this email can no longer apply."],
    );
    if (!row) throw new AppError("conflict", "Application was already reviewed or not found.");
    await q.query(
      `insert into app.creator_application_blocks (email, application_id, blocked_by) values ($1, $2, $3) on conflict do nothing`,
      [row.email, input.id, viewer.id],
    );
    await audit(q, {
      actorId: viewer.id,
      action: "creator_application.blocked",
      targetType: "creator_application",
      targetId: input.id,
      ipHash: meta.ipHash ?? null,
    });
  });
}
