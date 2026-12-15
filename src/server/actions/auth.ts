"use server";

import { appUrl } from "@/server/env";
import { linkOrigin, onCrmHost } from "@/server/net/host";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { deliverPending } from "@/server/email/outbox";
import { requestPasswordReset, resetPassword } from "@/server/services/recovery";
import type { FormState } from "@/lib/forms";
import { clearSession, getViewer, LOCALE_COOKIE, requestMeta, requireViewer, setLocaleCookie, setSessionCookie, setWorkspaceCookie } from "@/server/auth/request";
import { isTrustedDevice } from "@/server/auth/trustedDevice";
import { normalizeLocale } from "@/lib/i18n";
import { system } from "@/server/db";
import { bucketKey } from "@/server/auth/crypto";
import { isAppError } from "@/server/errors";
import { activateProvisionedAccount, redeemInvitation, registerPublicFan, resendVerificationEmail, signIn, upgradeToCreatorWithInvitation } from "@/server/services/accounts";
import { RECRUIT_COOKIE } from "@/server/auth/request";
import { APPLICATION_SOCIAL_PLATFORMS, submitCreatorApplication, type ApplicationSocialPlatform } from "@/server/services/creatorApplications";
import { notifyOwnersOfApplication } from "@/server/services/telegram";
import { captureCreatorReferralAtSignup, resolveRecruitmentCode } from "@/server/services/creatorReferralsAndWithdrawals";
import { registerFanViaReferral } from "@/server/services/creatorReferral";
import { confirmEmail } from "@/server/services/emailVerification";
import { resolvePostLoginDestination } from "@/server/services/workspace";
import { recordLoginFailure } from "@/server/security/monitor";
import { hit, hitIp, LIMITS } from "@/server/services/rateLimit";
import { activateSchema, applySchema, creatorApplySchema, fieldErrors, forgotSchema, publicCreatorApplicationSchema, publicFanSignupSchema, resetSchema, signinSchema } from "@/server/validation";

const str = (fd: FormData, k: string) => (typeof fd.get(k) === "string" ? (fd.get(k) as string) : "");

export async function signInAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const values = { email: str(fd, "email") };
  const next = str(fd, "next") || null;
  const parsed = signinSchema.safeParse({ email: str(fd, "email"), password: str(fd, "password") });
  if (!parsed.success) return { status: "error", message: "Enter your email and password.", fields: fieldErrors(parsed.error), values };

  const meta = await requestMeta();
  let destination: string;
  try {
    await hitIp("signin", meta.ipHash, LIMITS.signinIp);
    await hit(`signin:email:${bucketKey("email", parsed.data.email)}`, LIMITS.signinEmail);
    const r = await signIn(parsed.data.email, parsed.data.password, meta);
    await setSessionCookie(r.sessionToken);
    // A device trusted at an earlier two-step sign-in skips the code (password still checked above).
    if (r.viewer.mfa === "pending" && r.viewer.sessionId && (await isTrustedDevice(r.viewer.id))) {
      await system((q) =>
        q.query(`update app.sessions set mfa_verified_at = now() where public_id = $1 and user_id = $2 and revoked_at is null`, [r.viewer.sessionId, r.viewer.id]),
      );
      r.viewer = { ...r.viewer, mfa: "verified", aal: 2 };
    }
    await setWorkspaceCookie(r.viewer.role === "creator" ? "studio" : "fan");
    // Preserve active locale cookie (or hydrate from user's saved preferred_locale)
    try {
      const existingLocale = (await cookies()).get(LOCALE_COOKIE)?.value;
      if (existingLocale) {
        const normalized = normalizeLocale(existingLocale);
        await system((q) =>
          q.query(`update app.users set preferred_locale = $2, updated_at = now() where id = $1`, [
            r.viewer.id,
            normalized,
          ]),
        );
      } else {
        const rows = await system((q) =>
          q.query<{ preferred_locale: string | null }>(
            `select preferred_locale from app.users where id = $1`,
            [r.viewer.id],
          ),
        );
        if (rows[0]?.preferred_locale) {
          await setLocaleCookie(normalizeLocale(rows[0].preferred_locale));
        }
      }
    } catch {
      // Never block sign-in on locale sync
    }
    destination = await resolvePostLoginDestination(r.viewer, next);
  } catch (e) {
    if (isAppError(e) && e.code === "rate_limited") await recordLoginFailure(parsed.data.email, null, meta.security, "rate_limited");
    if (isAppError(e)) return { status: "error", message: e.message, values };
    throw e;
  }
  redirect(destination);
}

/** A signed-in fan accepts a creator invitation issued to their own address (A27). */
export async function upgradeToCreatorAction(token: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const values = { alias: str(fd, "alias") };
  const viewer = await requireViewer();
  const meta = await requestMeta();
  let active = false;
  try {
    await hitIp("apply", meta.ipHash, LIMITS.applySubmit);
    await hit(`apply:token:${bucketKey("invite", token)}`, LIMITS.applySubmit);
    active = (await upgradeToCreatorWithInvitation(token, viewer, values.alias, meta)).active;
  } catch (e) {
    if (isAppError(e)) return { status: "error", message: e.message, fields: e.field ? { [e.field]: e.message } : undefined, values };
    throw e;
  }
  await setWorkspaceCookie("studio");
  redirect(active ? "/studio" : "/pending");
}

export async function applyAction(token: string, _prev: FormState, fd: FormData): Promise<FormState> {
  // Echo consent choices so a failed submit doesn't silently untick them (React resets the form). Never echo the password.
  const values = { alias: str(fd, "alias"), email: str(fd, "email"), adult: str(fd, "adult"), terms: str(fd, "terms"), recruitCode: str(fd, "recruitCode") };
  const schema = str(fd, "role") === "creator" ? creatorApplySchema : applySchema;
  const parsed = schema.safeParse({
    alias: str(fd, "alias"),
    email: str(fd, "email"),
    password: str(fd, "password"),
    adult: fd.get("adult"),
    terms: fd.get("terms"),
  });
  if (!parsed.success) return { status: "error", message: "Please check the highlighted fields.", fields: fieldErrors(parsed.error), values };

  const isCreatorApply = str(fd, "role") === "creator";
  const rawCode = (str(fd, "recruitCode") || (await cookies()).get(RECRUIT_COOKIE)?.value || "").trim().toLowerCase();
  const recruitCode = /^[a-z0-9_-]{4,32}$/.test(rawCode) ? rawCode : null;
  // Pre-validate the code before creating the account: an unknown or
  // inactive code is a field error, and applying never depends on it.
  if (isCreatorApply && recruitCode && !(await resolveRecruitmentCode(recruitCode))) {
    return {
      status: "error",
      message: "That creator referral code is invalid or no longer active. Remove it or fix it to continue.",
      fields: { recruitCode: "That creator referral code is invalid or no longer active." },
      values,
    };
  }

  const meta = await requestMeta();
  let active = false;
  try {
    await hitIp("apply", meta.ipHash, LIMITS.applySubmit);
    await hit(`apply:token:${bucketKey("invite", token)}`, LIMITS.applySubmit);
    const r = await redeemInvitation(token, parsed.data, meta);
    active = r.active;
    await setSessionCookie(r.sessionToken);
    if (active) await setWorkspaceCookie("studio");
    // Attribution only: records who referred this creator. It grants no
    // role, no privileges, and no money; approval still decides everything.
    if (isCreatorApply && recruitCode) {
      try {
        await captureCreatorReferralAtSignup({ referredUserId: r.userId, recruitmentCode: recruitCode });
        (await cookies()).delete(RECRUIT_COOKIE);
      } catch (e) {
        // The account is already created; a referral hiccup must not block
        // it. The service guards self-referral, cycles, and duplicates, and
        // the code stays in the form for a correction on review.
        if (!isAppError(e)) throw e;
      }
    }
  } catch (e) {
    if (isAppError(e)) {
      return { status: "error", message: e.message, fields: e.field ? { [e.field]: e.message } : undefined, values };
    }
    throw e;
  }
  redirect(active ? "/studio" : "/pending");
}

/** Join as a fan through a creator's link. The handle is validated server-side. */
export async function fanSignupAction(handle: string, _prev: FormState, fd: FormData): Promise<FormState> {
  // Echo consent choices; never echo the password.
  const values = { alias: str(fd, "alias"), email: str(fd, "email"), adult: str(fd, "adult"), terms: str(fd, "terms") };
  const parsed = applySchema.safeParse({
    alias: str(fd, "alias"),
    email: str(fd, "email"),
    password: str(fd, "password"),
    adult: fd.get("adult"),
    terms: fd.get("terms"),
  });
  if (!parsed.success) return { status: "error", message: "Please check the highlighted fields.", fields: fieldErrors(parsed.error), values };

  const meta = await requestMeta();
  try {
    await hitIp("apply", meta.ipHash, LIMITS.applySubmit);
    await hit(`signup:creator:${bucketKey("invite", handle)}`, LIMITS.applySubmit);
    const r = await registerFanViaReferral(handle, { alias: parsed.data.alias, email: parsed.data.email, password: parsed.data.password }, meta);
    await setSessionCookie(r.sessionToken);
  } catch (e) {
    if (isAppError(e)) return { status: "error", message: e.message, fields: e.field ? { [e.field]: e.message } : undefined, values };
    throw e;
  }
  // The account waits for the owner's approval.
  redirect("/pending");
}

/** Confirm an email address from its link. A POST (the page's button), so link scanners can't confirm by prefetching. */
export async function confirmEmailAction(token: string, _prev: FormState): Promise<FormState> {
  const meta = await requestMeta();
  try {
    await hitIp("verify_email", meta.ipHash, LIMITS.verifyEmail);
    const ok = await confirmEmail(token, meta);
    return ok
      ? { status: "success", message: "Thanks, your email address is confirmed." }
      : { status: "error", message: "This confirmation link is no longer valid." };
  } catch (e) {
    if (isAppError(e)) return { status: "error", message: e.message };
    throw e;
  }
}

/** Activate a provisioned creator account. Never echoes passwords; same limits as applications. */
export async function activateAction(token: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const values = { adult: str(fd, "adult"), terms: str(fd, "terms") };
  const parsed = activateSchema.safeParse({
    temporaryPassword: str(fd, "temporaryPassword"),
    password: str(fd, "password"),
    confirm: str(fd, "confirm"),
    adult: fd.get("adult"),
    terms: fd.get("terms"),
  });
  if (!parsed.success) return { status: "error", message: "Please check the highlighted fields.", fields: fieldErrors(parsed.error), values };
  const meta = await requestMeta();
  try {
    await hitIp("activate", meta.ipHash, LIMITS.applySubmit);
    await hit(`activate:token:${bucketKey("invite", token)}`, LIMITS.applySubmit);
    await activateProvisionedAccount(token, { temporaryPassword: parsed.data.temporaryPassword, password: parsed.data.password }, meta);
  } catch (e) {
    if (isAppError(e)) return { status: "error", message: e.code === "invalid_invitation" ? "That didn't work. Check the temporary password, or ask for a new link." : e.message, fields: e.field ? { [e.field]: e.message } : undefined, values };
    throw e;
  }
  redirect("/signin?activated=1");
}

export async function signOutAction() {
  await clearSession();
  // On the CRM address, stay there. Relative, and the host is the request's own (same check as the proxy), never a value from the form.
  if (await onCrmHost()) redirect("/signin");
  // Absolute, so the other auth-only addresses still land on the website.
  redirect(`${appUrl()}/`);
}

// ---------------------------------------------------------------- password recovery

export async function forgotPasswordAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const parsed = forgotSchema.safeParse({ email: str(fd, "email") });
  if (!parsed.success) return { status: "error", message: "Enter a valid email address.", fields: fieldErrors(parsed.error) };
  const meta = await requestMeta();
  try {
    await hitIp("forgot", meta.ipHash, LIMITS.forgotIp);
    await hit(`forgot:email:${bucketKey("email", parsed.data.email)}`, LIMITS.forgotEmail);
    // Asked from the CRM address: the link opens there, so the owner finishes on the CRM sign-in page.
    await requestPasswordReset(parsed.data.email, meta, await linkOrigin());
    after(() => deliverPending().catch(() => {}));
  } catch (e) {
    if (isAppError(e)) return { status: "error", message: e.message };
    throw e;
  }
  // Identical response whether or not the account exists.
  return { status: "success", message: "If an account uses that address, a reset link is on its way. It expires in 30 minutes." };
}

export async function resetPasswordAction(token: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const parsed = resetSchema.safeParse({ password: str(fd, "password"), confirm: str(fd, "confirm") });
  if (!parsed.success) return { status: "error", message: "Please check the highlighted fields.", fields: fieldErrors(parsed.error) };
  const meta = await requestMeta();
  try {
    await hitIp("reset", meta.ipHash, LIMITS.resetSubmit);
    await hit(`reset:token:${bucketKey("reset", token)}`, LIMITS.resetSubmit);
    await resetPassword(token, parsed.data.password, meta);
    after(() => deliverPending().catch(() => {}));
  } catch (e) {
    if (isAppError(e)) return { status: "error", message: e.message };
    throw e;
  }
  redirect("/signin?reset=1");
}

// ---------------------------------------------------------------- public fan signup & creator application

/** Free public Fan registration (no creator approval or social handles required). */
export async function publicFanSignupAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const values = {
    alias: str(fd, "alias"),
    email: str(fd, "email"),
    adult: str(fd, "adult"),
    terms: str(fd, "terms"),
  };
  const next = str(fd, "next") || null;
  const creatorHandle = str(fd, "creator") || null;

  const parsed = publicFanSignupSchema.safeParse({
    alias: str(fd, "alias"),
    email: str(fd, "email"),
    password: str(fd, "password"),
    adult: fd.get("adult"),
    terms: fd.get("terms"),
  });
  if (!parsed.success) {
    return { status: "error", message: "Please check the highlighted fields.", fields: fieldErrors(parsed.error), values };
  }

  const meta = await requestMeta();
  let destination = "/home";
  try {
    await hitIp("apply", meta.ipHash, LIMITS.applySubmit);
    await hit(`signup:email:${bucketKey("email", parsed.data.email)}`, LIMITS.applySubmit);
    const r = await registerPublicFan(
      {
        email: parsed.data.email,
        password: parsed.data.password,
        alias: parsed.data.alias,
        creatorHandle,
      },
      meta,
    );
    await setSessionCookie(r.sessionToken);
    await setWorkspaceCookie("fan");
    after(() => deliverPending().catch(() => {}));
    const fallbackNext = next ?? (r.creatorHandle ? `/c/${r.creatorHandle}` : null);
    destination = await resolvePostLoginDestination(r.viewer, fallbackNext);
  } catch (e) {
    if (isAppError(e)) {
      return { status: "error", message: e.message, fields: e.field ? { [e.field]: e.message } : undefined, values };
    }
    throw e;
  }
  redirect(destination);
}

/** Public "Apply as a Diva" creator application (never grants creator privileges automatically). */
export async function creatorApplicationAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const values: Record<string, string> = {
    fullName: str(fd, "fullName"),
    email: str(fd, "email"),
    desiredCreatorName: str(fd, "desiredCreatorName"),
    desiredHandle: str(fd, "desiredHandle"),
    bioPitch: str(fd, "bioPitch"),
    telegram: str(fd, "telegram"),
    recruitmentCode: str(fd, "recruitmentCode"),
    adult: str(fd, "adult"),
    terms: str(fd, "terms"),
  };
  const socials: Partial<Record<ApplicationSocialPlatform, string>> = {};
  for (const p of APPLICATION_SOCIAL_PLATFORMS) {
    const v = str(fd, p);
    values[p] = v;
    if (v.trim()) socials[p] = v.trim();
  }

  const parsed = publicCreatorApplicationSchema.safeParse({
    fullName: str(fd, "fullName"),
    email: str(fd, "email"),
    desiredCreatorName: str(fd, "desiredCreatorName"),
    desiredHandle: str(fd, "desiredHandle"),
    bioPitch: str(fd, "bioPitch"),
    telegram: str(fd, "telegram"),
    recruitmentCode: str(fd, "recruitmentCode"),
    adult: fd.get("adult"),
    terms: fd.get("terms"),
  });
  if (!parsed.success) {
    return { status: "error", message: "Please check the highlighted fields.", fields: fieldErrors(parsed.error), values };
  }

  const cookieCode = (await cookies()).get(RECRUIT_COOKIE)?.value ?? "";
  const recruitmentCode = parsed.data.recruitmentCode || cookieCode || null;

  const meta = await requestMeta();
  try {
    await hitIp("apply", meta.ipHash, LIMITS.applySubmit);
    await hit(`creator_app:email:${bucketKey("email", parsed.data.email)}`, LIMITS.applySubmit);
    const res = await submitCreatorApplication(
      {
        fullName: parsed.data.fullName,
        email: parsed.data.email,
        desiredCreatorName: parsed.data.desiredCreatorName,
        desiredHandle: parsed.data.desiredHandle,
        socials,
        bioPitch: parsed.data.bioPitch,
        telegram: parsed.data.telegram,
        recruitmentCode,
      },
      meta,
    );
    after(() => Promise.all([deliverPending(), notifyOwnersOfApplication(res.id)]).catch(() => {}));
    return {
      status: "success",
      message: `Application received for ${res.publicName} (@${res.desiredHandle}). Our team reviews every creator request and will email you with next steps.`,
    };
  } catch (e) {
    if (isAppError(e)) {
      return { status: "error", message: e.message, fields: e.field ? { [e.field]: e.message } : undefined, values };
    }
    throw e;
  }
}

/** Rate-limited resend of the 7-day email verification link for the signed-in account. */
export async function resendVerificationEmailAction(_prev: FormState): Promise<FormState> {
  const viewer = await getViewer();
  if (!viewer) return { status: "error", message: "Sign in to resend your verification email." };
  if (viewer.emailVerified) return { status: "success", message: "Your email address is already verified." };
  const meta = await requestMeta();
  try {
    await hitIp("verify_email", meta.ipHash, LIMITS.verifyEmail);
    await hit(`verify_resend:${viewer.id}`, LIMITS.forgotEmail);
    await resendVerificationEmail(viewer, meta);
    after(() => deliverPending().catch(() => {}));
    return { status: "success", message: "A fresh confirmation link is on its way to your email." };
  } catch (e) {
    if (isAppError(e)) return { status: "error", message: e.message };
    throw e;
  }
}
