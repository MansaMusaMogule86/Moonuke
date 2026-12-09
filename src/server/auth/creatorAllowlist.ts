import "server-only";
import type { Q } from "@/server/db";
import { isProd } from "@/server/env";

/**
 * Addresses that may hold the creator role. The migration seeds the original two;
 * the owner adds more by approving a creator application or issuing a creator
 * invitation (decision A26). The database guard triggers enforce the same table
 * for every write path; this module lets the app refuse early with a clear message.
 */
/** Trim and lower-case. No other rewriting (no dot or plus folding): matches are exact. */
export const normalizeEmail = (email: string) => email.trim().toLowerCase();

/** Real production (not a local production build used for tests). */
const liveProduction = () => isProd() && process.env.ALLOW_LOCAL_PRODUCTION !== "true";

/**
 * Exact match against the allowlist table. In live production, rows added as
 * test fixtures never count. Needs a privileged (system) or owner (AAL2)
 * transaction to read the table.
 */
export async function creatorEmailAllowed(q: Q, email: string): Promise<boolean> {
  const row = await q.one<{ source: string }>(`select source from app.creator_allowlist where email = $1`, [normalizeEmail(email)]);
  if (!row) return false;
  return liveProduction() ? row.source === "production" : true;
}

/** Owner-approved address (owner AAL2 transaction; RLS allows only `production` rows from the owner). */
export async function allowCreatorEmail(q: Q, email: string): Promise<void> {
  await q.query(`insert into app.creator_allowlist (email, source) values ($1, 'production') on conflict (email) do nothing`, [normalizeEmail(email)]);
}
