import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/Badge";
import { requireViewer } from "@/server/auth/request";
import { attentionFlags, crmCreators, type CrmCreatorRow } from "@/server/services/crm";
import { num } from "../ui";

export const metadata: Metadata = { title: "Creators" };

const COLS = [
  { key: "followers", label: "Followers" },
  { key: "subscribers", label: "Members" },
  { key: "newSubs30d", label: "New members 30d" },
  { key: "canceling", label: "Ending" },
  { key: "posts", label: "Posts" },
  { key: "likes", label: "Likes" },
  { key: "comments", label: "Comments" },
  { key: "unlocks", label: "Unlocks" },
  { key: "conversations", label: "Chats" },
  { key: "messages30d", label: "Messages 30d" },
  { key: "unread", label: "Unread" },
  { key: "openReports", label: "Reports" },
] as const satisfies readonly { key: keyof CrmCreatorRow; label: string }[];
type SortKey = (typeof COLS)[number]["key"] | "name";

export default async function CrmCreatorsPage({ searchParams }: { searchParams: Promise<{ sort?: string; q?: string }> }) {
  const owner = await requireViewer("creators.verify");
  const { sort: rawSort, q: rawQ } = await searchParams;
  const sort: SortKey = COLS.some((c) => c.key === rawSort) ? (rawSort as SortKey) : rawSort === "name" ? "name" : "subscribers";
  const q = (rawQ ?? "").trim().toLowerCase().slice(0, 60);

  const all = await crmCreators(owner);
  const rows = all
    .filter((c) => !q || c.name.toLowerCase().includes(q) || c.handle.includes(q) || c.discipline.toLowerCase().includes(q) || (c.city ?? "").toLowerCase().includes(q))
    .sort((a, b) => (sort === "name" ? a.name.localeCompare(b.name) : (b[sort] as number) - (a[sort] as number) || a.name.localeCompare(b.name)));
  const href = (s: SortKey) => `/crm/creators?sort=${s}${q ? `&q=${encodeURIComponent(q)}` : ""}`;

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <h1 className="font-display text-[40px] leading-none text-ivory md:text-[56px]">
            Every <em className="text-metal">creator</em>
          </h1>
          <p className="mt-4 max-w-2xl text-[14px] text-stone">{num(rows.length)} of {num(all.length)} creators. Select a column to sort; open a creator for the full picture.</p>
        </div>
        <form role="search" action="/crm/creators" className="flex gap-2">
          <input type="hidden" name="sort" value={sort} />
          <label htmlFor="crm-q" className="sr-only">Search creators</label>
          <input id="crm-q" name="q" defaultValue={q} placeholder="Name, handle, city…" className="h-11 w-56 rounded-[var(--radius-md)] border border-line bg-ink-2 px-3 text-[14px] text-ivory placeholder:text-ash focus:border-gold/60 focus:outline-none" />
          <button type="submit" className="h-11 rounded-[var(--radius-md)] border border-gold/50 px-4 text-[14px] text-gold-soft hover:bg-ink-3">Search</button>
        </form>
      </div>

      <p className="mt-8 text-[12px] text-ash" aria-hidden="true">Scroll sideways for more columns →</p>
      <div role="region" aria-label="Creators table" tabIndex={0} className="mt-2 overflow-x-auto rounded-[var(--radius-lg)] border border-line bg-ink-2">
        <table className="w-full min-w-[1200px] text-left text-[13px]">
          <thead className="whitespace-nowrap border-b border-line text-[11px] uppercase tracking-[0.12em] text-ash">
            <tr>
              <th scope="col" className="sticky start-0 z-10 min-w-[220px] bg-ink-2 px-4 py-3" aria-sort={sort === "name" ? "ascending" : undefined}>
                <Link href={href("name")} className={sort === "name" ? "text-gold-soft" : "hover:text-ivory"}>Creator</Link>
              </th>
              {COLS.map((c) => (
                <th key={c.key} scope="col" className="px-3 py-3 text-right" aria-sort={sort === c.key ? "descending" : undefined}>
                  <Link href={href(c.key)} className={sort === c.key ? "text-gold-soft" : "hover:text-ivory"}>{c.label}</Link>
                </th>
              ))}
              <th scope="col" className="px-4 py-3">Flags</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((c) => (
              <tr key={c.id} className="hover:bg-ink-3">
                <th scope="row" className="sticky start-0 z-10 min-w-[220px] bg-ink-2 px-4 py-3 font-normal">
                  <Link href={`/crm/creators/${c.handle}`} className="block whitespace-nowrap text-[14px] text-ivory hover:text-gold-soft">{c.name}</Link>
                  <span className="block whitespace-nowrap text-[12px] text-ash">@{c.handle} · {c.discipline}{c.visibility !== "listed" ? ` · ${c.visibility}` : ""}</span>
                </th>
                {COLS.map((col) => (
                  <td key={col.key} className={`px-3 py-3 text-right tabular-nums ${sort === col.key ? "text-gold-soft" : "text-stone"}`}>{num(c[col.key])}</td>
                ))}
                <td className="px-4 py-3">
                  <span className="flex flex-wrap gap-1">{attentionFlags(c).map((f) => <Badge key={f} tone="live">{f}</Badge>)}</span>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={COLS.length + 2} className="px-4 py-6 text-center text-ash">No creators match.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
