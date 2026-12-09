"use client";

import { useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/cn";

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const parse = (s?: string) => {
  const m = s && /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
};
const WEEK = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

/** Gold pop-up calendar. Submits a yyyy-mm-dd value under `name`, like <input type="date">. */
export function DatePicker({
  name, label, defaultValue, hint, error, className,
}: { name: string; label: string; defaultValue?: string; hint?: string; error?: string; required?: boolean; className?: string }) {
  const id = useId();
  const [value, setValue] = useState<Date | null>(parse(defaultValue));
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(defaultValue ?? "");
  const pick = (d: Date | null) => { setValue(d); setText(d ? iso(d) : ""); setOpen(false); };
  const [month, setMonth] = useState(() => { const d = value ?? new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", close); };
  }, [open]);

  const lead = (month.getDay() + 6) % 7;
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const today = iso(new Date());
  const shift = (n: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1));

  return (
    <div ref={box} className={cn("group/field relative", className)}>
      <label htmlFor={id} className="eyebrow mb-2 block text-stone group-focus-within/field:text-gold">{label}</label>
      <div
        className={cn(
          "flex w-full items-center gap-2 border-0 border-b pb-3 pt-1 transition-colors focus-within:border-gold",
          error ? "border-danger" : "border-line-strong",
        )}
      >
        {/* Type yyyy-mm-dd or pick from the calendar; the typed text is what gets submitted. */}
        <input
          id={id}
          name={name}
          inputMode="numeric"
          placeholder="yyyy-mm-dd"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            const d = parse(e.target.value);
            if (d) { setValue(d); setMonth(new Date(d.getFullYear(), d.getMonth(), 1)); }
          }}
          aria-invalid={error ? true : undefined}
          className="min-w-0 flex-1 bg-transparent text-[17px] text-ivory placeholder:text-ash outline-none"
        />
        <button
          type="button"
          aria-label={`Open ${label} calendar`}
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          className="grid h-8 w-8 place-items-center rounded-full text-gold-soft hover:bg-ink-3"
        >
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <rect x="3.5" y="5" width="17" height="15" rx="3" /><path d="M3.5 10h17M8 3v4M16 3v4" />
          </svg>
        </button>
      </div>
      {open && (
        <div role="dialog" aria-label={`${label} calendar`} className="mk-rise absolute start-0 top-full z-40 mt-2 w-[300px] rounded-2xl border border-gold/35 bg-ink-2 p-4 shadow-[0_24px_60px_-20px_rgb(0_0_0/0.8),0_0_30px_-12px_rgb(242_41_136/0.35)]">
          <div className="mb-3 flex items-center justify-between">
            <button type="button" aria-label="Previous month" onClick={() => shift(-1)} className="grid h-8 w-8 place-items-center rounded-full text-stone hover:bg-ink-3 hover:text-gold-soft">‹</button>
            <span className="flex items-center gap-1.5 font-display text-[17px] text-ivory">
              {month.toLocaleDateString(undefined, { month: "long" })}
              <select
                aria-label="Year"
                value={month.getFullYear()}
                onChange={(e) => setMonth(new Date(+e.target.value, month.getMonth(), 1))}
                className="rounded-md bg-transparent text-gold-soft outline-none focus-visible:ring-1 focus-visible:ring-gold"
              >
                {Array.from({ length: 111 }, (_, i) => new Date().getFullYear() + 5 - i).map((y) => <option key={y} value={y} className="bg-ink-2">{y}</option>)}
              </select>
            </span>
            <button type="button" aria-label="Next month" onClick={() => shift(1)} className="grid h-8 w-8 place-items-center rounded-full text-stone hover:bg-ink-3 hover:text-gold-soft">›</button>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center">
            {WEEK.map((w) => <span key={w} className="pb-1 text-[10px] uppercase tracking-[0.12em] text-ash">{w}</span>)}
            {Array.from({ length: lead }, (_, i) => <span key={`b${i}`} />)}
            {Array.from({ length: days }, (_, i) => {
              const d = new Date(month.getFullYear(), month.getMonth(), i + 1);
              const on = value && iso(d) === iso(value);
              return (
                <button
                  key={i}
                  type="button"
                  aria-pressed={!!on}
                  aria-label={d.toDateString()}
                  onClick={() => pick(d)}
                  className={cn(
                    "grid h-9 place-items-center rounded-full text-[13px] tabular-nums transition-colors",
                    on ? "bg-[linear-gradient(180deg,var(--mk-fill-gold-soft),var(--mk-fill-gold))] font-semibold text-on-gold"
                      : iso(d) === today ? "border border-pink/50 text-ivory hover:bg-ink-3" : "text-ivory hover:bg-ink-3 hover:text-gold-soft",
                  )}
                >{i + 1}</button>
              );
            })}
          </div>
          <div className="mt-3 flex justify-between border-t border-line pt-3 text-[12px]">
            <button type="button" className="text-stone hover:text-ivory" onClick={() => pick(null)}>Clear</button>
            <button type="button" className="text-gold-soft hover:text-gold" onClick={() => { const t = new Date(); setMonth(new Date(t.getFullYear(), t.getMonth(), 1)); pick(t); }}>Today</button>
          </div>
        </div>
      )}
      {error ? <p role="alert" className="mt-2 text-[13px] text-danger">{error}</p> : hint ? <p className="mt-2 text-[13px] text-ash">{hint}</p> : null}
    </div>
  );
}
