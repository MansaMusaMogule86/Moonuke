import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { AuthShell } from "@/components/layout/AuthShell";
import { Button } from "@/components/ui/Button";
import { Portrait } from "@/components/ui/Portrait";
import { getViewer } from "@/server/auth/request";
import { referralCreator } from "@/server/services/creatorReferral";

export const metadata: Metadata = { title: "Creator · DivaFans", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/**
 * Direct creator-to-fan vanity landing route:
 * Resolves `/divamira` -> `mira`, `/diva-isadora` -> `isadora`, or `/isadora` -> `isadora`.
 * - Static app routes (/signin, /signup, /studio, /admin, /owner, /join, etc.) always take precedence.
 * - Non-existent, discreet, private, or suspended handles return 404 (never leaked).
 * - Signed-in active users go directly to `/c/<handle>`.
 * - Unauthenticated fans land on a branded creator invitation card with preserved
 *   attribution (`creator=<handle>`) and safe return URL (`next=/c/<handle>`).
 */
async function resolveVanityCreator(rawVanity: string) {
  const clean = rawVanity.trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9-]{1,40}$/.test(clean)) return null;

  // 1. Exact handle match first
  const direct = await referralCreator(clean);
  if (direct) return direct;

  // 2. Strip leading "diva-" or "diva" vanity prefix (e.g. /divamira -> mira, /divaisadora -> isadora)
  const stripped = clean.replace(/^diva-?/, "");
  if (stripped && stripped !== clean) {
    return referralCreator(stripped);
  }
  return null;
}

export default async function CreatorVanityPage({
  params,
}: {
  params: Promise<{ vanity: string }>;
}) {
  const { vanity } = await params;
  const creator = await resolveVanityCreator(vanity);
  if (!creator) notFound();

  const viewer = await getViewer();
  if (viewer && viewer.status === "active") {
    redirect(`/c/${creator.handle}`);
  }

  const returnPath = `/c/${creator.handle}`;

  return (
    <AuthShell
      eyebrow={`Diva · ${creator.discipline}${creator.city ? ` · ${creator.city}` : ""}`}
      title={
        <>
          Join <em className="text-metal">{creator.displayName}</em> on DivaFans.
        </>
      }
      lede={
        <p>
          {creator.tagline ??
            "Create your free fan account, follow your favorite creators, and unlock exclusive content directly."}
        </p>
      }
    >
      <div className="flex items-center gap-4 rounded-[var(--radius-lg)] border border-line bg-ink-2 p-4">
        <Portrait alt="" study={creator.cover} className="arch h-20 w-16 shrink-0" sizes="80px" />
        <div className="min-w-0">
          <p className="truncate font-display text-[22px] leading-tight text-ivory">{creator.displayName}</p>
          <p className="mt-1 text-[12px] uppercase tracking-[0.18em] text-gold-soft">@{creator.handle}</p>
        </div>
      </div>

      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <Button
          href={`/signup?mode=fan&creator=${encodeURIComponent(creator.handle)}&next=${encodeURIComponent(returnPath)}`}
          size="lg"
          arrow
          className="w-full sm:w-auto"
        >
          Join as a fan
        </Button>
        <Button
          href={`/signin?next=${encodeURIComponent(returnPath)}`}
          size="lg"
          variant="outline"
          className="w-full sm:w-auto"
        >
          I already have an account
        </Button>
      </div>

      <p className="mt-6 text-[13px] leading-relaxed text-ash">
        Free to join. You&apos;ll return straight to {creator.displayName}&apos;s profile after signing up or logging in.
      </p>
    </AuthShell>
  );
}
