import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { getEntitledMedia } from "@/server/services/club";
import { createPost, myPost, updatePost } from "@/server/services/studio";
import { decideReview, reviewQueue } from "@/server/services/review";
import { MemoryStorage, MockScanner } from "@/server/media/upload/mock";
import { uploadMedia } from "@/server/media/upload/service";
import { stripImageMetadata } from "@/server/media/upload/stripMetadata";
import { deleteExpiredPosts, deleteUnusedFiles } from "@/server/ops/maintenance";
import type { SeedResult } from "@/server/seed";
import { asViewer, closePool, resetDb, rlsError, system, viewer } from "./helpers";

let s: SeedResult;
beforeEach(async () => {
  s = await resetDb();
});
afterAll(closePool);

const png = (extra = "") => new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, ...Buffer.from(`IHDRpixels${extra}`)]);
const deps = () => ({ storage: new MemoryStorage(), scanner: new MockScanner(), testing: true });
const upload = async (creatorId: string, extra = "") => (await uploadMedia(await viewer(creatorId), "post", "image/png", png(extra), deps())).id;
const post = (uploads?: string[], extra: Partial<Parameters<typeof createPost>[1]> = {}) =>
  ({ access: "preview" as const, teaser: "A fictional study", body: "", mediaKind: "image" as const, publish: "now" as const, uploads, ...extra });

describe("metadata stripping", () => {
  it("drops EXIF/GPS and comments from JPEG but keeps the orientation and the image data", () => {
    // APP1 Exif, big-endian, IFD0 with Orientation=6 and a GPS pointer, then a comment, then SOS.
    const tiff = [0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 2, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0x88, 0x25, 0, 4, 0, 0, 0, 1, 0, 0, 0, 0x26, 0, 0, 0, 0];
    const app1 = [0xff, 0xe1, 0, 2 + 6 + tiff.length, ...Buffer.from("Exif\0\0"), ...tiff];
    const com = [0xff, 0xfe, 0, 7, ...Buffer.from("GPS!x")];
    const sos = [0xff, 0xda, 0, 2, 1, 2, 3, 0xff, 0xd9];
    const out = stripImageMetadata(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 1, 1, ...app1, ...com, ...sos]), "image/jpeg");
    const hex = Buffer.from(out).toString("hex");
    expect(hex).not.toContain(Buffer.from("GPS!").toString("hex"));
    expect(hex).not.toContain("8825"); // GPS IFD pointer tag gone
    expect(hex.startsWith("ffd8ffe000040101ffe1")).toBe(true); // JFIF first, then the orientation-only APP1
    expect(hex).toContain("011200030000000100060000");
    expect(hex.endsWith(Buffer.from(sos).toString("hex"))).toBe(true);
  });

  it("drops PNG text and EXIF chunks; leaves other formats alone", () => {
    const chunk = (type: string, data: number[]) => [0, 0, 0, data.length, ...Buffer.from(type), ...data, 0, 0, 0, 0];
    const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    const ihdr = chunk("IHDR", [1, 2, 3]);
    const out = stripImageMetadata(Uint8Array.from([...sig, ...ihdr, ...chunk("tEXt", [65, 66]), ...chunk("eXIf", [1]), ...chunk("IEND", [])]), "image/png");
    expect(Array.from(out)).toEqual([...sig, ...ihdr, ...chunk("IEND", [])]);
    const webp = Uint8Array.from([1, 2, 3]);
    expect(stripImageMetadata(webp, "image/webp")).toBe(webp);
  });
});

describe("posts with uploaded media (A29)", () => {
  it("attaches clean uploads, derives the format, and holds the post for house review", async () => {
    const c = s.creatorIds.isadora;
    const [a, b] = [await upload(c, "a"), await upload(c, "b")];
    const id = await createPost(await viewer(c), post([a, b]));
    const p = (await myPost(await viewer(c), id))!;
    expect(p).toMatchObject({ mediaKind: "set", mediaCount: 2, review: "pending", uploads: [{ id: a, kind: "image" }, { id: b, kind: "image" }] });
    const fan = await viewer(s.member2Id);
    expect(await getEntitledMedia(fan, id, 0)).toBeNull();
    expect(await getEntitledMedia(await viewer(c), id, 0)).toMatchObject({ file: { mime: "image/png" } });
    // The owner sees the files in the review queue before deciding.
    const queued = (await reviewQueue(await viewer(s.ownerId))).find((x) => x.id === id)!;
    expect(queued.files).toHaveLength(2);
    expect(await getEntitledMedia(await viewer(s.ownerId), id, 0)).toMatchObject({ file: { mime: "image/png" } });
    await decideReview(await viewer(s.ownerId), id, true);
    expect(await getEntitledMedia(fan, id, 1)).toMatchObject({ file: { mime: "image/png" } });
    // Changing the files sends it back to review.
    await updatePost(await viewer(c), id, post([b]));
    expect((await myPost(await viewer(c), id))).toMatchObject({ review: "pending", mediaKind: "image", mediaCount: 1 });
    expect(await getEntitledMedia(fan, id, 0)).toBeNull();
  });

  it("refuses another creator's or an unclean upload, in the app and in the database", async () => {
    const c = s.creatorIds.isadora;
    const other = Object.values(s.creatorIds).find((x) => x !== c)!;
    const theirs = await upload(other);
    await expect(createPost(await viewer(c), post([theirs]))).rejects.toMatchObject({ code: "validation", field: "uploads" });
    const quarantined = await uploadMedia(await viewer(c), "post", "image/png", png(), { ...deps(), scanner: new MockScanner(true) });
    await expect(createPost(await viewer(c), post([quarantined.id]))).rejects.toMatchObject({ field: "uploads" });

    // Direct writes under RLS: the guard trigger checks owner, status and hash.
    const id = await createPost(await viewer(c), post());
    const sha = (await system((q) => q.one<{ sha256: string }>(`select sha256 from app.media_uploads where id = $1`, [theirs])))!.sha256;
    const forged = JSON.stringify([{ upload: theirs, kind: "image", sha256: sha }]);
    expect(await rlsError(c, `update app.post_content set media = $2 where post_id = $1`, [id, forged])).toBe("42501");
    const mine = await upload(c, "m");
    const wrongHash = JSON.stringify([{ upload: mine, kind: "image", sha256: "0".repeat(64) }]);
    expect(await rlsError(c, `update app.post_content set media = $2 where post_id = $1`, [id, wrongHash])).toBe("42501");
    // A creator can't clear the review a direct media write triggers.
    const good = (await system((q) => q.one<{ sha256: string }>(`select sha256 from app.media_uploads where id = $1`, [mine])))!.sha256;
    await asViewer(c, (q) => q.query(`update app.post_content set media = $2 where post_id = $1`, [id, JSON.stringify([{ upload: mine, kind: "image", sha256: good }])]));
    expect((await myPost(await viewer(c), id))!.review).toBe("pending");
  });

  it("takedown fingerprints use the file hash, so a removed file can't come back under a new upload", async () => {
    const c = s.creatorIds.isadora;
    const u = await upload(c, "same");
    const sha = (await system((q) => q.one<{ sha256: string }>(`select sha256 from app.media_uploads where id = $1`, [u])))!.sha256;
    const [h] = (await system((q) => q.one<{ h: string[] }>(`select app.media_hashes($1::jsonb) as h`, [JSON.stringify([{ upload: u, kind: "image", sha256: sha }])])))!.h;
    expect(h).toBe(sha);
    await system((q) => q.query(`insert into app.blocked_media_hashes (hash, reason, source_type, source_id) values ($1, 'takedown', 'takedown', gen_random_uuid())`, [sha]));
    const again = await uploadMedia(await viewer(c), "post", "image/png", png("same"), deps());
    expect(again.status).toBe("quarantined");
  });

  it("disappearing posts: not for pay-per-view, deleted on time, files removed once unused", async () => {
    const c = s.creatorIds.isadora;
    await expect(createPost(await viewer(c), post(undefined, { access: "ppv", priceCents: 500, expiresInDays: 1 }))).rejects.toMatchObject({ field: "expires" });
    expect(await rlsError(c, `insert into app.posts (creator_id, access, price_cents, teaser, media_kind, media_count, expires_at) values ($1, 'ppv', 500, 'x', 'image', 1, now())`, [c])).toBe("23514");

    const u = await upload(c);
    const id = await createPost(await viewer(c), post([u], { expiresInDays: 1 }));
    expect((await myPost(await viewer(c), id))!.expiresAt).not.toBeNull();
    expect(await deleteExpiredPosts()).toBe(0);
    const later = new Date(Date.now() + 2 * 86_400_000);
    expect(await deleteExpiredPosts(later)).toBe(1);
    expect(await myPost(await viewer(c), id)).toBeNull();

    const storage = new MemoryStorage();
    const key = (await system((q) => q.one<{ storage_key: string }>(`select storage_key from app.media_uploads where id = $1`, [u])))!.storage_key;
    await storage.put(key, png(), "image/png");
    const kept = await upload(c, "kept");
    await createPost(await viewer(c), post([kept]));
    // Unattached uploads get a week's grace; attached ones are never removed.
    expect(await deleteUnusedFiles(new Date(), storage)).toBe(0);
    expect(await deleteUnusedFiles(new Date(Date.now() + 8 * 86_400_000), storage)).toBe(1);
    expect(await storage.exists(key)).toBe(false);
    const st = await system((q) => q.query<{ id: string; status: string }>(`select id, status from app.media_uploads where id = any($1::uuid[]) order by status`, [[u, kept]]));
    expect(st).toEqual(expect.arrayContaining([{ id: u, status: "deleted" }, { id: kept, status: "clean" }]));
  });
});
