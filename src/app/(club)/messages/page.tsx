import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/Badge";
import { Portrait } from "@/components/ui/Portrait";
import { cn } from "@/lib/cn";
import { formatLocalizedDate, t } from "@/lib/i18n";
import { getLocaleCookie, requireViewer } from "@/server/auth/request";
import { myFanConversations } from "@/server/services/messaging";
import { myMessagingPause } from "@/server/services/blasts";
import { PauseBanner } from "@/components/messaging/PauseBanner";

export const metadata: Metadata = { title: "Messages · Fan View" };

type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function MessagesPage({ searchParams }: { searchParams?: SP }) {
  const [viewer, locale] = await Promise.all([
    requireViewer("club.discover"),
    getLocaleCookie(),
  ]);
  if (viewer.role !== "member" && viewer.role !== "creator") notFound();
  const when = (iso: string | null) =>
    iso ? formatLocalizedDate(iso, locale, { day: "numeric", month: "short" }) : "";
  const rawSp = searchParams ? await searchParams : {};
  const qRaw = Array.isArray(rawSp.q) ? rawSp.q[0] : rawSp.q;
  const q = (qRaw ?? "").trim();

  // Strictly scoped to Fan View conversations (messages sent or purchased as a fan)
  const list = await myFanConversations(viewer);
  const pause = await myMessagingPause(viewer);
  const unreadTotal = list.filter((c) => c.unread).length;

  const filtered = q
    ? list.filter(
        (c) =>
          c.peer.name.toLowerCase().includes(q.toLowerCase()) ||
          (c.peer.handle && c.peer.handle.toLowerCase().includes(q.toLowerCase())) ||
          (c.preview && c.preview.toLowerCase().includes(q.toLowerCase())),
      )
    : list;

  return (
    <div className="mx-auto max-w-[900px] px-5 pb-28 pt-10 md:px-10 md:pt-14">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-6">
        <div>
          <p className="eyebrow mb-2">{t(locale, "messages.eyebrow")}</p>
          <div className="flex items-center gap-3">
            <h1 className="font-display text-[42px] leading-[1.05] tracking-[-0.03em] text-ivory md:text-[60px]">
              {t(locale, "messages.title")}
            </h1>
            {unreadTotal > 0 && (
              <span className="rounded-full bg-fill-gold px-3 py-1 text-[12px] font-semibold text-on-gold">
                {unreadTotal} {t(locale, "nav.unread")}
              </span>
            )}
          </div>
          <p className="mt-2 max-w-2xl text-[14px] leading-relaxed text-stone">
            {t(locale, "messages.subtitle")}
          </p>
        </div>
      </div>

      {pause && (
        <PauseBanner
          pause={{
            id: pause.id,
            until: new Date(pause.until).toISOString(),
            reason: pause.reason,
            appealStatus: pause.appeal_status,
            decisionNote: pause.decision_note,
          }}
        />
      )}

      {list.length > 0 && (
        <form role="search" action="/messages" className="mt-6 flex items-center gap-3">
          <label htmlFor="conv-q" className="sr-only">
            {t(locale, "discover.searchLabel")}
          </label>
          <input
            id="conv-q"
            name="q"
            type="search"
            defaultValue={q}
            placeholder={t(locale, "messages.searchPlaceholder")}
            className="h-11 flex-1 rounded-full border border-line-strong bg-obsidian/60 px-4 text-[14px] text-ivory placeholder:text-ash focus:border-gold focus:outline-none"
          />
          <button
            type="submit"
            className="h-11 rounded-full border border-line-strong px-5 text-[13px] text-ivory hover:border-gold/50"
          >
            {t(locale, "discover.searchButton")}
          </button>
          {q && (
            <Link
              href="/messages"
              className="text-[13px] text-stone underline underline-offset-4 hover:text-ivory"
            >
              {t(locale, "messages.clear")}
            </Link>
          )}
        </form>
      )}

      {list.length === 0 ? (
        <div className="mt-8 rounded-[var(--radius-xl)] border border-line bg-ink-2 p-8 text-[15px] text-stone">
          <p className="font-display text-[24px] text-ivory">{t(locale, "messages.emptyTitle")}</p>
          <p className="mt-2 text-[14px] text-stone">
            {t(locale, "messages.empty")}
          </p>
          <Link
            href="/discover"
            className="mt-5 inline-flex h-10 items-center rounded-full bg-fill-gold px-5 text-[13px] font-medium text-on-gold hover:bg-gold-soft"
          >
            {t(locale, "home.exploreCreators")}
          </Link>
        </div>
      ) : filtered.length === 0 ? (
        <p className="mt-8 rounded-[var(--radius-xl)] border border-line bg-ink-2 p-8 text-[15px] text-stone">
          {t(locale, "messages.empty")}
        </p>
      ) : (
        <ul className="mt-6 divide-y divide-line rounded-[var(--radius-lg)] border border-line bg-obsidian/45" aria-label={t(locale, "messages.title")}>
          {filtered.map((c) => (
            <li key={c.id}>
              <Link
                href={`/messages/${c.id}`}
                className="flex items-center gap-4 px-5 py-4 transition-colors hover:bg-ink-2/80"
              >
                {c.peer.cover ? (
                  <Portrait
                    alt={c.peer.name}
                    study={c.peer.cover}
                    className="h-12 w-12 shrink-0 rounded-full border border-line-strong"
                  />
                ) : (
                  <span
                    aria-hidden
                    className="grid h-12 w-12 shrink-0 place-items-center rounded-full border border-line-strong font-display text-[18px] text-gold-soft"
                  >
                    {c.peer.name.replace(/^Diva\s+/i, "").slice(0, 1)}
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className={cn("flex flex-wrap items-center gap-2 text-[15px]", c.unread ? "font-medium text-ivory" : "text-ivory/90")}>
                    {c.unread && <span aria-hidden className="h-2.5 w-2.5 rounded-full bg-gold" />}
                    <span className="truncate font-display text-[19px]">{c.peer.name}</span>
                    {c.peer.handle && <span className="ltr-isolate text-[12px] text-stone">@{c.peer.handle}</span>}
                    {c.muted && <Badge tone="neutral">{t(locale, "messages.muted")}</Badge>}
                  </span>
                  <span className={cn("mt-0.5 block truncate text-[13px]", c.unread ? "text-ivory" : "text-stone")}>
                    {c.preview ?? t(locale, "messages.noMessagesYet")}
                  </span>
                </span>
                <span className="shrink-0 text-end">
                  <span className="block text-[12px] text-ash">{when(c.lastMessageAt)}</span>
                  {c.unread && (
                    <span className="mt-1 inline-block rounded-full bg-gold/20 px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.14em] text-gold-soft">
                      {t(locale, "messages.new")}
                    </span>
                  )}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
