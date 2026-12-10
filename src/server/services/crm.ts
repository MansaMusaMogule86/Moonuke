import "server-only";
import { asViewer } from "@/server/db";
import { can, isVerifiedPlatformOwnerUserId, type Viewer } from "@/server/auth/permissions";
import { AppError } from "@/server/errors";

/**
 * Operations CRM read models. Owner only, read-only, aggregates only.
 * Everything runs as the owner under RLS; message figures come from
 * app.crm_* definer functions that return counts, never text or fan ids.
 */

/** Only the two registered platform owners (Jade, Kael Veyre), with two-step sign-in. */
export function isCrmOperator(v: Viewer): boolean {
  return can(v, "creators.verify") && isVerifiedPlatformOwnerUserId(v.id);
}

function assertOwner(v: Viewer) {
  if (!isCrmOperator(v)) throw new AppError("forbidden", "Not allowed.");
}

export type CrmPlatform = {
  fans: number; pendingFans: number; newFans7d: number; newFans30d: number;
  creators: number; liveCreators: number;
  follows: number; newFollows30d: number;
  subscribers: number; canceling: number; newSubs30d: number;
  posts: number; posts30d: number; likes: number; comments: number; unlocks: number;
  openReports: number; activeRestrictions: number; pendingApplications: number;
  messages30d: number; heldMessages: number; unreadConversations: number; conversations: number;
};

export type CrmCreatorRow = {
  id: string; handle: string; name: string; discipline: string; city: string | null; visibility: string;
  status: string; createdAt: Date; publishedAt: Date | null; lastPostAt: Date | null;
  followers: number; newFollowers30d: number; subscribers: number; canceling: number; newSubs30d: number;
  tiers: number; posts: number; posts30d: number; likes: number; comments: number; unlocks: number; openReports: number;
  conversations: number; activeConversations30d: number; messages30d: number; fanMessages30d: number;
  creatorMessages30d: number; blastMessages30d: number; heldMessages: number; unread: number; paidMessages30d: number;
};

export type CrmDay = {
  day: string; newFans: number; follows: number; subs: number; posts: number;
  messages: number; fanMessages: number; creatorMessages: number; held: number;
};

type MessageCounts = {
  creator_id: string; conversations: number; active_conversations_30d: number; messages_30d: number;
  fan_messages_30d: number; creator_messages_30d: number; blast_messages_30d: number; held: number; unread: number; paid_messages_30d: number;
};

const CREATOR_SQL = `
  select c.user_id as id, c.handle::text as handle, c.display_name as name, c.discipline, c.city, c.visibility::text as visibility,
         u.status::text as status, c.created_at, c.published_at,
         (select max(p.published_at) from app.posts p where p.creator_id = c.user_id and p.published_at <= now() and p.hidden_at is null) as last_post_at,
         (select count(*)::int from app.follows f where f.creator_id = c.user_id) as followers,
         (select count(*)::int from app.follows f where f.creator_id = c.user_id and f.created_at >= now() - interval '30 days') as new_followers_30d,
         (select count(*)::int from app.subscriptions s where s.creator_id = c.user_id and s.status = 'active') as subscribers,
         (select count(*)::int from app.subscriptions s where s.creator_id = c.user_id and s.status = 'active' and s.cancel_at_period_end) as canceling,
         (select count(*)::int from app.subscriptions s where s.creator_id = c.user_id and s.created_at >= now() - interval '30 days') as new_subs_30d,
         (select count(*)::int from app.tiers t where t.creator_id = c.user_id and t.active) as tiers,
         (select count(*)::int from app.posts p where p.creator_id = c.user_id and p.published_at <= now() and p.hidden_at is null) as posts,
         (select count(*)::int from app.posts p where p.creator_id = c.user_id and p.published_at <= now() and p.published_at >= now() - interval '30 days' and p.hidden_at is null) as posts_30d,
         (select count(*)::int from app.post_likes l join app.posts p on p.id = l.post_id where p.creator_id = c.user_id) as likes,
         (select count(*)::int from app.post_comments pc join app.posts p on p.id = pc.post_id where p.creator_id = c.user_id and pc.hidden_at is null) as comments,
         (select count(*)::int from app.purchases pu join app.posts p on p.id = pu.post_id where p.creator_id = c.user_id) as unlocks,
         (select count(*)::int from app.reports r where r.target_user_id = c.user_id and r.status in ('open', 'in_review', 'escalated')) as open_reports
    from app.creators c join app.users u on u.id = c.user_id`;

type CreatorSqlRow = {
  id: string; handle: string; name: string; discipline: string; city: string | null; visibility: string; status: string;
  created_at: Date; published_at: Date | null; last_post_at: Date | null; followers: number; new_followers_30d: number;
  subscribers: number; canceling: number; new_subs_30d: number; tiers: number; posts: number; posts_30d: number;
  likes: number; comments: number; unlocks: number; open_reports: number;
};

const NO_MESSAGES: Omit<MessageCounts, "creator_id"> = {
  conversations: 0, active_conversations_30d: 0, messages_30d: 0, fan_messages_30d: 0, creator_messages_30d: 0,
  blast_messages_30d: 0, held: 0, unread: 0, paid_messages_30d: 0,
};

function toRow(r: CreatorSqlRow, m: Omit<MessageCounts, "creator_id">): CrmCreatorRow {
  return {
    id: r.id, handle: r.handle, name: r.name, discipline: r.discipline, city: r.city, visibility: r.visibility, status: r.status,
    createdAt: r.created_at, publishedAt: r.published_at, lastPostAt: r.last_post_at,
    followers: r.followers, newFollowers30d: r.new_followers_30d, subscribers: r.subscribers, canceling: r.canceling,
    newSubs30d: r.new_subs_30d, tiers: r.tiers, posts: r.posts, posts30d: r.posts_30d, likes: r.likes,
    comments: r.comments, unlocks: r.unlocks, openReports: r.open_reports,
    conversations: m.conversations, activeConversations30d: m.active_conversations_30d, messages30d: m.messages_30d,
    fanMessages30d: m.fan_messages_30d, creatorMessages30d: m.creator_messages_30d, blastMessages30d: m.blast_messages_30d,
    heldMessages: m.held, unread: m.unread, paidMessages30d: m.paid_messages_30d,
  };
}

export async function crmCreators(owner: Viewer): Promise<CrmCreatorRow[]> {
  assertOwner(owner);
  return asViewer(owner, async (q) => {
    const [rows, counts] = await Promise.all([
      q.query<CreatorSqlRow>(`${CREATOR_SQL} order by c.display_name`),
      q.query<MessageCounts>(`select * from app.crm_creator_message_counts()`),
    ]);
    const byCreator = new Map(counts.map((c) => [c.creator_id, c]));
    return rows.map((r) => toRow(r, byCreator.get(r.id) ?? NO_MESSAGES));
  });
}

export async function crmPlatform(owner: Viewer, creators: CrmCreatorRow[]): Promise<CrmPlatform> {
  assertOwner(owner);
  const t = await asViewer(owner, (q) =>
    q.one<Omit<CrmPlatform, "creators" | "liveCreators" | "posts" | "posts30d" | "likes" | "comments" | "unlocks" | "messages30d" | "heldMessages" | "unreadConversations" | "conversations" | "subscribers" | "canceling">>(`
      select
        (select count(*)::int from app.users where role = 'member' and status = 'active') as "fans",
        (select count(*)::int from app.users where role = 'member' and status = 'pending') as "pendingFans",
        (select count(*)::int from app.users where role = 'member' and created_at >= now() - interval '7 days') as "newFans7d",
        (select count(*)::int from app.users where role = 'member' and created_at >= now() - interval '30 days') as "newFans30d",
        (select count(*)::int from app.follows) as "follows",
        (select count(*)::int from app.follows where created_at >= now() - interval '30 days') as "newFollows30d",
        (select count(*)::int from app.subscriptions where created_at >= now() - interval '30 days') as "newSubs30d",
        (select count(*)::int from app.reports where status in ('open', 'in_review', 'escalated')) as "openReports",
        (select count(*)::int from app.messaging_restrictions where lifted_at is null and until > now()) as "activeRestrictions",
        (select count(*)::int from app.applications where status = 'pending')
          + (select count(*)::int from app.creator_applications where status = 'pending') as "pendingApplications"`),
  );
  const sum = (k: keyof CrmCreatorRow) => creators.reduce((n, c) => n + (c[k] as number), 0);
  return {
    ...t!,
    creators: creators.filter((c) => c.status === "active").length,
    liveCreators: creators.filter((c) => c.status === "active" && c.publishedAt).length,
    subscribers: sum("subscribers"), canceling: sum("canceling"),
    posts: sum("posts"), posts30d: sum("posts30d"), likes: sum("likes"), comments: sum("comments"), unlocks: sum("unlocks"),
    messages30d: sum("messages30d"), heldMessages: sum("heldMessages"), unreadConversations: sum("unread"), conversations: sum("conversations"),
  };
}

/** Daily activity, oldest first. With a creator id, follows/subs/posts/messages are that creator's only. */
export async function crmDaily(owner: Viewer, days = 30, creatorId?: string): Promise<CrmDay[]> {
  assertOwner(owner);
  const n = Math.min(Math.max(Math.trunc(days), 1), 90);
  return asViewer(owner, async (q) => {
    const rows = await q.query<{ day: Date; new_fans: number; follows: number; subs: number; posts: number }>(
      `select d::date as day,
              (select count(*)::int from app.users u where $2::uuid is null and u.role = 'member' and u.created_at >= d and u.created_at < d + interval '1 day') as new_fans,
              (select count(*)::int from app.follows f where ($2::uuid is null or f.creator_id = $2) and f.created_at >= d and f.created_at < d + interval '1 day') as follows,
              (select count(*)::int from app.subscriptions s where ($2::uuid is null or s.creator_id = $2) and s.created_at >= d and s.created_at < d + interval '1 day') as subs,
              (select count(*)::int from app.posts p where ($2::uuid is null or p.creator_id = $2) and p.published_at >= d and p.published_at < d + interval '1 day' and p.published_at <= now()) as posts
         from generate_series(current_date - ($1::int - 1), current_date, interval '1 day') d
        order by d`,
      [n, creatorId ?? null],
    );
    // Message series is platform-wide only; per creator it isn't split by day.
    const msgs = creatorId
      ? []
      : await q.query<{ day: Date; messages: number; fan_messages: number; creator_messages: number; held: number }>(
          `select * from app.crm_message_daily($1)`, [n]);
    const byDay = new Map(msgs.map((m) => [isoDay(m.day), m]));
    return rows.map((r) => {
      const day = isoDay(r.day);
      const m = byDay.get(day);
      return {
        day, newFans: r.new_fans, follows: r.follows, subs: r.subs, posts: r.posts,
        messages: m?.messages ?? 0, fanMessages: m?.fan_messages ?? 0, creatorMessages: m?.creator_messages ?? 0, held: m?.held ?? 0,
      };
    });
  });
}

export type CrmCreatorDetail = {
  creator: CrmCreatorRow;
  tiers: { id: string; name: string; kind: string; priceCents: number; currency: string; seatLimit: number | null; members: number; active: boolean }[];
  recentPosts: { id: string; teaser: string | null; access: string; publishedAt: Date | null; likes: number; comments: number; unlocks: number; reviewState: string; hidden: boolean }[];
  daily: CrmDay[];
};

export async function crmCreator(owner: Viewer, handle: string): Promise<CrmCreatorDetail | null> {
  assertOwner(owner);
  const found = await asViewer(owner, async (q) => {
    const r = await q.one<CreatorSqlRow>(`${CREATOR_SQL} where c.handle = $1`, [handle]);
    if (!r) return null;
    const m = await q.one<MessageCounts>(`select * from app.crm_creator_message_counts() where creator_id = $1`, [r.id]);
    const tiers = await q.query<{ id: string; name: string; kind: string; price_cents: number; currency: string; seat_limit: number | null; members: number; active: boolean }>(
      `select t.id, t.name, t.kind::text as kind, t.price_cents, t.currency, t.seat_limit, t.active,
              (select count(*)::int from app.subscriptions s where s.tier_id = t.id and s.status = 'active') as members
         from app.tiers t where t.creator_id = $1 order by t.sort, t.price_cents`, [r.id]);
    const posts = await q.query<{ id: string; teaser: string | null; access: string; published_at: Date | null; likes: number; comments: number; unlocks: number; review_state: string; hidden: boolean }>(
      `select p.id, p.teaser, p.access::text as access, p.published_at, p.review_state, p.hidden_at is not null as hidden,
              (select count(*)::int from app.post_likes l where l.post_id = p.id) as likes,
              (select count(*)::int from app.post_comments pc where pc.post_id = p.id and pc.hidden_at is null) as comments,
              (select count(*)::int from app.purchases pu where pu.post_id = p.id) as unlocks
         from app.posts p where p.creator_id = $1 order by coalesce(p.published_at, p.created_at) desc limit 12`, [r.id]);
    return { creator: toRow(r, m ?? NO_MESSAGES), tiers, posts };
  });
  if (!found) return null;
  return {
    creator: found.creator,
    tiers: found.tiers.map((t) => ({ id: t.id, name: t.name, kind: t.kind, priceCents: t.price_cents, currency: t.currency, seatLimit: t.seat_limit, members: t.members, active: t.active })),
    recentPosts: found.posts.map((p) => ({ id: p.id, teaser: p.teaser, access: p.access, publishedAt: p.published_at, likes: p.likes, comments: p.comments, unlocks: p.unlocks, reviewState: p.review_state, hidden: p.hidden })),
    daily: await crmDaily(owner, 30, found.creator.id),
  };
}

const isoDay = (d: Date | string) => (typeof d === "string" ? d.slice(0, 10) : d.toISOString().slice(0, 10));

/** Creators the house should look at, worst first. Pure, so it is unit-tested. */
export function attentionFlags(c: CrmCreatorRow, now = Date.now()): string[] {
  const flags: string[] = [];
  if (c.openReports > 0) flags.push(`${c.openReports} open report${c.openReports === 1 ? "" : "s"}`);
  if (c.heldMessages > 0) flags.push(`${c.heldMessages} held message${c.heldMessages === 1 ? "" : "s"}`);
  if (c.unread >= 5) flags.push(`${c.unread} unread chats`);
  if (c.status === "active" && c.publishedAt && (!c.lastPostAt || now - c.lastPostAt.getTime() > 14 * 864e5)) flags.push("No post in 14 days");
  if (c.subscribers > 0 && c.canceling / c.subscribers >= 0.25) flags.push("High cancellations");
  if (c.status === "active" && !c.publishedAt) flags.push("Not published");
  if (c.status === "suspended") flags.push("Suspended");
  return flags;
}

/* ---------- affiliation: who brought whom, and what it earned ---------- */

export type AffiliateRecruit = {
  id: string;
  handle: string;
  name: string;
  status: "captured" | "confirmed" | "revoked";
  confirmedAt: Date | null;
  /** Per currency; empty until the recruit has sales. Cents are net of refunded commission. */
  earnings: { currency: string; salesCents: number; commissionCents: number; rateBps: number }[];
};
export type AffiliateRow = {
  id: string;
  handle: string;
  name: string;
  fansBrought: number;
  creatorsBrought: number;
  creatorsConfirmed: number;
  recruits: AffiliateRecruit[];
  /** Net commission per currency across all recruits. */
  commission: Record<string, number>;
};

export async function crmAffiliates(owner: Viewer): Promise<AffiliateRow[]> {
  assertOwner(owner);
  return asViewer(owner, async (q) => {
    const [creators, totals, links] = await Promise.all([
      q.query<{ id: string; handle: string; name: string }>(`select c.user_id as id, c.handle::text as handle, c.display_name as name from app.creators c`),
      q.query<{ creator_id: string; fans_brought: number; creators_brought: number; creators_confirmed: number }>(`select * from app.crm_affiliate_totals()`),
      q.query<{
        referrer_id: string; referred_id: string; status: AffiliateRecruit["status"]; confirmed_at: Date | null;
        currency: string | null; sales_cents: string; commission_cents: string; refunded_cents: string; rate_bps: number | null;
      }>(`select * from app.crm_affiliate_links()`),
    ]);
    const byId = new Map(creators.map((c) => [c.id, c]));
    const rows = new Map<string, AffiliateRow>();
    for (const t of totals) {
      const c = byId.get(t.creator_id);
      if (!c) continue;
      rows.set(c.id, { ...c, fansBrought: t.fans_brought, creatorsBrought: t.creators_brought, creatorsConfirmed: t.creators_confirmed, recruits: [], commission: {} });
    }
    for (const l of links) {
      const row = rows.get(l.referrer_id);
      const who = byId.get(l.referred_id);
      if (!row || !who) continue;
      let r = row.recruits.find((x) => x.id === who.id);
      if (!r) row.recruits.push((r = { ...who, status: l.status, confirmedAt: l.confirmed_at, earnings: [] }));
      if (l.currency) {
        const net = Number(l.commission_cents) - Number(l.refunded_cents);
        r.earnings.push({ currency: l.currency, salesCents: Number(l.sales_cents), commissionCents: net, rateBps: l.rate_bps ?? 0 });
        row.commission[l.currency] = (row.commission[l.currency] ?? 0) + net;
      }
    }
    return [...rows.values()]
      .filter((r) => r.fansBrought + r.creatorsBrought > 0)
      .sort((a, b) => b.creatorsBrought + b.fansBrought - (a.creatorsBrought + a.fansBrought));
  });
}
