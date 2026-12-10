import "server-only";
import { createReadStream } from "node:fs";
import { mkdir, rename, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import type { SafetyScanner, ScanResult, StorageAdapter } from "./types";

const KEY_RE = /^u\/[a-z0-9]{32}\/[a-z0-9]{24}$/;

/**
 * Private files on the server's own disk (A29). Nothing under MEDIA_DIR is
 * served directly: every read goes through /api/media after the session,
 * signature and entitlement checks.
 */
export class DiskStorage implements StorageAdapter {
  readonly id = "disk";
  constructor(private readonly root: string) {}

  path(key: string): string {
    if (!KEY_RE.test(key)) throw new Error("bad storage key");
    return path.join(this.root, key);
  }
  async put(key: string, bytes: Uint8Array) {
    const dest = this.path(key);
    await mkdir(path.dirname(dest), { recursive: true });
    const tmp = `${dest}.part`;
    await writeFile(tmp, bytes, { mode: 0o600 });
    await rename(tmp, dest);
  }
  /** Moves an already-written temp file into place (large uploads never sit in memory). */
  async adopt(key: string, tmpPath: string) {
    const dest = this.path(key);
    await mkdir(path.dirname(dest), { recursive: true });
    await rename(tmpPath, dest);
  }
  async signedReadUrl(): Promise<string> {
    throw new Error("Disk files are streamed by /api/media, never by URL.");
  }
  async delete(key: string) {
    await rm(this.path(key), { force: true });
  }
  async exists(key: string) {
    return stat(this.path(key)).then(() => true, () => false);
  }
  async size(key: string) {
    return (await stat(this.path(key))).size;
  }
  stream(key: string, range?: { start: number; end: number }) {
    return createReadStream(this.path(key), range);
  }
}

/**
 * A29 stand-in until a hash-matching service is approved: the automated part
 * (file type, blocked fingerprints, metadata stripping) runs in the pipeline,
 * and the database holds every post with uploaded media for the owner's
 * review before anyone else can see it. It never reports a hash-list match.
 */
export class HouseReviewScanner implements SafetyScanner {
  readonly id = "house_review";
  readonly readsBytes = false;
  async scan(): Promise<ScanResult> {
    return { verdict: "clean" };
  }
}
