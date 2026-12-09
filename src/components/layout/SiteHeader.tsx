"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Symbol } from "@/components/brand/Symbol";
import { Wordmark } from "@/components/brand/Wordmark";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { brand } from "@/config/brand";
import { primaryNav, shouldPrefetch } from "@/config/navigation";
import { cn } from "@/lib/cn";
import { ThemeToggle } from "@/components/ui/ThemeToggle";

/**
 * Public navigation. Labels and destinations come from the single map in
 * src/config/navigation.ts (shared with the footer). The directory link says
 * "Sign In to Browse" until the visitor is a signed-in member. There is no
 * pricing page (each creator sets prices), so none is linked. Old homepage
 * anchors (#circle, #tiers, #vault) still resolve.
 */

/** Primary registration entry: Fan signup or Creator application. */
export const JOIN_HREF = "/signup";

const navLink =
  "relative block rounded-full px-4 py-2.5 text-[14px] text-ivory/90 transition-colors duration-[260ms] after:absolute after:inset-x-4 after:bottom-1.5 after:h-px after:origin-left after:scale-x-0 after:bg-gold after:transition-transform after:duration-[260ms] hover:text-gold-soft hover:after:scale-x-100 focus-visible:text-gold-soft focus-visible:after:scale-x-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";

export function SiteHeader({ overlay = false, canBrowse = false }: { overlay?: boolean; canBrowse?: boolean }) {
  const nav = primaryNav(canBrowse);
  const [solid, setSolid] = useState(!overlay);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!overlay) return;
    const onScroll = () => setSolid(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [overlay]);

  return (
    <>
      <header
        className={cn(
          "inset-x-0 top-0 z-50 transition-[background-color,border-color,backdrop-filter] duration-[520ms]",
          overlay ? "fixed" : "sticky",
          overlay && !solid && "mk-force-dark",
          solid
            ? "border-b border-line bg-ink/88 backdrop-blur-md"
            : "bg-gradient-to-b from-ink/80 via-ink/35 to-transparent",
        )}
      >
        <div className="container-wide flex h-[68px] items-center justify-between gap-4 lg:h-[84px]">
          <Link href="/" className="flex items-center gap-3 rounded-md">
            <span className="sr-only">{`${brand.name} home`}</span>
            <Symbol size={44} className="h-10 w-10 lg:h-12 lg:w-12" />
            <Wordmark decorative tone="duotone" className="text-[16px] sm:text-[18px] lg:text-[20px]" />
          </Link>

          <nav aria-label="Primary" className="hidden lg:block">
            <ul className="flex items-center gap-2 xl:gap-4">
              {nav.map((item) => (
                <li key={item.id}>
                  <Link href={item.href} prefetch={shouldPrefetch(item, canBrowse)} className={navLink}>
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <div className="flex items-center gap-2.5">
            <ThemeToggle />
            <Button
              href="/signin"
              size="sm"
              variant="outline"
              className="hidden h-11 border-line-strong bg-ink/50 px-5 text-[13.5px] backdrop-blur-sm hover:border-gold/60 sm:inline-flex"
            >
              Log in
            </Button>
            <Button
              href={JOIN_HREF}
              size="sm"
              className="hidden h-11 px-5 text-[13.5px] shadow-[inset_0_1px_0_rgb(255_255_255/0.5),0_8px_24px_-8px_rgb(216_173_82/0.55)] md:inline-flex"
            >
              {`Join ${brand.name}`}
            </Button>
            <button
              type="button"
              onClick={() => setOpen(true)}
              aria-label="Open menu"
              aria-haspopup="dialog"
              aria-expanded={open}
              className="grid h-11 w-11 place-items-center rounded-full border border-line-strong bg-ink-2/80 text-ivory transition-colors hover:border-gold/60 lg:hidden"
            >
              <svg aria-hidden viewBox="0 0 20 20" className="h-4 w-4">
                <path d="M3 6.5h14M3 13.5h14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
            </button>
          </div>
        </div>
      </header>

      <Sheet open={open} onOpenChange={setOpen} title={brand.name} description={brand.descriptor}>
        <nav aria-label="Mobile">
          <ul className="divide-y divide-line">
            {nav.map((item) => (
              <li key={item.id}>
                <Link
                  href={item.href}
                  prefetch={shouldPrefetch(item, canBrowse)}
                  onClick={() => setOpen(false)}
                  className="flex min-h-14 items-center justify-between rounded-md text-[18px] text-ivory transition-colors active:text-gold focus-visible:text-gold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
                >
                  {item.label}
                  <svg aria-hidden viewBox="0 0 20 20" className="h-4 w-4 text-gold">
                    <path d="M7 4l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="1.5" />
                  </svg>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="mt-6 grid gap-3 pb-2">
          <Button href={JOIN_HREF} className="w-full" onClick={() => setOpen(false)}>
            {`Join ${brand.name}`}
          </Button>
          <Button href="/signin" variant="outline" className="w-full" onClick={() => setOpen(false)}>
            Log in
          </Button>
          <p className="text-center text-[13px] text-ash">Joining is by personal invitation.</p>
        </div>
      </Sheet>
    </>
  );
}
