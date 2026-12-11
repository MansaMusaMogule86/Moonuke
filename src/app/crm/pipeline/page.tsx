import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/Badge";
import { requireViewer } from "@/server/auth/request";
import { pipeline, STAGES } from "@/server/services/onboarding";
import { listCreatorApplications } from "@/server/services/creatorApplications";
import { emailEnabled } from "@/server/email/outbox";
import { CreatorApplicationsPanel } from "@/app/admin/onboarding/CreatorApplicationsPanel";

export const metadata: Metadata = { title: "Pipeline" };

/** CRM-1 overview of the creator pipeline. Creator applications are decided here (same panel and actions as /admin/onboarding). */
export default async function CrmPipelinePage() {
  const owner = await requireViewer("creators.verify");
  const [rows, applications] = await Promise.all([pipeline(owner), listCreatorApplications(owner)]);
  const active = rows.filter((r) => r.case_status !== "completed");
  const pendingApps = applications.filter((a) => a.status === "pending").length;
  const followUps = active.filter((r) => r.needs_info || r.open_proposal || r.pending_socials > 0);

  const stats = [
    { label: "Creator applications to review", value: pendingApps, href: "#applications" },
    { label: "Creators in the pipeline", value: active.filter((r) => !r.done.live).length, href: "/admin/onboarding" },
    { label: "Live creators", value: rows.filter((r) => r.done.live).length, href: "/admin/creators" },
    { label: "Need a follow-up", value: followUps.length, href: "#follow-ups" },
  ];

  return (
    <div>
      <h1 className="font-display text-[40px] leading-none text-ivory md:text-[56px]">
        Creator <em className="text-metal">pipeline</em>
      </h1>
      <p className="mt-4 max-w-2xl text-[14px] leading-relaxed text-stone">
        Where every creator stands, from invitation to live. Approve or decline new applications below; open a creator to act on the rest in the house console.
      </p>

      <ul className="mt-10 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((s) => (
          <li key={s.label}>
            <Link href={s.href} className="block rounded-[var(--radius-lg)] border border-line bg-ink-2 p-5 transition-colors hover:border-gold/50">
              <p className="font-display text-[36px] tabular-nums text-gold-soft">{s.value}</p>
              <p className="mt-1 text-[13px] text-stone">{s.label}</p>
            </Link>
          </li>
        ))}
      </ul>

      <section aria-labelledby="stages-h" className="mt-12">
        <h2 id="stages-h" className="font-display text-[24px] text-ivory">By stage</h2>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {/* Live creators are counted above; a not-yet-verified row on the last stage is "ready to verify". */}
          {STAGES.map((s) => (
            <li key={s.key} className="flex items-baseline justify-between rounded-[var(--radius-md)] border border-line bg-ink-2/60 px-4 py-3">
              <span className="text-[14px] text-ivory">{s.key === "live" ? "Ready to verify" : s.label}</span>
              <span className="font-display text-[20px] tabular-nums text-gold-soft">{active.filter((r) => r.stage === s.key && !r.done.live).length}</span>
            </li>
          ))}
        </ul>
      </section>

      <section id="follow-ups" aria-labelledby="follow-h" className="mt-12">
        <h2 id="follow-h" className="font-display text-[24px] text-ivory">Follow-ups</h2>
        {followUps.length === 0 ? (
          <p className="mt-4 text-[14px] text-ash">Nothing waiting.</p>
        ) : (
          <ul className="mt-4 divide-y divide-line rounded-[var(--radius-lg)] border border-line bg-ink-2">
            {followUps.map((r) => (
              <li key={r.case_id ?? r.user_id}>
                <Link
                  href={r.case_id ? `/admin/onboarding/case/${r.case_id}` : `/admin/onboarding/creator/${r.user_id}`}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 hover:bg-ink-3"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-[14px] text-ivory">{r.name}</span>
                    <span className="block truncate text-[12px] text-ash">{STAGES.find((s) => s.key === r.stage)?.label}</span>
                  </span>
                  <span className="flex flex-wrap gap-1">
                    {r.needs_info && <Badge tone="live">Needs info</Badge>}
                    {r.open_proposal && <Badge tone="neutral">Draft sent</Badge>}
                    {r.pending_socials > 0 && <Badge tone="neutral">{r.pending_socials} social to check</Badge>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div id="applications" className="scroll-mt-24">
        <CreatorApplicationsPanel applications={applications} emailEnabled={emailEnabled()} />
      </div>
    </div>
  );
}
