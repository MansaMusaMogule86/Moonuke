/**
 * Fixed reasons a reviewer can pick when refusing a post or a creator
 * application, so the wording is the same every time (Content Policy, A32).
 * The stored note is plain text: the label, plus any detail the reviewer adds.
 */
export const REJECT_REASONS = {
  adult_content: "Not allowed: adult content (nudity or sexually explicit material)",
  no_consent: "Not allowed: someone appears without recorded consent",
  not_yours: "Not allowed: content you don't have the right to publish",
} as const;

export type RejectReason = keyof typeof REJECT_REASONS;

export const isRejectReason = (r: string): r is RejectReason => Object.hasOwn(REJECT_REASONS, r);

/** The note to store: fixed label first, reviewer's own words after it. Unknown or empty reason = the words alone. */
export function rejectionNote(reason: string, details?: string): string {
  const d = details?.trim() ?? "";
  if (!isRejectReason(reason)) return d;
  return d ? `${REJECT_REASONS[reason]}. ${d}` : REJECT_REASONS[reason];
}
