import { t, type Locale } from "@/lib/i18n";

export function GoogleSignInButton({
  locale = "en",
  nextPath,
  creatorHandle,
  withDivider = true,
}: {
  locale?: Locale;
  nextPath?: string | null;
  creatorHandle?: string | null;
  withDivider?: boolean;
}) {
  const params = new URLSearchParams();
  if (nextPath) params.set("next", nextPath);
  if (creatorHandle) params.set("creator", creatorHandle);
  const query = params.toString();
  const href = query ? `/api/auth/google?${query}` : "/api/auth/google";

  return (
    <div>
      <a
        href={href}
        data-testid="google-signin-btn"
        className="flex h-12 w-full items-center justify-center gap-3 rounded-full border border-line-strong bg-plum/70 px-6 text-[14.5px] font-medium text-ivory shadow-[inset_0_1px_0_rgb(242_209_132/0.16)] transition-all duration-200 hover:border-gold/55 hover:bg-plum hover:shadow-[0_12px_28px_-14px_rgb(216_173_88/0.4)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5 shrink-0">
          <path
            fill="#4285F4"
            d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
          />
          <path
            fill="#34A853"
            d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
          />
          <path
            fill="#FBBC05"
            d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
          />
          <path
            fill="#EA4335"
            d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
          />
        </svg>
        <span>{t(locale, "auth.google.continue")}</span>
      </a>

      {withDivider && (
        <div className="my-6 flex items-center gap-4">
          <div className="h-px flex-1 bg-line" />
          <span className="text-[12px] uppercase tracking-[0.18em] text-ash">
            {t(locale, "auth.google.or")}
          </span>
          <div className="h-px flex-1 bg-line" />
        </div>
      )}
    </div>
  );
}
