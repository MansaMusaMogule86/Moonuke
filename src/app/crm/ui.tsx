import Link from "next/link";
import type { ReactNode } from "react";

const nf = new Intl.NumberFormat("en-US");
export const num = (n: number) => nf.format(n);

export function Stat({ label, value, hint, href, tone = "gold" }: { label: string; value: number | string; hint?: string; href?: string; tone?: "gold" | "pink" }) {
  const body = (
    <>
      <p className={`font-display text-[34px] leading-none tabular-nums ${tone === "pink" ? "text-pink-soft" : "text-gold-soft"}`}>
        {typeof value === "number" ? num(value) : value}
      </p>
      <p className="mt-2 text-[13px] text-ivory">{label}</p>
      {hint && <p className="mt-1 text-[12px] text-ash">{hint}</p>}
    </>
  );
  const cls = "block h-full rounded-[var(--radius-lg)] border border-line bg-ink-2 p-5";
  return href ? <Link href={href} className={`${cls} transition-colors hover:border-gold/50`}>{body}</Link> : <div className={cls}>{body}</div>;
}

export function Section({ id, title, aside, children }: { id: string; title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="mt-12">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 id={id} className="font-display text-[24px] text-ivory">{title}</h2>
        {aside}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

/**
 * Daily bar chart. The SVG is decorative; the same numbers are in a visually hidden
 * table, so screen readers get the data without a chart description.
 */
export function Bars({ title, days, series }: { title: string; days: string[]; series: { label: string; values: number[]; color: string }[] }) {
  const totals = days.map((_, i) => series.reduce((n, s) => n + s.values[i], 0));
  const max = Math.max(1, ...totals);
  const W = 600, H = 140, gap = 2;
  const bw = W / days.length - gap;
  return (
    <figure className="rounded-[var(--radius-lg)] border border-line bg-ink-2 p-5">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-3">
        <span className="text-[14px] text-ivory">{title}</span>
        <span className="flex flex-wrap gap-4 text-[12px] text-stone">
          {series.map((s) => (
            <span key={s.label} className="inline-flex items-center gap-1.5">
              <span aria-hidden className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} />
              {s.label}: {num(s.values.reduce((a, b) => a + b, 0))}
            </span>
          ))}
        </span>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-4 h-[140px] w-full" preserveAspectRatio="none" aria-hidden>
        <line x1="0" y1={H - 0.5} x2={W} y2={H - 0.5} stroke="currentColor" className="text-line" />
        {days.map((d, i) => {
          let y = H;
          return series.map((s) => {
            const h = (s.values[i] / max) * (H - 8);
            y -= h;
            return h > 0 ? <rect key={`${d}-${s.label}`} x={i * (bw + gap)} y={y} width={bw} height={h} rx="1.5" fill={s.color} /> : null;
          });
        })}
      </svg>
      <div className="mt-2 flex justify-between text-[11px] text-ash" aria-hidden>
        <span>{days[0]}</span>
        <span>{days[days.length - 1]}</span>
      </div>
      <table className="sr-only">
        <caption>{title}, per day</caption>
        <thead><tr><th scope="col">Day</th>{series.map((s) => <th key={s.label} scope="col">{s.label}</th>)}</tr></thead>
        <tbody>
          {days.map((d, i) => <tr key={d}><th scope="row">{d}</th>{series.map((s) => <td key={s.label}>{s.values[i]}</td>)}</tr>)}
        </tbody>
      </table>
    </figure>
  );
}

export const fmtDate = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : "—");
