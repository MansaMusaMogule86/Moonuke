import type { Metadata } from "next";
import Link from "next/link";
import { requireViewer } from "@/server/auth/request";
import { crmCreators, crmDaily, crmPlatform } from "@/server/services/crm";
import { Bars, num, Section, Stat } from "../ui";

export const metadata: Metadata = { title: "Messages" };

export default async function CrmMessagesPage() {
  const owner = await requireViewer("creators.verify");
  const creators = await crmCreators(owner);
  const [p, daily] = await Promise.all([crmPlatform(owner, creators), crmDaily(owner, 30)]);
  const fan = creators.reduce((n, c) => n + c.fanMessages30d, 0);
  const reply = creators.reduce((n, c) => n + c.creatorMessages30d, 0);
  const blasts = creators.reduce((n, c) => n + c.blastMessages30d, 0);
  const rows = [...creators].filter((c) => c.conversations > 0).sort((a, b) => b.unread - a.unread || b.messages30d - a.messages30d);

  return (
    <div>
      <h1 className="font-display text-[40px] leading-none text-ivory md:text-[56px]">
        Every <em className="text-metal">conversation</em>, counted
      </h1>
      <p className="mt-4 max-w-2xl text-[14px] leading-relaxed text-stone">
        How much fans and creators are talking, and where fans are waiting. This page shows counts only. Reading a conversation stays in the house console, behind audited exceptional access.
      </p>

      <ul className="mt-10 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <li><Stat label="Messages, 30 days" value={p.messages30d} hint={`${num(fan)} from fans · ${num(reply)} from creators`} tone="pink" /></li>
        <li><Stat label="Conversations" value={p.conversations} hint={`${num(creators.reduce((n, c) => n + c.activeConversations30d, 0))} active in 30 days`} tone="pink" /></li>
        <li><Stat label="Unread by creators" value={p.unreadConversations} hint="Fans waiting on a reply" tone="pink" /></li>
        <li><Stat label="Blast messages, 30 days" value={blasts} hint="Included in creator messages" /></li>
        <li><Stat label="Held for review" value={p.heldMessages} href="/admin/messaging" /></li>
        <li><Stat label="Messaging pauses in force" value={p.activeRestrictions} href="/admin/messaging" /></li>
        <li><Stat label="Reply ratio" value={fan > 0 ? `${Math.round((reply / fan) * 100)}%` : "—"} hint="Creator messages per fan message" /></li>
        <li><Stat label="Paid messages, 30 days" value={creators.reduce((n, c) => n + c.paidMessages30d, 0)} hint="Payments are off" /></li>
      </ul>

      <div className="mt-12">
        <Bars
          title="Messages per day, last 30 days"
          days={daily.map((d) => d.day.slice(5))}
          series={[
            { label: "From fans", values: daily.map((d) => d.fanMessages), color: "var(--mk-pink)" },
            { label: "From creators", values: daily.map((d) => d.creatorMessages), color: "var(--mk-gold)" },
            { label: "Held", values: daily.map((d) => d.held), color: "var(--mk-stone)" },
          ]}
        />
      </div>

      <Section id="by-creator-h" title="By creator" aside={<Link href="/admin/messaging" className="text-[13px] text-gold-soft hover:underline">House review queue</Link>}>
        <div role="region" aria-label="Messages by creator" tabIndex={0} className="overflow-x-auto rounded-[var(--radius-lg)] border border-line bg-ink-2">
          <table className="w-full min-w-[820px] text-left text-[13px]">
            <thead className="whitespace-nowrap border-b border-line text-[11px] uppercase tracking-[0.12em] text-ash">
              <tr>
                <th scope="col" className="sticky start-0 z-10 min-w-[200px] bg-ink-2 px-4 py-3">Creator</th>
                <th scope="col" className="px-3 py-3 text-right">Chats</th>
                <th scope="col" className="px-3 py-3 text-right">Active 30d</th>
                <th scope="col" className="px-3 py-3 text-right">From fans 30d</th>
                <th scope="col" className="px-3 py-3 text-right">From creator 30d</th>
                <th scope="col" className="px-3 py-3 text-right">Unread</th>
                <th scope="col" className="px-3 py-3 text-right">Held</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((c) => (
                <tr key={c.id} className="hover:bg-ink-3">
                  <th scope="row" className="sticky start-0 z-10 min-w-[220px] bg-ink-2 px-4 py-3 font-normal">
                    <Link href={`/crm/creators/${c.handle}`} className="text-ivory hover:text-gold-soft">{c.name}</Link>
                  </th>
                  <td className="px-3 py-3 text-right tabular-nums text-stone">{num(c.conversations)}</td>
                  <td className="px-3 py-3 text-right tabular-nums text-stone">{num(c.activeConversations30d)}</td>
                  <td className="px-3 py-3 text-right tabular-nums text-stone">{num(c.fanMessages30d)}</td>
                  <td className="px-3 py-3 text-right tabular-nums text-stone">{num(c.creatorMessages30d)}</td>
                  <td className={`px-3 py-3 text-right tabular-nums ${c.unread > 0 ? "text-pink-soft" : "text-stone"}`}>{num(c.unread)}</td>
                  <td className="px-3 py-3 text-right tabular-nums text-stone">{num(c.heldMessages)}</td>
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan={7} className="px-4 py-6 text-center text-ash">No conversations yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </Section>
    </div>
  );
}
