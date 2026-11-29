import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/layout/AuthShell";
import { t } from "@/lib/i18n";
import { getLocaleCookie, getViewer, RECRUIT_COOKIE } from "@/server/auth/request";
import { googleAuthEnabled } from "@/server/env";
import { referralCreator } from "@/server/services/creatorReferral";
import { resolvePostLoginDestination } from "@/server/services/workspace";
import { RegistrationFlow, type RegistrationMode } from "./RegistrationFlow";

export const metadata: Metadata = { title: "Join DivaFans", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

function sanitizeNext(raw?: string): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) return null;
  if (/[\x00-\x1F\x7F]/.test(trimmed)) return null;
  return trimmed;
}

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string; creator?: string; next?: string; recruit?: string }>;
}) {
  const [{ mode, creator: handle, next, recruit }, viewer, locale] = await Promise.all([
    searchParams,
    getViewer(),
    getLocaleCookie(),
  ]);
  const safeNext = sanitizeNext(next);

  if (viewer) redirect(await resolvePostLoginDestination(viewer, safeNext));

  const creator = handle ? await referralCreator(handle) : null;
  const cookieRecruit = (await cookies()).get(RECRUIT_COOKIE)?.value ?? null;
  const recruitCode = recruit?.trim() || cookieRecruit || null;

  const initialMode: RegistrationMode = creator
    ? "fan"
    : mode === "creator"
      ? "creator"
      : mode === "fan"
        ? "fan"
        : "choose";

  const effectiveNext = safeNext ?? (creator ? `/c/${creator.handle}` : null);

  return (
    <AuthShell
      locale={locale}
      returnTo="/signup"
      eyebrow={creator ? `${t(locale, "auth.signup.eyebrow")} · ${creator.displayName}` : t(locale, "auth.signup.eyebrow")}
      title={
        creator ? (
          <>
            {t(locale, "auth.signup.fanCta")} · <em className="text-metal">{creator.displayName}</em>
          </>
        ) : (
          t(locale, "auth.signup.title")
        )
      }
      lede={<p>{t(locale, "auth.signup.subtitle")}</p>}
    >
      <RegistrationFlow
        locale={locale}
        googleEnabled={googleAuthEnabled()}
        initialMode={initialMode}
        creatorHandle={creator?.handle ?? null}
        creatorDisplayName={creator?.displayName ?? null}
        nextPath={effectiveNext}
        recruitCode={recruitCode}
      />
    </AuthShell>
  );
}
