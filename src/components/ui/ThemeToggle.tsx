"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";

type Theme = "dark" | "light";

/** Light/dark switch. The server reads the mk_theme cookie, so pages render in the right theme with no flash. */
export function ThemeToggle({ className }: { className?: string }) {
  const [theme, setTheme] = useState<Theme>("dark");
  useEffect(() => setTheme(document.documentElement.dataset.theme === "light" ? "light" : "dark"), []);

  function toggle() {
    const next: Theme = theme === "light" ? "dark" : "light";
    document.documentElement.dataset.theme = next;
    document.cookie = `mk_theme=${next}; Path=/; Max-Age=31536000; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
    setTheme(next);
  }

  const light = theme === "light";
  return (
    <button
      type="button"
      role="switch"
      onClick={toggle}
      aria-label="Light theme"
      aria-checked={light}
      className={cn(
        "group relative inline-flex h-9 w-[68px] shrink-0 items-center rounded-full border border-line-strong p-1 transition-[border-color,background] duration-500",
        "bg-[linear-gradient(90deg,rgb(27_17_28),rgb(52_16_31))] hover:border-gold/60",
        light && "bg-[linear-gradient(90deg,#fdf3dc,#f6e2c4)]",
        className,
      )}
    >
      {/* tiny stars by night, a warm haze by day */}
      <span aria-hidden className={cn("absolute end-3 top-2 h-[3px] w-[3px] rounded-full bg-gold-soft transition-opacity duration-500", light && "opacity-0")} />
      <span aria-hidden className={cn("absolute end-5 bottom-2.5 h-[2px] w-[2px] rounded-full bg-pink-soft transition-opacity duration-500", light && "opacity-0")} />
      <span
        aria-hidden
        className={cn(
          "relative grid h-7 w-7 place-items-center rounded-full transition-transform duration-500 ease-[cubic-bezier(0.3,1.4,0.4,1)]",
          "bg-[radial-gradient(circle_at_35%_30%,#fff6dc,#f2d184_45%,#d8ad58)] text-[#3a2508] shadow-[0_0_14px_rgb(242_209_132/0.55)]",
          light ? "translate-x-[32px] rtl:-translate-x-[32px]" : "translate-x-0",
        )}
      >
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
          {light ? (
            <>
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
            </>
          ) : (
            <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" fill="currentColor" />
          )}
        </svg>
      </span>
    </button>
  );
}
