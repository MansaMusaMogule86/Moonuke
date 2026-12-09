import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/Badge";
import { requireViewer } from "@/server/auth/request";
import { formatMoney } from "@/server/payments";
import { crmAffiliates } from "@/server/services/crm";
import { Section, Stat, num } from "../ui";

export const metadata: Metadata = { title: "Affiliates" };

const money = (byCurrency: Record<string, number>) => {
  const parts = Object.entries(byCurrency).map(([currency, amountCents]) => formatMoney({ amountCents, currency }));
  return parts.length ? parts.join(" · ") : "—";
};
const statusTone = { confirmed: "vip", captured: "neutral", revoked: "locked" } as const;
const statusLabel = { confirmed: "Confirmed", captured: "Signing up", revoked: "Revoked" } as const;

/** Who each creator brought in, and the referral commission it earned them. Read-only. */
export default async function CrmAffiliatesPage() {
  const owner = await requireViewer("creators.verify");
  const rows = await crmAffiliates(owner);
  const total = rows.reduce<Record<string, number>>((acc, r) => {
    for (const [c, v] of Object.entries(r.commission)) acc[c] = (acc[c] ?? 0) + v;
    return acc;
  }, {});

  return (
    <div>
      <h1 className="font-display text-[40px] leading-none text-ivory md:text-[56px]">
        Who brought <em className="text-metal">whom</em>
      </h1>
      <p className="mt-4 max-w-2xl text-[14px] leading-relaxed text-stone">
        Each creator&apos;s recruits and invited fans, and the referral commission they earned: a share of the platform fee on their recruits&apos; sales,
        net of refunds. Fans are counted, never named.
      </p>

      <ul className="mt-10 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <li><Stat label="Creators who referred" value={rows.filter((r) => r.creatorsBrought > 0).length} /></li>
        <li><Stat label="Creators recruited" value={rows.reduce((n, r) => n + r.creatorsBrought, 0)} /></li>
        <li><Stat label="Fans invited by creators" value={rows.reduce((n, r) => n + r.fansBrought, 0)} tone="pink" /></li>
        <li><Stat label="Commission earned" value={money(total)} /></li>
      </ul>

      <Section id="affiliates-heading" title="By creator">
        {rows.length === 0 ? (
          <p className="rounded-[var(--radius-lg)] border border-line bg-ink-2 p-6 text-[14px] text-stone">
            No creator has brought anyone in yet. Recruits and invited fans will show here.
          </p>
        ) : (
          <ul className="space-y-4" data-testid="affiliate-list">
            {rows.map((r) => (
              <li key={r.id} className="rounded-[var(--radius-lg)] border border-line bg-ink-2 p-5 md:p-6" data-testid={`affiliate-${r.handle}`}>
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0">
                    <Link href={`/crm/creators/${r.handle}`} className="font-display text-[22px] text-ivory hover:text-gold-soft">{r.name}</Link>
                    <p className="text-[13px] text-ash">@{r.handle}</p>
                  </div>
                  <dl className="grid grid-cols-3 gap-6 text-end">
                    <div><dt className="text-[11px] uppercase tracking-[0.14em] text-stone">Creators</dt><dd className="font-display text-[22px] tabular-nums text-gold-soft">{num(r.creatorsBrought)}</dd></div>
                    <div><dt className="text-[11px] uppercase tracking-[0.14em] text-stone">Fans</dt><dd className="font-display text-[22px] tabular-nums text-pink-soft">{num(r.fansBrought)}</dd></div>
                    <div><dt className="text-[11px] uppercase tracking-[0.14em] text-stone">Earned</dt><dd className="font-display text-[22px] tabular-nums text-ivory">{money(r.commission)}</dd></div>
                  </dl>
                </div>
                {r.recruits.length > 0 && (
                  <div className="mt-5 overflow-x-auto border-t border-line pt-4">
                    <table className="w-full min-w-[560px] text-start text-[13px]">
                      <caption className="sr-only">Creators recruited by {r.name}</caption>
                      <thead>
                        <tr className="text-[11px] uppercase tracking-[0.14em] text-stone">
                          <th className="py-2 pe-4 text-start font-normal">Recruited creator</th>
                          <th className="py-2 pe-4 text-start font-normal">Status</th>
                          <th className="py-2 pe-4 text-end font-normal">Their sales</th>
                          <th className="py-2 pe-4 text-end font-normal">Rate</th>
                          <th className="py-2 text-end font-normal">Commission</th>
                        </tr>
                      </thead>
                      <tbody>
                        {r.recruits.map((k) => (
                          <tr key={k.id} className="border-t border-line/60">
                            <td className="py-2.5 pe-4 text-ivory">{k.name} <span className="text-ash">@{k.handle}</span></td>
                            <td className="py-2.5 pe-4"><Badge tone={statusTone[k.status]}>{statusLabel[k.status]}</Badge></td>
                            <td className="py-2.5 pe-4 text-end tabular-nums text-stone">{k.earnings.length ? k.earnings.map((e) => formatMoney({ amountCents: e.salesCents, currency: e.currency })).join(" · ") : "—"}</td>
                            <td className="py-2.5 pe-4 text-end tabular-nums text-stone">{k.earnings[0] ? `${k.earnings[0].rateBps / 100}% of fee` : "—"}</td>
                            <td className="py-2.5 text-end tabular-nums text-gold-soft">{k.earnings.length ? k.earnings.map((e) => formatMoney({ amountCents: e.commissionCents, currency: e.currency })).join(" · ") : "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}
