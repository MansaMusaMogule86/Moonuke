import type { ReactNode } from "react";

/**
 * Compact Studio page header: practical sans-serif title, optional eyebrow,
 * a short lede and a right-aligned primary action. Replaces the oversized
 * display headings and per-page back-links the sidebar now covers.
 */
export function StudioHeader({
  title,
  eyebrow,
  lede,
  actions,
}: {
  title: ReactNode;
  eyebrow?: ReactNode;
  lede?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="relative flex flex-wrap items-end justify-between gap-5 pb-6">
      <div className="min-w-0">
        {eyebrow && (
          <p className="inline-flex items-center gap-2 text-[12px] font-medium uppercase tracking-[0.2em] text-gold-soft">
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-pink shadow-[0_0_8px_var(--mk-pink)]" />
            <span>{eyebrow}</span>
          </p>
        )}
        <h1 className="mt-2 font-display text-[32px] leading-[1.08] tracking-[-0.015em] text-ivory md:text-[40px]">
          {title}
        </h1>
        {lede && <p className="mt-2.5 max-w-2xl text-[15px] leading-relaxed text-stone">{lede}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-[linear-gradient(90deg,rgb(216_173_88/0.40)_0%,rgb(242_41_136/0.30)_45%,transparent_100%)]"
      />
    </header>
  );
}
