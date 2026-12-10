import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/layout/AuthShell";
import { t } from "@/lib/i18n";
import { sanitizeInternalPath } from "@/lib/safePath";
import { getLocaleCookie, getViewer, RECRUIT_COOKIE } from "@/server/auth/request";
import { googleAuthEnabled } from "@/server/env";
import { featureEnabled } from "@/server/flags";
import { referralCreator } from "@/server/services/creatorReferral";
import { resolvePostLoginDestination } from "@/server/services/workspace";
import { RegistrationFlow, type EntryChoice, type RegistrationMode } from "./RegistrationFlow";

export const metadata: Metadata = { title: "Join DivaFans", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ creator?: string; next?: string; recruit?: string; mode?: string }>;
}) {
  const [{ creator: handle, next, recruit, mode }, viewer, locale] = await Promise.all([
    searchParams,
    getViewer(),
    getLocaleCookie(),
  ]);
  const safeNext = sanitizeInternalPath(next);

  if (viewer) redirect(await resolvePostLoginDestination(viewer, safeNext));

  const creator = handle && featureEnabled("creator_referrals") ? await referralCreator(handle) : null;
  const cookieRecruit = (await cookies()).get(RECRUIT_COOKIE)?.value ?? null;
  const recruitCode = recruit?.trim() || cookieRecruit || null;

  // Invitation-only: the fan form needs a live creator invite link; everyone else applies as a creator.
  const initialMode: RegistrationMode = creator ? "fan" : "creator";
  // Without an invite link, ask fan or creator first; a creator referral code or ?mode= skips the question.
  const initialChoice: EntryChoice = mode === "creator" || recruitCode ? "creator" : mode === "fan" ? "fan-info" : "ask";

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
        initialChoice={initialChoice}
        creatorHandle={creator?.handle ?? null}
        creatorDisplayName={creator?.displayName ?? null}
        nextPath={effectiveNext}
        recruitCode={recruitCode}
      />
    </AuthShell>
  );
}
