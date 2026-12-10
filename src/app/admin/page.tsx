import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/Badge";
import { requireViewer } from "@/server/auth/request";
import { decisionHistory, listApplications, overview } from "@/server/services/admin";
import { DecisionRow } from "./ActionForms";

export const metadata: Metadata = { title: "Applications" };

const when = (d: Date) => new Date(d).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

const day = (d: Date) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
const FILTERS = [["all", "Everyone"], ["creator", "Creators"], ["member", "Members"]] as const;

export default async function AdminHome({ searchParams }: { searchParams: Promise<{ history?: string }> }) {
  const viewer = await requireViewer("applications.review");
  const sp = await searchParams;
  const filter = FILTERS.find(([k]) => k === sp.history)?.[0] ?? "all";
  const [stats, apps, history] = await Promise.all([overview(viewer), listApplications(viewer), decisionHistory(viewer, filter)]);

  return (
    <div>
      <h1 className="font-display text-[48px] leading-none tracking-[-0.02em] text-ivory md:text-[72px]">
        <em className="text-metal">Applications</em>
      </h1>
      <dl className="mt-10 grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-lg)] border border-line bg-line sm:grid-cols-5">
        {[
          ["Awaiting approval", stats.pending_apps],
          ["Referral requests", stats.pending_refs],
          ["Open invitations", stats.active_invites],
          ["Active members", stats.active_members],
          ["Creators", stats.creators],
        ].map(([k, v]) => (
          <div key={k as string} className="bg-ink px-5 py-5 last:col-span-2 sm:last:col-span-1">
            <dt className="text-[12px] text-stone">{k}</dt>
            <dd className="mt-1 font-display text-[32px] tabular-nums text-ivory">{v}</dd>
          </div>
        ))}
      </dl>

      <section aria-labelledby="apps-h" className="mt-14">
        <h2 id="apps-h" className="font-display text-[30px] text-ivory">Awaiting approval</h2>
        <p className="mt-2 text-[14px] text-stone">An invitation only lets someone apply. Nobody enters until you approve them here.</p>
        {apps.length === 0 ? (
          <p className="mt-8 rounded-[var(--radius-lg)] border border-line p-8 text-center text-[15px] text-stone">No one is waiting. The door is quiet.</p>
        ) : (
          <ul className="mt-8 space-y-4">
            {apps.map((a) => (
              <li key={a.id} className="rounded-[var(--radius-lg)] border border-line bg-ink-2 p-5 md:p-6">
                <DecisionRow id={a.id} kind="application" label={a.alias} initialStatus={a.status}>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-display text-[24px] text-ivory">{a.alias}</p>
                    <Badge tone={a.role === "creator" ? "vip" : "member"}>{a.role}</Badge>
                  </div>
                  <p className="mt-1 break-all text-[13px] text-stone">{a.email}</p>
                  <div className="mt-2 text-[13px] text-stone">
                    <p>Applied {when(a.submitted_at)}</p>
                    {a.referred_by && <p>Vouched for by <span className="text-ivory">{a.referred_by}</span></p>}
                    {a.invitation_note && <p className="truncate">Invite note: {a.invitation_note}</p>}
                  </div>
                </DecisionRow>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="hist-h" className="mt-16">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 id="hist-h" className="font-display text-[30px] text-ivory">History</h2>
            <p className="mt-2 text-[14px] text-stone">Everyone who was let in or turned away: who invited them, when they applied, and who decided.</p>
          </div>
          <nav aria-label="Filter history" className="flex gap-2">
            {FILTERS.map(([k, label]) => (
              <Link
                key={k}
                href={k === "all" ? "/admin#hist-h" : `/admin?history=${k}#hist-h`}
                aria-current={filter === k ? "page" : undefined}
                className={`rounded-full border px-4 py-1.5 text-[13px] ${filter === k ? "border-gold/60 text-gold-soft" : "border-line text-stone hover:text-ivory"}`}
              >
                {label}
              </Link>
            ))}
          </nav>
        </div>
        {history.length === 0 ? (
          <p className="mt-8 rounded-[var(--radius-lg)] border border-line p-8 text-center text-[15px] text-stone">No decisions yet.</p>
        ) : (
          <ul className="mt-8 space-y-3" data-testid="decision-history">
            {history.map((h) => (
              <li key={h.id} className="rounded-[var(--radius-lg)] border border-line bg-ink-2 p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-display text-[22px] text-ivory">{h.alias}</p>
                  <Badge tone={h.role === "creator" ? "vip" : "member"}>{h.role}</Badge>
                  <Badge tone={h.status === "approved" ? "neutral" : "live"}>{h.status === "approved" ? "Approved" : "Rejected"}</Badge>
                  {h.account_status !== "active" && h.status === "approved" && <Badge tone="locked">Account {h.account_status}</Badge>}
                  {h.upgraded_from_member && <Badge tone="locked">Fan → creator</Badge>}
                </div>
                <p className="mt-1 break-all text-[13px] text-stone">{h.email}</p>
                <dl className="mt-3 grid gap-x-8 gap-y-1.5 text-[13px] sm:grid-cols-2">
                  <div className="flex gap-2"><dt className="text-ash">Invited</dt><dd className="text-stone">{h.invited_by ? <>by <span className="text-ivory">{h.invited_by}</span>{h.invited_at && ` on ${day(h.invited_at)}`}</> : "Not through an invitation link"}</dd></div>
                  {h.referred_by && <div className="flex gap-2"><dt className="text-ash">Vouched for by</dt><dd className="text-ivory">{h.referred_by}</dd></div>}
                  <div className="flex gap-2"><dt className="text-ash">Joined</dt><dd className="text-stone">{when(h.submitted_at)}</dd></div>
                  <div className="flex gap-2">
                    <dt className="text-ash">{h.status === "approved" ? "Approved" : "Rejected"}</dt>
                    <dd className="text-stone">{h.decided_by ? <>by <span className="text-ivory">{h.decided_by}</span></> : "not recorded"}{h.decided_at && ` on ${when(h.decided_at)}`}</dd>
                  </div>
                  {h.invitation_note && <div className="flex gap-2 sm:col-span-2"><dt className="text-ash">Invite note</dt><dd className="min-w-0 break-words text-stone">{h.invitation_note}</dd></div>}
                  {h.decision_note && <div className="flex gap-2 sm:col-span-2"><dt className="text-ash">Decision note</dt><dd className="min-w-0 break-words text-stone">{h.decision_note}</dd></div>}
                </dl>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
