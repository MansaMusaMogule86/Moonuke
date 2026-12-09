import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/Badge";
import { formatMinorCurrency } from "@/components/owner/OwnerShell";
import { requireViewer } from "@/server/auth/request";
import { attentionFlags, crmCreator } from "@/server/services/crm";
import { Bars, fmtDate, num, Section, Stat } from "../../ui";

export const metadata: Metadata = { title: "Creator" };

export default async function CrmCreatorPage({ params }: { params: Promise<{ handle: string }> }) {
  const owner = await requireViewer("creators.verify");
  const { handle } = await params;
  if (!/^[a-z0-9][a-z0-9_-]{0,40}$/i.test(handle)) notFound();
  const d = await crmCreator(owner, handle.toLowerCase());
  if (!d) notFound();
  const c = d.creator;
  const flags = attentionFlags(c);
  const replyRate = c.fanMessages30d > 0 ? Math.round((c.creatorMessages30d / c.fanMessages30d) * 100) : null;

  return (
    <div>
      <Link href="/crm/creators" className="text-[13px] text-stone hover:text-ivory">← All creators</Link>
      <div className="mt-4 flex flex-wrap items-end justify-between gap-6">
        <div>
          <h1 className="font-display text-[40px] leading-none text-ivory md:text-[56px]">{c.name}</h1>
          <p className="mt-3 text-[14px] text-stone">
            @{c.handle} · {c.discipline}{c.city ? ` · ${c.city}` : ""} · joined {fmtDate(c.createdAt)} · {c.publishedAt ? `live since ${fmtDate(c.publishedAt)}` : "not published"}
          </p>
          <div className="mt-3 flex flex-wrap gap-1">
            <Badge tone={c.status === "active" ? "neutral" : "live"}>{c.status}</Badge>
            <Badge tone="neutral">{c.visibility}</Badge>
            {flags.map((f) => <Badge key={f} tone="live">{f}</Badge>)}
          </div>
        </div>
        <Link href={`/admin/onboarding/creator/${c.id}`} className="rounded-[var(--radius-md)] border border-gold/50 px-4 py-2.5 text-[14px] text-gold-soft hover:bg-ink-3">
          Open in house console
        </Link>
      </div>

      <ul className="mt-10 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <li><Stat label="Followers" value={c.followers} hint={`+${num(c.newFollowers30d)} in 30 days`} /></li>
        <li><Stat label="Active members" value={c.subscribers} hint={`+${num(c.newSubs30d)} in 30 days · ${num(c.canceling)} ending`} /></li>
        <li><Stat label="Posts" value={c.posts} hint={`${num(c.posts30d)} in 30 days · last ${fmtDate(c.lastPostAt)}`} /></li>
        <li><Stat label="Engagement" value={c.likes + c.comments} hint={`${num(c.likes)} likes · ${num(c.comments)} comments · ${num(c.unlocks)} unlocks`} /></li>
        <li><Stat label="Conversations" value={c.conversations} hint={`${num(c.activeConversations30d)} active in 30 days`} tone="pink" /></li>
        <li><Stat label="Messages, 30 days" value={c.messages30d} hint={`${num(c.fanMessages30d)} from fans · ${num(c.creatorMessages30d)} from creator`} tone="pink" /></li>
        <li><Stat label="Unread chats" value={c.unread} hint={replyRate === null ? "No fan messages in 30 days" : `Replies ≈ ${replyRate}% of fan messages`} tone="pink" /></li>
        <li><Stat label="Safety" value={c.openReports + c.heldMessages} hint={`${num(c.openReports)} open reports · ${num(c.heldMessages)} held messages`} /></li>
      </ul>

      <div className="mt-12">
        <Bars
          title="Growth, last 30 days"
          days={d.daily.map((x) => x.day.slice(5))}
          series={[
            { label: "Follows", values: d.daily.map((x) => x.follows), color: "var(--mk-gold)" },
            { label: "Memberships", values: d.daily.map((x) => x.subs), color: "var(--mk-pink)" },
            { label: "Posts", values: d.daily.map((x) => x.posts), color: "var(--mk-gold-muted)" },
          ]}
        />
      </div>

      <div className="grid gap-x-8 lg:grid-cols-2 [&>*]:min-w-0">
        <Section id="tiers-h" title="Membership levels">
          <ul className="divide-y divide-line rounded-[var(--radius-lg)] border border-line bg-ink-2">
            {d.tiers.map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-4 px-5 py-3">
                <span className="min-w-0">
                  <span className="block truncate text-[14px] text-ivory">{t.name}{!t.active && <span className="text-ash"> · off</span>}</span>
                  <span className="block text-[12px] text-ash">{formatMinorCurrency(t.priceCents, t.currency)} · {t.kind}</span>
                </span>
                <span className="text-right text-[13px] text-stone">
                  <span className="text-gold-soft">{num(t.members)}</span>{t.seatLimit ? ` / ${num(t.seatLimit)}` : ""} members
                </span>
              </li>
            ))}
            {d.tiers.length === 0 && <li className="px-5 py-4 text-[13px] text-ash">No membership levels.</li>}
          </ul>
        </Section>

        <Section id="posts-h" title="Recent posts">
          <div role="region" aria-label="Recent posts table" tabIndex={0} className="overflow-x-auto rounded-[var(--radius-lg)] border border-line bg-ink-2">
            <table className="w-full min-w-[520px] text-left text-[13px]">
              <thead className="whitespace-nowrap border-b border-line text-[11px] uppercase tracking-[0.12em] text-ash">
                <tr>
                  <th scope="col" className="px-4 py-3">Post</th>
                  <th scope="col" className="px-3 py-3 text-right">Likes</th>
                  <th scope="col" className="px-3 py-3 text-right">Comments</th>
                  <th scope="col" className="px-3 py-3 text-right">Unlocks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {d.recentPosts.map((p) => (
                  <tr key={p.id}>
                    <th scope="row" className="sticky start-0 z-10 min-w-[220px] bg-ink-2 px-4 py-3 font-normal">
                      <span className="block max-w-[260px] truncate text-ivory">{p.teaser ?? "Untitled post"}</span>
                      <span className="block text-[12px] text-ash">
                        {p.access} · {p.publishedAt ? fmtDate(p.publishedAt) : "draft"}{p.hidden ? " · hidden" : ""}{p.reviewState !== "approved" && p.reviewState !== "not_required" ? ` · ${p.reviewState}` : ""}
                      </span>
                    </th>
                    <td className="px-3 py-3 text-right tabular-nums text-stone">{num(p.likes)}</td>
                    <td className="px-3 py-3 text-right tabular-nums text-stone">{num(p.comments)}</td>
                    <td className="px-3 py-3 text-right tabular-nums text-stone">{num(p.unlocks)}</td>
                  </tr>
                ))}
                {d.recentPosts.length === 0 && <tr><td colSpan={4} className="px-4 py-4 text-ash">No posts yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </Section>
      </div>
    </div>
  );
}
