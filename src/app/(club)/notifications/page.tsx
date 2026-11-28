import type { Metadata } from "next";
import Link from "next/link";
import { NotificationList } from "@/components/fan/NotificationList";
import { t } from "@/lib/i18n";
import { getLocaleCookie, requireViewer } from "@/server/auth/request";
import { myNotifications, type NotificationKind } from "@/server/services/notifications";

export const metadata: Metadata = { title: "Notifications" };

const KINDS: NotificationKind[] = [
  "post.published",
  "message.received",
  "tip.received",
  "subscription.started",
  "payment.succeeded",
  "referral.commission",
  "payout.available",
  "security.alert",
];

export default async function NotificationsPage({
  searchParams,
}: {
  searchParams: Promise<{ kind?: string; unread?: string }>;
}) {
  const [viewer, locale] = await Promise.all([
    requireViewer("club.discover"),
    getLocaleCookie(),
  ]);
  const sp = await searchParams;
  const kind = KINDS.includes(sp.kind as NotificationKind) ? (sp.kind as NotificationKind) : undefined;
  const items = await myNotifications(viewer, { limit: 100, unreadOnly: sp.unread === "1", kind });
  return (
    <div className="mx-auto max-w-[800px] px-5 pb-28 pt-14 md:px-10 md:pt-20">
      <p className="eyebrow mb-5">{t(locale, "notifications.eyebrow")}</p>
      <h1 className="font-display text-[48px] leading-[1.05] tracking-[-0.03em] text-ivory md:text-[72px]">
        {t(locale, "notifications.title")}
      </h1>
      <p className="mt-5 max-w-2xl text-[15px] leading-relaxed text-stone">
        {t(locale, "notifications.subtitle")}
      </p>
      <nav aria-label={t(locale, "notifications.title")} className="mt-6 flex flex-wrap gap-2">
        <Link href="/notifications" className="rounded-full border border-line px-3 py-1 text-[13px] text-stone hover:text-ivory">
          {t(locale, "notifications.all")}
        </Link>
        <Link href="/notifications?unread=1" className="rounded-full border border-line px-3 py-1 text-[13px] text-stone hover:text-ivory">
          {t(locale, "notifications.unread")}
        </Link>
      </nav>
      <div className="mt-10">
        {items.length === 0 ? (
          <p className="rounded-[var(--radius-xl)] border border-line bg-ink-2 p-8 text-[15px] text-stone">
            {t(locale, "notifications.empty")}
          </p>
        ) : (
          <NotificationList items={items} />
        )}
      </div>
    </div>
  );
}
