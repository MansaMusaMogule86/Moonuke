import "server-only";
import { system } from "@/server/db";
import { mediaProviders } from "@/server/media/upload/providers";
import type { StorageAdapter } from "@/server/media/upload/types";
import { UPLOAD_LIMITS } from "@/server/media/upload/service";
import { audit } from "@/server/services/audit";

/**
 * Housekeeping for data that is already dead: expired rate-limit windows,
 * spent or expired reset tokens, and sessions that ended long ago.
 *
 * Deliberately does NOT touch the audit log, the email outbox, accounts or
 * any content: their retention periods are a legal decision (UNKNOWN).
 * Runs as system() because these tables are not readable by mk_app.
 */
export const RETENTION = {
  rateLimitDays: 2,
  passwordResetDays: 7,
  endedSessionDays: 30,
} as const;

export type MaintenanceResult = { rateLimits: number; expiredResets: number; sessions: number; abandonedUploads: number; expiredPosts: number; deletedFiles: number };

export async function runMaintenance(now = new Date(), storage: StorageAdapter | null = mediaProviders()?.storage ?? null): Promise<MaintenanceResult> {
  const base = await system(async (q) => {
    const day = 86_400_000;
    const at = (days: number) => new Date(now.getTime() - days * day);
    const rl = await q.query(`delete from app.rate_limits where window_start < $1 returning 1`, [at(RETENTION.rateLimitDays)]);
    const pr = await q.query(
      `delete from app.password_resets where (used_at is not null and used_at < $1) or expires_at < $1 returning 1`,
      [at(RETENTION.passwordResetDays)],
    );
    const ss = await q.query(
      `delete from app.sessions where (revoked_at is not null and revoked_at < $1) or expires_at < $1 returning 1`,
      [at(RETENTION.endedSessionDays)],
    );
    // Uploads stuck mid-pipeline for over a day (objects are removed by the
    // storage adapter's cleanup once one is approved; none exists yet).
    const up = await q.query(
      `update app.media_uploads set status = 'abandoned', reason = 'abandoned', updated_at = now()
        where status in ('pending', 'uploaded', 'scanning') and created_at < $1 returning 1`,
      [at(1)],
    );
    return { rateLimits: rl.length, expiredResets: pr.length, sessions: ss.length, abandonedUploads: up.length };
  });
  const expiredPosts = await deleteExpiredPosts(now);
  const deletedFiles = await deleteUnusedFiles(now, storage);
  return { ...base, expiredPosts, deletedFiles };
}

/** Posts a creator set to disappear (A29). One transaction each, so a legal hold only skips that post. */
export async function deleteExpiredPosts(now = new Date()): Promise<number> {
  const due = await system((q) => q.query<{ id: string; creator_id: string }>(`select id, creator_id from app.posts where expires_at <= $1 limit 500`, [now]));
  let n = 0;
  for (const p of due) {
    const ok = await system(async (q) => {
      const r = await q.one(`delete from app.posts where id = $1 and expires_at <= $2 returning 1`, [p.id, now]);
      if (r) await audit(q, { actorId: null, action: "post.expired", targetType: "post", targetId: p.id, metadata: { creator: p.creator_id } });
      return !!r;
    }).catch(() => false); // legal hold (or a race): try again next run
    if (ok) n++;
  }
  return n;
}

/**
 * Removes files nobody can see any more: post uploads not attached to any post
 * for a week (incl. deleted and expired posts), and rejected or abandoned
 * uploads. Quarantined files and anything under a legal hold are kept.
 */
export async function deleteUnusedFiles(now = new Date(), storage: StorageAdapter | null): Promise<number> {
  if (!storage) return 0;
  const rows = await system((q) =>
    q.query<{ id: string; storage_key: string }>(
      `update app.media_uploads u set status = 'deleted', deleted_at = $1, updated_at = $1
        where u.storage_key is not null and u.deleted_at is null and not app.under_hold('media_upload', u.id)
          and (u.status in ('rejected', 'abandoned')
               or (u.status = 'clean' and u.purpose = 'post' and u.created_at < $1::timestamptz - make_interval(days => $2)
                   and not exists (select 1 from app.post_content pc, jsonb_array_elements(pc.media) e where e ->> 'upload' = u.id::text)))
        returning u.id, u.storage_key`,
      [now, UPLOAD_LIMITS.unattachedAfterDays],
    ),
  );
  for (const r of rows) await storage.delete(r.storage_key).catch(() => {});
  return rows.length;
}
