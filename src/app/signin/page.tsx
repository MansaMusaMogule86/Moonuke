import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { GoogleSignInButton } from "@/components/auth/GoogleSignInButton";
import { AuthShell } from "@/components/layout/AuthShell";
import { t } from "@/lib/i18n";
import { isDiscoveryPath, sanitizeInternalPath, signInHref } from "@/lib/safePath";
import { getLocaleCookie, getViewer } from "@/server/auth/request";
import { googleAuthEnabled } from "@/server/env";
import { resolvePostLoginDestination } from "@/server/services/workspace";
import { SignInForm } from "./SignInForm";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ reset?: string; activated?: string; next?: string; oauth?: string }>;
}) {
  const [{ reset, activated, next, oauth }, viewer, locale] = await Promise.all([
    searchParams,
    getViewer(),
    getLocaleCookie(),
  ]);
  const safeNext = sanitizeInternalPath(next);
  if (viewer) redirect(await resolvePostLoginDestination(viewer, safeNext));
  const fromDiscover = isDiscoveryPath(safeNext);
  const googleEnabled = googleAuthEnabled();
  const oauthMessage =
    oauth === "cancelled"
      ? t(locale, "auth.google.cancelled")
      : oauth === "unavailable"
        ? t(locale, "auth.google.unavailable")
        : oauth === "no_account"
          ? t(locale, "auth.google.noAccount")
          : oauth === "failed"
          ? t(locale, "auth.google.failed")
          : null;

  return (
    <AuthShell
      locale={locale}
      returnTo={signInHref(safeNext)}
      eyebrow={t(locale, "auth.signin.eyebrow")}
      title={t(locale, "auth.signin.title")}
      lede={
        fromDiscover ? (
          <p data-testid="signin-discover-note">{t(locale, "auth.signin.discoverNote")}</p>
        ) : (
          <p>
            {t(locale, "auth.signin.newHere")}{" "}
            <Link
              href={safeNext ? `/signup?next=${encodeURIComponent(safeNext)}` : "/signup"}
              className="text-gold underline decoration-gold/40 underline-offset-4 hover:decoration-gold"
            >
              {t(locale, "auth.signin.joinLink")}
            </Link>
          </p>
        )
      }
    >
      {oauthMessage && (
        <p role="alert" className="mb-6 rounded-[var(--radius-md)] border border-pink/40 bg-pink/[0.08] px-4 py-3 text-[14px] text-ivory">
          {oauthMessage}
        </p>
      )}
      {activated === "1" && (
        <p role="status" className="mb-8 rounded-[var(--radius-md)] border border-gold/35 bg-gold/[0.06] px-4 py-3 text-[14px] text-gold-soft">
          Your creator account is active. Sign in with your new password; you&apos;ll set up two-step sign-in next.
        </p>
      )}
      {reset === "1" && (
        <p role="status" className="mb-8 rounded-[var(--radius-md)] border border-gold/35 bg-gold/[0.06] px-4 py-3 text-[14px] text-gold-soft">
          Your password was changed and every session was signed out. Sign in with the new password.
        </p>
      )}
      {googleEnabled && <GoogleSignInButton locale={locale} nextPath={safeNext} />}
      <SignInForm next={safeNext ?? undefined} locale={locale} />
      <p className="mt-8 text-[14px] text-stone">
        <Link href="/forgot" className="text-gold underline decoration-gold/40 underline-offset-4 hover:decoration-gold">
          {t(locale, "auth.signin.forgot")}
        </Link>
      </p>
    </AuthShell>
  );
}
