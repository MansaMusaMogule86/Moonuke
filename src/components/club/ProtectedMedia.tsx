"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";

/**
 * Shows unlocked creator media with friction against saving: no right-click, no drag,
 * no long-press save (a transparent shield sits on top), and the picture blurs whenever
 * the page loses focus or is printed. It can't stop a phone screenshot; the watermark
 * burned in on the server is what traces a leak.
 */
export function ProtectedMedia({ src, alt, className }: { src: string | string[]; alt: string; className?: string }) {
  const [hidden, setHidden] = useState(false);
  const [i, setI] = useState(0);
  const srcs = (Array.isArray(src) ? src : [src]).filter(Boolean);
  const cur = srcs[Math.min(i, srcs.length - 1)] ?? "";
  const video = cur.endsWith("#video");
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
  const veil = cn("h-full w-full object-cover transition-[filter] duration-300", hidden && "blur-2xl", className);
  return (
    <div className="mk-protected absolute inset-0 select-none" onContextMenu={(e) => e.preventDefault()} onDragStart={(e) => e.preventDefault()}>
      {video ? (
        <video
          key={cur}
          src={cur.slice(0, -"#video".length)}
          controls
          playsInline
          preload="metadata"
          controlsList="nodownload noplaybackrate"
          disablePictureInPicture
          aria-label={alt}
          className={cn(veil, "bg-black object-contain")}
        />
      ) : (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element -- signed, short-lived, per-viewer URL; must not be cached by the image optimiser */}
          <img src={cur} alt={alt} loading="lazy" decoding="async" draggable={false} className={veil} />
          <div aria-hidden className="absolute inset-0" />
        </>
      )}
      {srcs.length > 1 && (
        <div className="absolute bottom-3 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2 rounded-full bg-black/60 px-2 py-1 text-[12px] text-ivory backdrop-blur-sm">
          <button type="button" className="grid h-8 w-8 place-items-center rounded-full hover:bg-white/10 disabled:opacity-40" onClick={() => setI((n) => Math.max(0, n - 1))} disabled={i === 0} aria-label="Previous">‹</button>
          <span aria-live="polite">{i + 1} / {srcs.length}</span>
          <button type="button" className="grid h-8 w-8 place-items-center rounded-full hover:bg-white/10 disabled:opacity-40" onClick={() => setI((n) => Math.min(srcs.length - 1, n + 1))} disabled={i >= srcs.length - 1} aria-label="Next">›</button>
        </div>
      )}
      {hidden && (
        <p className="pointer-events-none absolute inset-0 grid place-items-center text-[12px] uppercase tracking-[0.2em] text-ivory/80">Protected content</p>
      )}
    </div>
  );
}
