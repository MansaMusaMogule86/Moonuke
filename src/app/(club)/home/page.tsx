import type { Metadata } from "next";
import Link from "next/link";
import { CheckoutButton } from "@/components/club/CheckoutButton";
import { PostActions } from "@/components/club/PostActions";
import { CreatorPlate } from "@/components/club/CreatorPlate";
import { Portrait } from "@/components/ui/Portrait";
import { formatLocalizedDate, formatPlural, t, type MessageKey } from "@/lib/i18n";
import { getLocaleCookie, requireViewer } from "@/server/auth/request";
import { myHomeFeed, type HomeFeedItem } from "@/server/services/fan";

export const metadata: Metadata = { title: "Home" };

const ACCESS_STATE_BADGE: Record<
  HomeFeedItem["access"],
  { lockedKey: MessageKey; unlockedKey: MessageKey; tone: string }
> = {
  preview: {
    lockedKey: "home.badge.free",
    unlockedKey: "home.badge.free",
    tone: "border-line-strong bg-obsidian/70 text-stone",
  },
  members: {
    lockedKey: "home.badge.subLocked",
    unlockedKey: "home.badge.subUnlocked",
    tone: "border-gold/35 bg-gold/[0.08] text-gold-soft",
  },
  vip: {
    lockedKey: "home.badge.vipLocked",
    unlockedKey: "home.badge.vipUnlocked",
    tone: "border-gold/45 bg-gold/[0.12] text-gold",
  },
  ppv: {
    lockedKey: "home.badge.ppvLocked",
    unlockedKey: "home.badge.ppvUnlocked",
    tone: "border-emerald-500/35 bg-emerald-500/[0.08] text-emerald-300",
  },
};

export default async function FanHomePage() {
  const [viewer, locale] = await Promise.all([
    requireViewer("club.discover"),
    getLocaleCookie(),
  ]);
  const feed = await myHomeFeed(viewer, { limit: 36 });

  return (
    <div className="mx-auto max-w-[980px] px-5 py-8 md:px-10 md:py-10">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-6">
        <div>
          <p className="text-[11px] uppercase tracking-[0.24em] text-gold-soft">
            {t(locale, "home.eyebrow")}
          </p>
          <h1 className="mt-1.5 font-display text-[clamp(30px,4vw,44px)] leading-[1.12] text-ivory">
            {t(locale, "home.title")}
          </h1>
          <p className="mt-1.5 text-[14px] text-stone">
            {t(locale, "home.subtitle")}
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Link
            href="/discover"
            className="inline-flex h-10 items-center rounded-full border border-line-strong px-4 text-[13px] text-ivory hover:border-gold/50"
          >
            {t(locale, "home.exploreCreators")}
          </Link>
          <Link
            href="/library"
            className="inline-flex h-10 items-center rounded-full border border-line px-4 text-[13px] text-stone hover:text-ivory"
          >
            {t(locale, "home.myAccess")}
          </Link>
        </div>
      </header>

      {!feed.hasConnections || feed.items.length === 0 ? (
        <section className="mt-8 space-y-8">
          <div className="lux-panel-gold relative overflow-hidden rounded-[var(--radius-xl)] p-7 md:p-10">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -end-16 -top-16 h-56 w-56 rounded-full bg-[radial-gradient(circle,rgb(242_41_136/0.18),transparent_70%)]"
            />
            <p className="relative text-[12px] font-medium tracking-[0.2em] text-gold-soft">
              {t(locale, "home.welcomeEyebrow")}
            </p>
            <h2 className="relative mt-2.5 font-display text-[30px] leading-snug text-ivory md:text-[34px]">
              {t(locale, "home.welcomeTitle")}
            </h2>
            <p className="relative mt-2.5 max-w-[58ch] text-[15px] leading-relaxed text-stone">
              {t(locale, "home.welcomeBody")}
            </p>
            <div className="relative mt-7">
              <Link
                href="/discover"
                className="inline-flex h-11 items-center rounded-full bg-[linear-gradient(180deg,var(--mk-gold-soft)_0%,var(--mk-gold)_100%)] px-6 text-[14px] font-medium tracking-[0.04em] text-ink shadow-[inset_0_1px_0_rgb(255_255_255/0.5),0_10px_28px_-10px_rgb(216_173_88/0.65)] transition hover:brightness-105"
              >
                {t(locale, "home.exploreCreators")}
              </Link>
            </div>
          </div>

          {feed.recommendedCreators.length > 0 && (
            <div>
              <div className="mb-4 flex items-baseline justify-between">
                <h3 className="font-display text-[22px] text-ivory">
                  {t(locale, "home.availableCreators")}
                </h3>
                <Link href="/discover" className="text-[13px] text-gold-soft underline underline-offset-4">
                  {t(locale, "home.seeAllExplore")}
                </Link>
              </div>
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {feed.recommendedCreators.map((c) => (
                  <CreatorPlate key={c.id} c={c} locale={locale} />
                ))}
              </div>
            </div>
          )}
        </section>
      ) : (
        <section aria-label={t(locale, "home.feedAria")} className="mt-8 space-y-6">
          {feed.items.map((item) => {
            const badge = ACCESS_STATE_BADGE[item.access];
            const stateLabel = t(locale, item.unlocked ? badge.unlockedKey : badge.lockedKey);
            const postHref = `/c/${item.creator.handle}#post-${item.id}`;

            return (
              <article
                key={item.id}
                className="overflow-hidden rounded-[var(--radius-lg)] border border-line bg-obsidian/65 transition-colors hover:border-line-strong"
              >
                {/* Creator header */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
                  <Link href={`/c/${item.creator.handle}`} className="flex items-center gap-3.5 group">
                    <div className="h-11 w-11 shrink-0 overflow-hidden rounded-full border border-line-strong">
                      <Portrait
                        study={item.creator.cover}
                        alt={item.creator.displayName}
                        className="h-full w-full"
                      />
                    </div>
                    <div>
                      <p className="font-display text-[19px] leading-tight text-ivory group-hover:text-gold-soft">
                        {item.creator.displayName}
                      </p>
                      <p className="text-[12px] text-stone">
                        <span className="ltr-isolate">@{item.creator.handle}</span> · {item.creator.discipline}
                      </p>
                    </div>
                  </Link>

                  <div className="flex items-center gap-2.5">
                    <span
                      className={`rounded-full border px-3 py-1 text-[11px] uppercase tracking-[0.16em] ${
                        item.unlocked
                          ? "border-emerald-500/35 bg-emerald-500/[0.08] text-emerald-300"
                          : badge.tone
                      }`}
                    >
                      {stateLabel}
                    </span>
                    <time dateTime={item.publishedAt} className="text-[12px] text-ash">
                      {formatLocalizedDate(item.publishedAt, locale, {
                        month: "short",
                        day: "numeric",
                      })}
                    </time>
                  </div>
                </div>

                {/* Post preview / media */}
                <div className="grid gap-5 p-5 md:grid-cols-[240px_1fr]">
                  <div className="relative aspect-[4/5] overflow-hidden rounded-[var(--radius-md)] border border-line bg-ink">
                    {item.unlocked && item.media?.[0] ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={item.media[0]}
                        alt=""
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full flex-col items-center justify-center bg-[radial-gradient(ellipse_at_50%_30%,rgba(201,164,107,0.18),transparent_70%),#100d13] p-5 text-center">
                        <span className="grid h-11 w-11 place-items-center rounded-full border border-gold/40 bg-obsidian/80 text-gold">
                          <svg aria-hidden viewBox="0 0 16 16" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.4">
                            <rect x="3" y="7" width="10" height="7" rx="1.5" />
                            <path d="M5 7V5a3 3 0 0 1 6 0v2" />
                          </svg>
                        </span>
                        <p className="mt-3 text-[11px] uppercase tracking-[0.18em] text-gold-soft">
                          {item.access === "ppv" && item.priceLabel
                            ? t(locale, "home.unlockFor", { price: item.priceLabel })
                            : item.access === "vip"
                              ? t(locale, "home.vipOnly")
                              : t(locale, "home.subscribersOnly")}
                        </p>
                      </div>
                    )}
                    <span className="absolute bottom-2.5 start-2.5 rounded-full border border-line bg-ink/80 px-2.5 py-0.5 text-[10px] uppercase tracking-[0.16em] text-stone backdrop-blur-sm">
                      {item.mediaKind === "set"
                        ? formatPlural(locale, item.mediaCount, "photos")
                        : item.mediaKind === "video"
                          ? t(locale, "home.media.video")
                          : t(locale, "home.media.photo")}
                    </span>
                  </div>

                  <div className="flex flex-col justify-between gap-4">
                    <div>
                      <p className="font-display text-[22px] leading-snug text-ivory">{item.teaser}</p>
                      {item.unlocked && item.body ? (
                        <p className="mt-2.5 text-[14px] leading-relaxed text-stone">{item.body}</p>
                      ) : (
                        <p className="mt-2.5 text-[13px] leading-relaxed text-ash">
                          {item.access === "ppv" && item.priceLabel
                            ? t(locale, "home.locked.ppv", { price: item.priceLabel })
                            : item.access === "vip"
                              ? t(locale, "home.locked.vip")
                              : t(locale, "home.locked.members")}
                        </p>
                      )}
                      {item.unlocked && <PostActions postId={item.id} teaser={item.teaser} liked={item.liked} locale={locale} />}
                    </div>

                    {/* One obvious primary action */}
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                      {item.unlocked ? (
                        <Link
                          href={postHref}
                          className="inline-flex h-10 items-center rounded-full border border-gold/45 bg-gold/[0.1] px-5 text-[13px] font-medium text-gold-soft hover:bg-gold/[0.18]"
                        >
                          {t(locale, item.access === "preview" ? "home.viewPost" : "home.viewUnlockedPost")}
                        </Link>
                      ) : item.access === "ppv" && item.priceLabel ? (
                        <CheckoutButton target={{ kind: "post", id: item.id }} size="md">
                          {t(locale, "home.unlockFor", { price: item.priceLabel })}
                        </CheckoutButton>
                      ) : item.requiredTier ? (
                        <CheckoutButton target={{ kind: "tier", id: item.requiredTier.id }} variant="outline" size="md">
                          {t(locale, "home.subscribeToAccessPrice", { price: item.requiredTier.priceLabel })}
                        </CheckoutButton>
                      ) : (
                        <Link
                          href={`/c/${item.creator.handle}`}
                          className="inline-flex h-10 items-center rounded-full border border-gold/45 px-5 text-[13px] text-gold-soft hover:bg-gold/[0.1]"
                        >
                          {t(locale, "home.subscribeToAccess")}
                        </Link>
                      )}

                      <Link
                        href={`/c/${item.creator.handle}`}
                        className="inline-flex items-center gap-1 text-[12px] text-stone underline underline-offset-4 hover:text-ivory"
                      >
                        <span>{t(locale, "home.visitCreator", { name: item.creator.displayName })}</span>
                        <span aria-hidden="true" className="inline-block rtl-flip">→</span>
                      </Link>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}
