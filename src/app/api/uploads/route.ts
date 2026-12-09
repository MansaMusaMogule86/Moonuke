import { createHash, randomBytes } from "node:crypto";
import { createWriteStream } from "node:fs";
import { mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { Transform } from "node:stream";
import { can } from "@/server/auth/permissions";
import { getViewer } from "@/server/auth/request";
import { env } from "@/server/env";
import { isAppError } from "@/server/errors";
import { LIMITS as FILE_LIMITS } from "@/server/media/upload/signature";
import { mediaProviders } from "@/server/media/upload/providers";
import { uploadMedia } from "@/server/media/upload/service";
import { hit, LIMITS } from "@/server/services/rateLimit";

export const dynamic = "force-dynamic";

const json = (status: number, body: object) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const MAX = Math.max(...Object.values(FILE_LIMITS));

/**
 * Creator media upload (A29). The raw file is the request body; its type is
 * the Content-Type. Streamed to a private temp file, then the upload service
 * validates the bytes, strips image metadata, checks the quota and blocked
 * fingerprints, and stores it. The file is never public: posts serve it only
 * through /api/media after review.
 */
export async function POST(req: Request) {
  // Same-origin only: a cross-site form can't push files into a creator's account.
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (!origin || !host || new URL(origin).host !== host) return json(403, { error: "Not allowed." });

  const providers = mediaProviders();
  if (!providers) return json(403, { error: "Uploads aren't available yet." });
  const viewer = await getViewer();
  if (!viewer || viewer.status !== "active" || viewer.mfa === "pending" || viewer.role !== "creator" || !can(viewer, "club.discover")) {
    return json(403, { error: "Not allowed." });
  }
  const mime = (req.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  const declared = Number(req.headers.get("content-length") ?? "0");
  if (!req.body || !mime) return json(400, { error: "Choose a file to upload." });
  if (declared > MAX) return json(413, { error: "That file is too large." });

  try {
    await hit(`upload:${viewer.id}`, LIMITS.mediaUpload);
  } catch (e) {
    if (isAppError(e)) return json(429, { error: e.message });
    throw e;
  }

  const dir = path.join(env().MEDIA_DIR, "tmp");
  await mkdir(dir, { recursive: true });
  const tmp = path.join(dir, randomBytes(16).toString("hex"));
  const hash = createHash("sha256");
  let size = 0;
  let head = Buffer.alloc(0);
  const meter = new Transform({
    transform(chunk: Buffer, _enc, done) {
      size += chunk.length;
      if (size > MAX) return done(new Error("too_large"));
      if (head.length < 64) head = Buffer.concat([head, chunk.subarray(0, 64 - head.length)]);
      hash.update(chunk);
      done(null, chunk);
    },
  });
  try {
    await pipeline(Readable.fromWeb(req.body as never), meter, createWriteStream(tmp, { mode: 0o600 }));
  } catch (e) {
    await rm(tmp, { force: true });
    if ((e as Error).message === "too_large") return json(413, { error: "That file is too large." });
    return json(400, { error: "The upload was interrupted. Please try again." });
  }

  try {
    const r = await uploadMedia(viewer, "post", mime, { file: tmp, size, head: new Uint8Array(head), sha256: hash.digest("hex") }, providers);
    if (r.status !== "clean") return json(422, { error: "This file can't be used here." });
    return json(201, { id: r.id, kind: r.kind });
  } catch (e) {
    if (isAppError(e)) return json(e.code === "rate_limited" ? 429 : e.code === "forbidden" ? 403 : 400, { error: e.message });
    throw e;
  }
}
