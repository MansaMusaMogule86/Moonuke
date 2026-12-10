import { cn } from "@/lib/cn";

/**
 * Moving smoke: two copies of the smoke photo churning against each other.
 * Set opacity, mask and position with className; it glows on dark surfaces and turns to dark wisps on light ones.
 */
export function Smoke({ className, src = "/brand/atmosphere-smoke.jpg", priority }: { className?: string; src?: string; priority?: boolean }) {
  return (
    <div aria-hidden className={cn("mk-smoke pointer-events-none absolute inset-0 overflow-hidden", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" decoding="async" fetchPriority={priority ? "high" : undefined} loading={priority ? undefined : "lazy"} className="mk-smoke-layer mk-smoke-a" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" decoding="async" loading={priority ? undefined : "lazy"} className="mk-smoke-layer mk-smoke-b" />
    </div>
  );
}
