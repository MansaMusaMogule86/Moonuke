import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/brand/Logo";
import { Symbol } from "@/components/brand/Symbol";
import { Wordmark } from "@/components/brand/Wordmark";
import { brand } from "@/config/brand";
import { t, type Locale } from "@/lib/i18n";
import { switchLocaleAction } from "@/server/actions/workspace";
import { ThemeToggle } from "@/components/ui/ThemeToggle";

/**
 * Shell for sign-in, invitation, pending, reset and age-check screens.
 * Desktop: a smoky obsidian & champagne gold brand panel beside the form.
 * Mobile: a compact header with the DF monogram, then the form first.
 */
export function AuthShell({
  eyebrow,
  title,
  lede,
  locale = "en",
  returnTo = "/signin",
  children,
}: {
  eyebrow: string;
  title: ReactNode;
  lede?: ReactNode;
  locale?: Locale;
  returnTo?: string;
  children: ReactNode;
}) {
  const localeSwitcher = (
    <div className="flex items-center gap-2">
    <ThemeToggle />
    <form action={switchLocaleAction} className="flex items-center">
      <input type="hidden" name="returnTo" value={returnTo} />
      <div
        role="group"
        aria-label={t(locale, "common.language")}
        data-testid="auth-locale-switcher"
        className="inline-flex items-center rounded-full border border-line bg-obsidian/70 p-0.5 text-[11px]"
      >
        {(
          [
            { code: "en", label: "EN" },
            { code: "fr", label: "FR" },
            { code: "ar", label: "العربية" },
          ] as const
        ).map((lang) => (
          <button
            key={lang.code}
            type="submit"
            name="locale"
            value={lang.code}
            aria-pressed={locale === lang.code}
            className={
              locale === lang.code
                ? "rounded-full bg-gold/[0.18] px-2.5 py-0.5 font-medium text-gold-soft"
                : "rounded-full px-2.5 py-0.5 text-ash transition-colors hover:text-ivory"
            }
          >
            {lang.label}
          </button>
        ))}
      </div>
    </form>
    </div>
  );

  return (
    <div className="min-h-[100svh] bg-ink lg:grid lg:grid-cols-12">
      <aside className="smoke-cinematic relative hidden overflow-hidden border-e border-line bg-ink-2 lg:col-span-5 lg:flex lg:flex-col lg:justify-between lg:p-12">
        {/* Subtle luminous silk ribbon texture aligned with homepage hero */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/brand/atmosphere-ribbons.jpg"
          alt=""
          loading="lazy"
          decoding="async"
          aria-hidden="true"
          className="lux-mask-soft pointer-events-none absolute inset-0 h-full w-full object-cover opacity-[0.22] mix-blend-screen"
        />
        <div className="relative flex items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-3 self-start rounded-md">
            <span className="sr-only">{`${brand.name} home`}</span>
            <Symbol size={36} />
            <Wordmark decorative tone="duotone" className="text-[16px]" />
          </Link>
          {localeSwitcher}
        </div>
        <div className="relative flex flex-col items-center text-center">
          <Logo className="h-52 xl:h-64" sizes="320px" />
          <div aria-hidden className="hairline-pink mt-8 w-40" />
          <p className="mt-6 max-w-xs text-[15px] leading-relaxed text-stone">{brand.tagline}.</p>
        </div>
        <p className="relative text-[13px] text-ash">{t(locale, "auth.signup.creatorBadge")}</p>
      </aside>

      <div className="smoke-ambient flex min-h-[100svh] flex-col lg:col-span-7">
        <header className="container-wide flex h-[72px] items-center justify-between border-b border-line/60 lg:hidden">
          <Link href="/" className="flex items-center gap-3 rounded-md">
            <span className="sr-only">{`${brand.name} home`}</span>
            <Symbol size={40} />
            <Wordmark decorative tone="duotone" className="text-[16px]" />
          </Link>
          {localeSwitcher}
        </header>
        <main id="main" className="flex flex-1 flex-col justify-center px-5 pb-16 pt-8 sm:px-10 lg:px-16 lg:py-16 xl:px-24">
          <div className="w-full max-w-md">
            <p className="eyebrow">{eyebrow}</p>
            <h1 className="mt-4 font-display text-[clamp(2.25rem,5vw,3.25rem)] leading-[1.1] tracking-[-0.015em] text-ivory">{title}</h1>
            {lede && <div className="mt-4 text-[16px] leading-relaxed text-stone">{lede}</div>}
            <div className="mt-10">{children}</div>
          </div>
        </main>
      </div>
    </div>
  );
}
