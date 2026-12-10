import { timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { normalizeLocale } from "@/lib/i18n";
import {
  LOCALE_COOKIE,
  requestMeta,
  setLocaleCookie,
  setSessionCookie,
  setWorkspaceCookie,
} from "@/server/auth/request";
import { system } from "@/server/db";
import { env, googleAuthEnabled } from "@/server/env";
import { isAppError } from "@/server/errors";
import { log } from "@/server/log";
import {
  authenticateWithGoogle,
  decodeGoogleOAuthCookie,
  exchangeGoogleCode,
  GOOGLE_OAUTH_COOKIE,
} from "@/server/services/googleAuth";
import { hitIp, LIMITS } from "@/server/services/rateLimit";
import { resolvePostLoginDestination } from "@/server/services/workspace";

export async function GET(request: NextRequest) {
  const jar = await cookies();
  const rawStateCookie = jar.get(GOOGLE_OAUTH_COOKIE)?.value;
  // Always clear one-time OAuth state cookie immediately
  jar.delete(GOOGLE_OAUTH_COOKIE);

  if (!googleAuthEnabled()) {
    return NextResponse.redirect(new URL("/signin?oauth=unavailable", env().APP_URL));
  }

  const errorParam = request.nextUrl.searchParams.get("error");
  if (errorParam) {
    return NextResponse.redirect(new URL("/signin?oauth=cancelled", env().APP_URL));
  }

  const code = request.nextUrl.searchParams.get("code");
  const state = request.nextUrl.searchParams.get("state");
  const payload = decodeGoogleOAuthCookie(rawStateCookie);

  if (!code || !state || !payload) {
    log("warn", "google.callback_failed", { reason: !payload ? "state_cookie_missing" : "code_or_state_missing" });
    return NextResponse.redirect(new URL("/signin?oauth=failed", env().APP_URL));
  }

  const stateBuf = Buffer.from(state);
  const expectedBuf = Buffer.from(payload.state);
  if (stateBuf.length !== expectedBuf.length || !timingSafeEqual(stateBuf, expectedBuf)) {
    log("warn", "google.callback_failed", { reason: "state_mismatch" });
    return NextResponse.redirect(new URL("/signin?oauth=failed", env().APP_URL));
  }

  try {
    const meta = await requestMeta();
    await hitIp("signin", meta.ipHash, LIMITS.signinIp);

    const profile = await exchangeGoogleCode(code, payload.nonce, payload.verifier);
    const r = await authenticateWithGoogle(
      profile,
      { creatorHandle: payload.creator },
      meta,
    );

    await setSessionCookie(r.sessionToken);
    await setWorkspaceCookie(r.viewer.role === "creator" ? "studio" : "fan");

    // Preserve active locale cookie or hydrate saved preferred_locale
    try {
      const existingLocale = jar.get(LOCALE_COOKIE)?.value;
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

    const fallbackNext = payload.next ?? (r.attributedHandle ? `/c/${r.attributedHandle}` : null);
    const destination = await resolvePostLoginDestination(r.viewer, fallbackNext);
    return NextResponse.redirect(new URL(destination, env().APP_URL));
  } catch (e) {
    const reason = isAppError(e) && e.code === "not_found" ? "no_account" : "failed";
    log("warn", "google.callback_failed", { reason: isAppError(e) ? `${e.code}: ${e.message}` : String((e as Error)?.message ?? e).slice(0, 200) });
    return NextResponse.redirect(new URL(`/signin?oauth=${reason}`, env().APP_URL));
  }
}
