import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/Badge";
import { requireViewer } from "@/server/auth/request";
import { attentionFlags, crmCreators, crmDaily, crmPlatform } from "@/server/services/crm";
import { Bars, num, Section, Stat } from "./ui";

export const metadata: Metadata = { title: "Overview" };

export default async function CrmOverviewPage() {
  const owner = await requireViewer("creators.verify");
  const creators = await crmCreators(owner);
  const [p, daily] = await Promise.all([crmPlatform(owner, creators), crmDaily(owner, 30)]);
  const days = daily.map((d) => d.day.slice(5));
  const top = [...creators].sort((a, b) => b.subscribers - a.subscribers || b.followers - a.followers).slice(0, 5);
  const attention = creators.map((c) => ({ c, flags: attentionFlags(c) })).filter((x) => x.flags.length > 0).slice(0, 8);

  return (
    <div>
      <h1 className="font-display text-[40px] leading-none text-ivory md:text-[56px]">
        The house, <em className="text-metal">at a glance</em>
      </h1>
      <p className="mt-4 max-w-2xl text-[14px] leading-relaxed text-stone">
        Fans, creators, memberships and conversations across the platform. Counts only: message text and fan identities are never shown here.
      </p>

      <ul className="mt-10 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <li><Stat label="Active fans" value={p.fans} hint={`+${num(p.newFans30d)} in 30 days · ${num(p.pendingFans)} pending`} href="/admin/members" /></li>
        <li><Stat label="Live creators" value={p.liveCreators} hint={`${num(p.creators)} active accounts`} href="/crm/creators" /></li>
        <li><Stat label="Active memberships" value={p.subscribers} hint={`+${num(p.newSubs30d)} in 30 days · ${num(p.canceling)} ending`} href="/crm/creators?sort=subscribers" /></li>
        <li><Stat label="Follows" value={p.follows} hint={`+${num(p.newFollows30d)} in 30 days`} href="/crm/creators?sort=followers" /></li>
        <li><Stat label="Messages, 30 days" value={p.messages30d} hint={`${num(p.conversations)} conversations`} href="/crm/messages" tone="pink" /></li>
        <li><Stat label="Unread chats (creators)" value={p.unreadConversations} hint="Conversations waiting on a creator" href="/crm/messages" tone="pink" /></li>
        <li><Stat label="Posts published" value={p.posts} hint={`+${num(p.posts30d)} in 30 days · ${num(p.likes)} likes · ${num(p.comments)} comments`} /></li>
        <li><Stat label="Pay-per-view unlocks" value={p.unlocks} hint="Payments are off: unlocks, not income" /></li>
      </ul>

      <ul className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <li><Stat label="Applications to review" value={p.pendingApplications} href="/admin" /></li>
        <li><Stat label="Open reports" value={p.openReports} href="/admin/moderation" /></li>
        <li><Stat label="Messages held for review" value={p.heldMessages} href="/admin/messaging" /></li>
        <li><Stat label="Messaging pauses in force" value={p.activeRestrictions} href="/admin/messaging" /></li>
      </ul>

      <div className="mt-12 grid gap-4 lg:grid-cols-2">
        <Bars
          title="Growth, last 30 days"
          days={days}
          series={[
            { label: "New fans", values: daily.map((d) => d.newFans), color: "var(--mk-gold)" },
            { label: "Follows", values: daily.map((d) => d.follows), color: "var(--mk-gold-muted)" },
            { label: "Memberships", values: daily.map((d) => d.subs), color: "var(--mk-pink)" },
          ]}
        />
        <Bars
          title="Messages, last 30 days"
          days={days}
          series={[
            { label: "From fans", values: daily.map((d) => d.fanMessages), color: "var(--mk-pink)" },
            { label: "From creators", values: daily.map((d) => d.creatorMessages), color: "var(--mk-gold)" },
          ]}
        />
      </div>

      <div className="grid gap-x-8 lg:grid-cols-2">
        <Section id="top-h" title="Top creators" aside={<Link href="/crm/creators" className="text-[13px] text-gold-soft hover:underline">All creators</Link>}>
          <ol className="divide-y divide-line rounded-[var(--radius-lg)] border border-line bg-ink-2">
            {top.map((c, i) => (
              <li key={c.id}>
                <Link href={`/crm/creators/${c.handle}`} className="flex items-center gap-4 px-5 py-3 hover:bg-ink-3">
                  <span className="w-5 font-display text-[18px] text-ash">{i + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] text-ivory">{c.name}</span>
                    <span className="block truncate text-[12px] text-ash">{c.discipline}{c.city ? ` · ${c.city}` : ""}</span>
                  </span>
                  <span className="text-right text-[12px] text-stone">
                    <span className="block"><span className="text-gold-soft">{num(c.subscribers)}</span> members</span>
                    <span className="block">{num(c.followers)} followers</span>
                  </span>
                </Link>
              </li>
            ))}
            {top.length === 0 && <li className="px-5 py-4 text-[13px] text-ash">No creators yet.</li>}
          </ol>
        </Section>

        <Section id="attn-h" title="Needs attention">
          {attention.length === 0 ? (
            <p className="rounded-[var(--radius-lg)] border border-line bg-ink-2 px-5 py-4 text-[13px] text-ash">Nothing needs attention.</p>
          ) : (
            <ul className="divide-y divide-line rounded-[var(--radius-lg)] border border-line bg-ink-2">
              {attention.map(({ c, flags }) => (
                <li key={c.id}>
                  <Link href={`/crm/creators/${c.handle}`} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 hover:bg-ink-3">
                    <span className="truncate text-[14px] text-ivory">{c.name}</span>
                    <span className="flex flex-wrap gap-1">{flags.map((f) => <Badge key={f} tone="live">{f}</Badge>)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </div>
  );
}
