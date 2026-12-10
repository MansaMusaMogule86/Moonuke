"use client";

import { useId, type InputHTMLAttributes } from "react";
import { CREATOR_CHOSEN_NAME_MAX_LENGTH, CREATOR_NAME_PREFIX } from "@/lib/creatorName";

/** Creator name input: a fixed "Diva" box the creator can't edit, then her chosen name. */
export function DivaNameField({
  label,
  hint,
  error,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; error?: string }) {
  const id = useId();
  const note = error ? `${id}-err` : hint ? `${id}-hint` : undefined;
  return (
    <div className="space-y-2.5">
      <label htmlFor={id} className="eyebrow block text-stone">{label}</label>
      <div className="flex min-w-0 items-stretch overflow-hidden rounded-[var(--radius-md)] border border-line-strong bg-ink-2/70 focus-within:border-gold/70">
        <span
          aria-label={`Fixed prefix: ${CREATOR_NAME_PREFIX}`}
          className="inline-flex shrink-0 select-none items-center border-r border-line-strong bg-ink-3/80 px-3.5 font-display text-[17px] tracking-[0.04em] text-gold sm:px-4"
        >
          {CREATOR_NAME_PREFIX}
        </span>
        <input
          id={id}
          type="text"
          dir="auto"
          maxLength={CREATOR_CHOSEN_NAME_MAX_LENGTH}
          aria-invalid={error ? true : undefined}
          aria-describedby={note}
          className="min-w-0 flex-1 bg-transparent px-3.5 py-3 text-[16px] text-ivory placeholder:text-ash/60 focus:outline-none sm:px-4"
          {...props}
        />
      </div>
      {error ? (
        <p id={`${id}-err`} role="alert" className="text-[13px] text-danger">{error}</p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-[13px] text-ash">{hint}</p>
      ) : null}
    </div>
  );
}
