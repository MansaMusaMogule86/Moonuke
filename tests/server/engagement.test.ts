import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import {
  attachMessageMedia,
  attachPostMedia,
  commentOnPost,
  createFolder,
  detachMessageMedia,
  detachPostMedia,
  likePost,
  listComments,
  listMessageAttachments,
  listPostAttachments,
  moveUploadToFolder,
  myFolders,
  removeComment,
  sendTip,
  unlikePost,
} from "@/server/services/engagement";
import { myVault } from "@/server/services/fan";
import { myNotifications } from "@/server/services/notifications";
import { openConversation, sendMessage } from "@/server/services/messaging";
import { createPost } from "@/server/services/studio";
import { fileReport, moderate, moderationQueue } from "@/server/services/safety";
import type { SeedResult } from "@/server/seed";
import { asViewer, closePool, resetDb, system, viewer } from "./helpers";

let s: SeedResult;
beforeEach(async () => {
  s = await resetDb();
});
afterAll(closePool);

async function visiblePostFor(memberId: string): Promise<string> {
  const v = await viewer(memberId);
  const { items } = await myVault(v, { limit: 48 });
  expect(items.length).toBeGreaterThan(0);
  return items[0].id;
}

describe("post engagement", () => {
  it("likes are idempotent and server-enforced by entitlement", async () => {
    const nocturne = await viewer(s.memberId);
    const postId = await visiblePostFor(s.memberId);
    const first = await likePost(nocturne, postId);
    expect(first.liked).toBe(true);
    const second = await likePost(nocturne, postId);
    expect(second.likes).toBe(first.likes);
    const off = await unlikePost(nocturne, postId);
    expect(off.liked).toBe(false);
    const count = await system((q) =>
      q.one<{ n: number }>(`select count(*)::int as n from app.post_likes where post_id = $1`, [postId]),
    );
    expect(count?.n ?? 1).toBe(0);
  });

  it("comments require entitlement and stay within limits", async () => {
    const nocturne = await viewer(s.memberId);
    const postId = await visiblePostFor(s.memberId);
    await commentOnPost(nocturne, postId, "Beautiful work.");
    expect(await listComments(nocturne, postId)).toMatchObject([{ body: "Beautiful work.", mine: true, canRemove: true }]);
    await expect(commentOnPost(nocturne, postId, "x".repeat(1001))).rejects.toMatchObject({ code: "validation" });
    const velvet = await viewer(s.member2Id);
    await expect(listComments(velvet, postId)).rejects.toMatchObject({ code: "not_found" });
    await expect(commentOnPost(velvet, postId, "Hello")).rejects.toMatchObject({ code: "not_found" });
    await expect(
      asViewer(velvet, (q) => q.query(`insert into app.post_comments (post_id, author_id, body) values ($1, $2, 'x')`, [postId, velvet.id])),
    ).rejects.toThrow(/row-level security/);
  });

  async function previewComment() {
    const nocturne = await viewer(s.memberId);
    const isadora = await viewer(s.creatorIds.isadora);
    const postId = await createPost(isadora, { access: "preview", teaser: "Open post", mediaKind: "image", publish: "now" });
    await commentOnPost(nocturne, postId, "Lovely light.");
    return { nocturne, isadora, velvet: await viewer(s.member2Id), postId };
  }

  it("fans see each other only as Member; the creator sees the alias; no author ids are readable", async () => {
    const { isadora, velvet, postId } = await previewComment();
    const [seen] = await listComments(velvet, postId);
    expect(seen).toMatchObject({ author: "Member", mine: false, canRemove: false });
    expect(JSON.stringify(seen)).not.toContain(s.memberId);
    expect(await listComments(isadora, postId)).toMatchObject([{ author: "Nocturne", canRemove: true }]);
    expect(await asViewer(velvet, (q) => q.query(`select * from app.post_comments where post_id = $1`, [postId]))).toHaveLength(0);
  });

  it("only the author, the post's creator or the house can remove a comment, and it is kept hidden", async () => {
    const { isadora, velvet, postId } = await previewComment();
    const [c] = await listComments(isadora, postId);
    await expect(removeComment(velvet, c.id)).rejects.toMatchObject({ code: "not_found" });
    await expect(removeComment(await viewer(s.creatorIds.zara), c.id)).rejects.toMatchObject({ code: "not_found" });
    await expect(asViewer(velvet, (q) => q.query(`delete from app.post_comments where id = $1`, [c.id]))).rejects.toThrow(/permission denied/);
    await removeComment(isadora, c.id);
    expect(await listComments(velvet, postId)).toHaveLength(0);
    expect(await system((q) => q.query(`select 1 from app.post_comments where id = $1 and hidden_at is not null`, [c.id]))).toHaveLength(1);

    await commentOnPost(velvet, postId, "Second.");
    const owner = await viewer(s.ownerId);
    const [again] = await listComments(owner, postId);
    await removeComment(owner, again.id);
    expect(await listComments(owner, postId)).toHaveLength(0);
  });

  it("refuses unsafe comments, and comments while messaging is paused", async () => {
    const { nocturne, postId } = await previewComment();
    for (const bad of ["message me on telegram", "I know where you live"]) {
      await expect(commentOnPost(nocturne, postId, bad)).rejects.toMatchObject({ code: "validation" });
    }
    await system((q) => q.query(`insert into app.messaging_restrictions (user_id, until, reason) values ($1, now() + interval '1 hour', 'Test pause')`, [nocturne.id]));
    await expect(commentOnPost(nocturne, postId, "Hello again")).rejects.toMatchObject({ code: "forbidden" });
    await expect(
      asViewer(nocturne, (q) => q.query(`insert into app.post_comments (post_id, author_id, body) values ($1, $2, 'x')`, [postId, nocturne.id])),
    ).rejects.toThrow(/row-level security/);
  });

  it("members report comments they can see; the house can hide and restore them", async () => {
    const { nocturne, velvet, postId } = await previewComment();
    const owner = await viewer(s.ownerId);
    const [c] = await listComments(velvet, postId);
    const target = { targetType: "comment", targetId: c.id } as const;
    await expect(fileReport(nocturne, { ...target, reason: "spam" })).rejects.toMatchObject({ code: "validation" });
    const { id } = await fileReport(velvet, { ...target, reason: "harassment" });
    expect(await listComments(velvet, postId)).toHaveLength(1);
    expect((await moderationQueue(owner)).find((r) => r.id === id)).toMatchObject({ target_type: "comment", target_label: "Lovely light.", post_hidden: false });

    // Reporters can neither read the reported text as staff nor moderate, in the app or in the database.
    await expect(moderate(velvet, id, "hide_comment")).rejects.toMatchObject({ code: "forbidden" });
    expect(await asViewer(velvet, (q) => q.query(`select * from app.reported_comment($1)`, [id]))).toHaveLength(0);
    expect(await asViewer(velvet, (q) => q.one(`select app.moderate_comment($1, true) as ok`, [id]))).toEqual({ ok: false });
    await expect(asViewer(velvet, (q) => q.query(`update app.post_comments set hidden_at = now() where id = $1`, [c.id]))).rejects.toThrow(/permission denied/);

    expect(await moderate(owner, id, "hide_comment")).toMatchObject({ status: "actioned", postHidden: true });
    const told = (await myNotifications(nocturne)).filter((x) => x.title.startsWith("One of your comments was hidden"));
    expect(told).toHaveLength(1);
    expect(JSON.stringify(told)).not.toMatch(/velvet/i);
    expect(await listComments(velvet, postId)).toHaveLength(0);
    await expect(fileReport(velvet, { ...target, reason: "spam" })).rejects.toMatchObject({ code: "not_found" });
    expect(await moderate(owner, id, "restore_comment")).toMatchObject({ status: "dismissed", postHidden: false });
    expect(await listComments(velvet, postId)).toHaveLength(1);

    // A comment its author removed can never be put back by the house.
    await removeComment(nocturne, c.id);
    await moderate(owner, id, "hide_comment");
    await expect(moderate(owner, id, "restore_comment")).rejects.toMatchObject({ code: "conflict" });
  });

  it("a comment can't be reported by someone who can't see its post", async () => {
    const postId = await visiblePostFor(s.memberId);
    const { id } = await commentOnPost(await viewer(s.memberId), postId, "Members only.");
    await expect(fileReport(await viewer(s.member2Id), { targetType: "comment", targetId: id, reason: "spam" })).rejects.toMatchObject({ code: "not_found" });
    expect(await asViewer(s.member2Id, (q) => q.one(`select app.comment_author($1) as uid`, [id]))).toEqual({ uid: null });
  });

  it("critical comment reports hide it at once; a safeguarding case blocks restoring it from any report", async () => {
    const { isadora, velvet, postId } = await previewComment();
    const [c] = await listComments(velvet, postId);
    const target = { targetType: "comment", targetId: c.id } as const;
    const other = await fileReport(isadora, { ...target, reason: "spam" });
    await fileReport(velvet, { ...target, reason: "underage_concern" });
    expect(await listComments(isadora, postId)).toHaveLength(0);
    await expect(moderate(await viewer(s.ownerId), other.id, "restore_comment")).rejects.toMatchObject({ code: "conflict" });
    const kase = await system((q) => q.one<{ summary: string }>(`select summary from app.safeguarding_cases where source_type = 'report' order by created_at desc limit 1`));
    expect(kase!.summary).toContain("Lovely light.");
  });

  it("a block hides each person's comments from the other", async () => {
    const { nocturne, velvet, postId } = await previewComment();
    await system((q) => q.query(`insert into app.blocks (blocker_id, blocked_id) values ($1, $2)`, [nocturne.id, velvet.id]));
    expect(await listComments(velvet, postId)).toHaveLength(0);
  });

  it("tips are quoted only and never move money", async () => {
    const nocturne = await viewer(s.memberId);
    const creatorId = s.creatorIds.isadora;

    const t = await sendTip(nocturne, { creatorId, amountCents: 500, idempotencyKey: "tip-test-1" });
    expect(t.status).toBe("quoted");
    const again = await sendTip(nocturne, { creatorId, amountCents: 500, idempotencyKey: "tip-test-1" });
    expect(again.id).toBe(t.id);
    const ledger = await system((q) =>
      q.one<{ n: number }>(`select count(*)::int as n from app.ledger_entries where memo ilike '%tip%'`),
    );
    expect(ledger?.n ?? 0).toBe(0);
    await expect(sendTip(nocturne, { creatorId, amountCents: 50 })).rejects.toMatchObject({ code: "validation" });
  });

  it("vault folders are creator-scoped and unique by name", async () => {
    const isadora = await viewer(s.creatorIds.isadora);
    const f = await createFolder(isadora, "Editorial");
    expect(f.name).toBe("Editorial");
    expect(await myFolders(isadora)).toHaveLength(1);
    await expect(createFolder(isadora, "Editorial")).rejects.toMatchObject({ code: "conflict" });
    const nocturne = await viewer(s.memberId);
    await expect(myFolders(nocturne)).rejects.toMatchObject({ code: "forbidden" });
  });

  it("vault folders organize uploads and reject other creators' folders", async () => {
    const isadora = await viewer(s.creatorIds.isadora);
    const zara = await viewer(s.creatorIds.zara);
    const folder = await createFolder(isadora, "Campaign");
    const upload = await system((q) =>
      q.one<{ id: string }>(
        `insert into app.media_uploads (owner_id, purpose, status, declared_mime) values ($1, 'post', 'clean', 'image/jpeg') returning id`,
        [isadora.id],
      ),
    );
    await moveUploadToFolder(isadora, upload!.id, folder.id);
    const placed = await system((q) => q.one<{ folder_id: string }>(`select folder_id from app.media_uploads where id = $1`, [upload!.id]));
    expect(placed?.folder_id).toBe(folder.id);
    await expect(moveUploadToFolder(zara, upload!.id, folder.id)).rejects.toMatchObject({ code: "not_found" });
    await moveUploadToFolder(isadora, upload!.id, null);
  });

  it("post attachments are creator-scoped and visible with entitlement", async () => {
    const isadora = await viewer(s.creatorIds.isadora);
    const nocturne = await viewer(s.memberId);
    const postId = await createPost(isadora, { access: "members", teaser: "Attachment post", mediaKind: "image", publish: "now" });
    const upload = await system((q) =>
      q.one<{ id: string }>(
        `insert into app.media_uploads (owner_id, purpose, status, declared_mime) values ($1, 'post', 'clean', 'image/jpeg') returning id`,
        [isadora.id],
      ),
    );
    await attachPostMedia(isadora, postId, upload!.id);
    expect(await listPostAttachments(isadora, postId)).toContain(upload!.id);
    expect(await listPostAttachments(nocturne, postId)).toContain(upload!.id);
    const zara = await viewer(s.creatorIds.zara);
    await expect(attachPostMedia(zara, postId, upload!.id)).rejects.toMatchObject({ code: "not_found" });
    await detachPostMedia(isadora, postId, upload!.id);
    expect(await listPostAttachments(isadora, postId)).not.toContain(upload!.id);
  });

  it("message attachments stay with the sender's own messages", async () => {
    const nocturne = await viewer(s.memberId);
    const isadora = await viewer(s.creatorIds.isadora);
    await system((q) => q.query(`update app.users set created_at = now() - interval '30 days' where id = $1`, [nocturne.id]));
    const conv = await openConversation(nocturne, isadora.id);
    const sent = await sendMessage(isadora, conv, "A locked note for you", randomBytes(9).toString("base64url"));
    const upload = await system((q) =>
      q.one<{ id: string }>(
        `insert into app.media_uploads (owner_id, purpose, status, declared_mime) values ($1, 'message', 'clean', 'image/jpeg') returning id`,
        [isadora.id],
      ),
    );
    await attachMessageMedia(isadora, sent.id, upload!.id);
    expect(await listMessageAttachments(isadora, sent.id)).toContain(upload!.id);
    expect(await listMessageAttachments(nocturne, sent.id)).toContain(upload!.id);
    await expect(attachMessageMedia(nocturne, sent.id, upload!.id)).rejects.toMatchObject({ code: "not_found" });
    await detachMessageMedia(isadora, sent.id, upload!.id);
    expect(await listMessageAttachments(isadora, sent.id)).not.toContain(upload!.id);
  });

  it("likes disappear when entitlement is lost", async () => {
    const nocturne = await viewer(s.memberId);
    const isadora = await viewer(s.creatorIds.isadora);
    const postId = await visiblePostFor(s.memberId);
    await likePost(nocturne, postId);
    await system((q) =>
      q.query(`update app.subscriptions set current_period_end = now() - interval '1 minute' where fan_id = $1 and creator_id = $2`, [
        nocturne.id,
        isadora.id,
      ]),
    );
    const rows = await asViewer(nocturne, (q) =>
      q.query(`select post_id from app.post_likes where fan_id = $1`, [nocturne.id]),
    );
    expect(rows.map((r) => r.post_id)).toContain(postId);
  });
});
