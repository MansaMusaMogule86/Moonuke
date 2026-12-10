import { Smoke } from "@/components/ui/Smoke";
import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * Reusable layered cinematic atmospheric backdrop for authenticated shells,
 * Creator Studio, Account & Settings, Fan Dashboard, and Auth screens.
 *
 * Uses GPU-light static radial gradients + optional ultra-subtle silk smoke /
 * gold-pink light ribbon texture with soft edge masking and mix-blend-screen.
 * Respects prefers-reduced-motion automatically (zero continuous blur animations).
 */
export function CinematicBackdrop({
  variant = "ambient",
  texture = "smoke",
  className,
}: {
  variant?: "ambient" | "studio" | "auth";
  texture?: "smoke" | "ribbons" | "none";
  className?: string;
}) {
  const imgSrc =
    texture === "ribbons"
      ? "/brand/atmosphere-ribbons.jpg"
      : texture === "smoke"
        ? "/brand/atmosphere-smoke.jpg"
        : null;

  return (
    <div
      aria-hidden="true"
      className={cn(
        "pointer-events-none fixed inset-0 -z-10 overflow-hidden select-none",
        className,
      )}
    >
      {/* Layer 1: Deep black foundation with subtle tonal variation */}
      <div className="absolute inset-0 bg-[linear-gradient(180deg,var(--mk-ink)_0%,var(--mk-ink-2)_48%,var(--mk-ink)_100%)]" />

      {/* Layer 2: Atmospheric gold & magenta radial lighting */}
      <div
        className={cn(
          "absolute inset-0",
          variant === "studio" &&
            "bg-[radial-gradient(58%_42%_at_82%_8%,rgb(242_41_136/0.18)_0%,transparent_68%),radial-gradient(52%_40%_at_18%_4%,rgb(216_173_88/0.15)_0%,transparent_68%),radial-gradient(90%_40%_at_30%_100%,rgb(242_41_136/0.12)_0%,transparent_70%),radial-gradient(70%_55%_at_50%_100%,rgb(52_16_31/0.35)_0%,transparent_75%)]",
          variant === "ambient" &&
            "bg-[radial-gradient(60%_46%_at_14%_6%,rgb(216_173_88/0.16)_0%,transparent_68%),radial-gradient(50%_44%_at_88%_14%,rgb(242_41_136/0.20)_0%,transparent_68%),radial-gradient(90%_40%_at_70%_100%,rgb(242_41_136/0.14)_0%,transparent_70%),radial-gradient(78%_60%_at_50%_0%,rgb(52_16_31/0.5)_0%,transparent_76%)]",
          variant === "auth" &&
            "bg-[radial-gradient(70%_55%_at_75%_25%,rgb(216_173_88/0.15)_0%,transparent_68%),radial-gradient(62%_50%_at_25%_78%,rgb(242_41_136/0.15)_0%,transparent_68%),radial-gradient(85%_70%_at_50%_50%,rgb(52_16_31/0.48)_0%,transparent_80%)]",
        )}
      />

      {/* Layer 2b: slow gold light sweep */}
      <div className="mk-sweep" />

      {/* Layer 3: moving smoke, or the still ribbon texture */}
      {imgSrc && texture === "smoke" && (
        <Smoke
          src={imgSrc}
          className={cn("lux-mask-soft inset-x-0 bottom-auto top-0 h-[72vh]", variant === "studio" || variant === "auth" ? "opacity-[0.3]" : "opacity-[0.36]")}
        />
      )}
      {imgSrc && texture === "ribbons" && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={imgSrc}
          alt=""
          loading="lazy"
          decoding="async"
          className={cn(
            "lux-mask-soft absolute inset-x-0 top-0 h-[72vh] w-full object-cover mix-blend-screen",
            variant === "studio"
              ? "opacity-[0.2]"
              : variant === "auth"
                ? "opacity-[0.20]"
                : "opacity-[0.24]",
          )}
        />
      )}
    </div>
  );
}

/**
 * Translucent dark-plum/obsidian glass surface with restrained gold or pink
 * illuminated top edge and smooth hover elevation.
 */
export function LuxuryPanel({
  accent = "default",
  className,
  children,
  id,
  ariaLabelledBy,
}: {
  accent?: "default" | "gold" | "pink";
  className?: string;
  children: ReactNode;
  id?: string;
  ariaLabelledBy?: string;
}) {
  return (
    <section
      id={id}
      aria-labelledby={ariaLabelledBy}
      className={cn(
        "relative overflow-hidden rounded-[var(--radius-xl)] p-6 md:p-8 transition-[border-color,box-shadow] duration-[260ms] ease-lux",
        accent === "gold"
          ? "lux-panel-gold"
          : accent === "pink"
            ? "lux-panel-pink"
            : "lux-panel",
        className,
      )}
    >
      {/* Top luminous specular hairline */}
      <span
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute inset-x-8 top-0 h-px",
          accent === "pink"
            ? "bg-[linear-gradient(90deg,transparent,rgb(242_41_136/0.55),rgb(242_209_132/0.4),transparent)]"
            : "bg-[linear-gradient(90deg,transparent,rgb(242_209_132/0.42),transparent)]",
        )}
      />
      {children}
    </section>
  );
}

/**
 * Premium KPI metric card for Creator Studio overview & analytics.
 * Never invents numbers — renders exact verified server values with tabular figures.
 */
export function KpiCard({
  label,
  value,
  sub,
  href,
  accent = "gold",
}: {
  label: string;
  value: string | number;
  sub?: string;
  href?: string;
  accent?: "gold" | "pink";
}) {
  const inner = (
    <>
      <span
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute inset-x-5 top-0 h-px transition-opacity duration-[260ms]",
          accent === "pink"
            ? "bg-[linear-gradient(90deg,transparent,rgb(242_41_136/0.65),transparent)] opacity-75 group-hover:opacity-100"
            : "bg-[linear-gradient(90deg,transparent,rgb(242_209_132/0.55),transparent)] opacity-75 group-hover:opacity-100",
        )}
      />
      <div className="flex items-center justify-between gap-2">
        <p className="text-[12px] font-medium tracking-[0.14em] uppercase text-stone">
          {label}
        </p>
        <span
          aria-hidden="true"
          className={cn(
            "h-2 w-2 rounded-full",
            accent === "pink"
              ? "bg-pink shadow-[0_0_10px_rgb(242_41_136/0.8)]"
              : "bg-gold shadow-[0_0_10px_rgb(216_173_88/0.7)]",
          )}
        />
      </div>
      <p className="mt-3 font-display text-[36px] leading-none text-ivory tabular-nums">
        {value}
      </p>
      {sub && <p className="mt-2.5 text-[13px] text-stone/90">{sub}</p>}
    </>
  );

  const cls = cn(
    "group relative block overflow-hidden rounded-[var(--radius-lg)] lux-panel p-5 md:p-6 transition-[border-color,transform,box-shadow] duration-[260ms] ease-lux",
    href &&
      (accent === "pink"
        ? "hover:-translate-y-0.5 hover:border-pink/50 hover:shadow-[0_18px_40px_-20px_rgb(242_41_136/0.35)]"
        : "hover:-translate-y-0.5 hover:border-gold/55 hover:shadow-[0_18px_40px_-20px_rgb(216_173_88/0.35)]"),
  );

  return href ? (
    <Link href={href} className={cls}>
      {inner}
    </Link>
  ) : (
    <div className={cls}>{inner}</div>
  );
}
