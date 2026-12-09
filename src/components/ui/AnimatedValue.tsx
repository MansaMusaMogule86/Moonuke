"use client";

import { useLayoutEffect, useRef } from "react";

/**
 * Counts a formatted figure ("$1,240.50", "38%", "12") up to its value when it first
 * renders or changes. The server renders the final text; reduced motion skips the count.
 */
export function AnimatedValue({ value }: { value: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const prev = useRef<number | null>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    const m = /^(\D*)([\d,]+(?:\.(\d+))?)(.*)$/.exec(value);
    if (!el || !m) return;
    const target = Number(m[2].replace(/,/g, ""));
    const decimals = m[3]?.length ?? 0;
    const from = prev.current ?? 0;
    prev.current = target;
    if (from === target || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      el.textContent = value;
      return;
    }
    const fmt = (n: number) =>
      m[1] + n.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) + m[4];
    const t0 = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / 700);
      el.textContent = k < 1 ? fmt(from + (target - from) * (1 - Math.pow(1 - k, 3))) : value;
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf);
      el.textContent = value;
    };
  }, [value]);

  return <span ref={ref}>{value}</span>;
}
