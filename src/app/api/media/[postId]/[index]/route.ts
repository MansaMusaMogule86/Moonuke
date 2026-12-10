import { hmac } from "@/server/auth/crypto";
import { getViewer } from "@/server/auth/request";
import { gateRequest } from "@/server/compliance/access";
import { Readable } from "node:stream";
import { env } from "@/server/env";
import { DiskStorage } from "@/server/media/upload/disk";
import { studySvg } from "@/server/media/placeholder";
import { verifyMediaSignature } from "@/server/media/sign";
import { getEntitledMedia } from "@/server/services/club";
import { uuid } from "@/server/validation";

export const dynamic = "force-dynamic";

const deny = () => new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });

/**
 * Private media delivery. Requires ALL of:
 *  1. a valid, unexpired HMAC signature bound to this viewer and asset,
 *  2. a live session for that same viewer,
 *  3. a fresh entitlement check under RLS.
 * Uploaded files (A29) stream from private disk storage, with Range support for video.
 */
export async function GET(req: Request, { params }: { params: Promise<{ postId: string; index: string }> }) {
  const { postId, index } = await params;
  const i = Number(index);
  if (!uuid.safeParse(postId).success || !Number.isInteger(i) || i < 0 || i > 99) return deny();

  const url = new URL(req.url);
  const exp = Number(url.searchParams.get("exp"));
  const sig = url.searchParams.get("sig") ?? "";

  const viewer = await getViewer();
  if (!viewer || viewer.status !== "active") return deny();
  if (!verifyMediaSignature(postId, i, viewer.id, exp, sig)) return deny();
  // Regional rules and age assurance (no-op while both are switched off).
  if (!(await gateRequest(viewer)).allowed) return deny();

  const media = await getEntitledMedia(viewer, postId, i);
  if (!media) return deny();
  if ("file" in media) return streamFile(req, media.file);
  const study = media.study;

  // Leak tracing: the fan's alias plus a short code only the house can match back to the account.
  const code = hmac(`media-mark:${viewer.id}`).slice(0, 8).toUpperCase();
  const svg = studySvg(study, `@${viewer.fanAlias ?? viewer.alias} ${code}`);
  return new Response(svg, {
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "private, no-store, max-age=0",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'",
      "X-Content-Type-Options": "nosniff",
      "Cross-Origin-Resource-Policy": "same-origin",
    },
  });
}

const PRIVATE = {
  "Cache-Control": "private, no-store, max-age=0",
  "X-Content-Type-Options": "nosniff",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Content-Security-Policy": "default-src 'none'",
  "Content-Disposition": "inline",
};

// shortcut: uploaded files carry no burned-in watermark (needs image/video processing); add one with sharp/ffmpeg.
async function streamFile(req: Request, file: { key: string; mime: string }) {
  const disk = new DiskStorage(env().MEDIA_DIR);
  const size = await disk.size(file.key).catch(() => -1);
  if (size < 0) return deny();
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? "");
  if (m && (m[1] || m[2])) {
    let start = m[1] ? Number(m[1]) : size - Number(m[2]);
    let end = m[1] && m[2] ? Number(m[2]) : size - 1;
    start = Math.max(0, start);
    end = Math.min(end, size - 1);
    if (start > end) return new Response(null, { status: 416, headers: { ...PRIVATE, "Content-Range": `bytes */${size}` } });
    return new Response(Readable.toWeb(disk.stream(file.key, { start, end })) as ReadableStream, {
      status: 206,
      headers: { ...PRIVATE, "Content-Type": file.mime, "Content-Length": String(end - start + 1), "Content-Range": `bytes ${start}-${end}/${size}`, "Accept-Ranges": "bytes" },
    });
  }
  return new Response(Readable.toWeb(disk.stream(file.key)) as ReadableStream, {
    headers: { ...PRIVATE, "Content-Type": file.mime, "Content-Length": String(size), "Accept-Ranges": "bytes" },
  });
}
