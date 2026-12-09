"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";

/**
 * Shows unlocked creator media with friction against saving: no right-click, no drag,
 * no long-press save (a transparent shield sits on top), and the picture blurs whenever
 * the page loses focus or is printed. It can't stop a phone screenshot; the watermark
 * burned in on the server is what traces a leak.
 */
export function ProtectedMedia({ src, alt, className }: { src: string; alt: string; className?: string }) {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const hide = () => setHidden(true);
    const show = () => setHidden(document.visibilityState !== "visible");
    window.addEventListener("blur", hide);
    window.addEventListener("focus", show);
    document.addEventListener("visibilitychange", show);
    return () => {
      window.removeEventListener("blur", hide);
      window.removeEventListener("focus", show);
      document.removeEventListener("visibilitychange", show);
    };
  }, []);
  return (
    <div className="mk-protected absolute inset-0 select-none" onContextMenu={(e) => e.preventDefault()} onDragStart={(e) => e.preventDefault()}>
      {/* eslint-disable-next-line @next/next/no-img-element -- signed, short-lived, per-viewer URL; must not be cached by the image optimiser */}
      <img
        src={src}
        alt={alt}
        loading="lazy"
        decoding="async"
        draggable={false}
        className={cn("h-full w-full object-cover transition-[filter] duration-300", hidden && "blur-2xl", className)}
      />
      <div aria-hidden className="absolute inset-0" />
      {hidden && (
        <p className="absolute inset-0 grid place-items-center text-[12px] uppercase tracking-[0.2em] text-ivory/80">Protected content</p>
      )}
    </div>
  );
}
