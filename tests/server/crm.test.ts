import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import { openConversation, sendMessage } from "@/server/services/messaging";
import { attentionFlags, crmCreator, crmCreators, crmDaily, crmPlatform, type CrmCreatorRow } from "@/server/services/crm";
import type { SeedResult } from "@/server/seed";
import { asViewer, closePool, resetDb, system, viewer } from "./helpers";

let s: SeedResult;
beforeEach(async () => {
  s = await resetDb();
});
afterAll(closePool);

const key = () => randomBytes(9).toString("base64url");

async function chat() {
  const fan = await viewer(s.memberId);
  const creator = await viewer(s.creatorIds.isadora);
  await system((q) => q.query(`update app.users set created_at = now() - interval '30 days' where id = $1`, [fan.id]));
  const conv = await openConversation(fan, creator.id);
  await sendMessage(fan, conv, "Secret hello from a fan", key());
  await sendMessage(creator, conv, "Secret reply from the creator", key());
  return { fan, creator };
}

describe("CRM read models", () => {
  it("the owner gets per-creator message counts, never message text", async () => {
    await chat();
    const owner = await viewer(s.jadeUserId);
    const rows = await crmCreators(owner);
    const isadora = rows.find((r) => r.id === s.creatorIds.isadora)!;
    expect(isadora).toMatchObject({ conversations: 1, messages30d: 2, fanMessages30d: 1, creatorMessages30d: 1 });
    expect(JSON.stringify(rows)).not.toContain("Secret");

    const today = (await crmDaily(owner, 7)).at(-1)!;
    expect(today.messages).toBeGreaterThanOrEqual(2);
    expect((await crmDaily(owner, 7)).length).toBe(7);

    const p = await crmPlatform(owner, rows);
    expect(p.messages30d).toBe(rows.reduce((n, r) => n + r.messages30d, 0));
    expect(p.fans).toBeGreaterThan(0);

    const detail = await crmCreator(owner, (await system((q) => q.one<{ h: string }>(`select handle::text as h from app.creators where user_id = $1`, [s.creatorIds.isadora])))!.h);
    expect(detail?.creator.messages30d).toBe(2);
    expect(JSON.stringify(detail)).not.toContain("Secret");
  });

  it("non-owners are refused in the app layer and get no rows from the database functions", async () => {
    const { fan, creator } = await chat();
    await expect(crmCreators(fan)).rejects.toThrow();
    await expect(crmCreators(creator)).rejects.toThrow();
    for (const v of [fan, creator]) {
      const counts = await asViewer(v, (q) => q.query(`select * from app.crm_creator_message_counts()`));
      const daily = await asViewer(v, (q) => q.query(`select * from app.crm_message_daily(7)`));
      expect(counts).toEqual([]);
      expect(daily).toEqual([]);
    }
  });

  it("only the two registered owners get in: an extra owner-role account is refused in the app and the database", async () => {
    await chat();
    const kael = await viewer(s.kaelUserId);
    expect((await crmCreators(kael)).length).toBeGreaterThan(0);
    const other = await viewer(s.ownerId); // owner role, two-step done, but not in app.platform_owners
    await expect(crmCreators(other)).rejects.toThrow();
    await expect(crmDaily(other, 7)).rejects.toThrow();
    expect(await asViewer(other, (q) => q.query(`select * from app.crm_creator_message_counts()`))).toEqual([]);
    expect(await asViewer(other, (q) => q.query(`select * from app.crm_message_daily(7)`))).toEqual([]);
    expect((await asViewer(other, (q) => q.one<{ ok: boolean }>(`select app.is_crm_operator() as ok`)))!.ok).toBe(false);
  });

  it("the owner without two-step verification (aal 1) gets no rows", async () => {
    await chat();
    const owner = { ...(await viewer(s.jadeUserId)), aal: 1 as const };
    const counts = await asViewer(owner, (q) => q.query(`select * from app.crm_creator_message_counts()`));
    expect(counts).toEqual([]);
  });
});

describe("attention flags (pure)", () => {
  const base: CrmCreatorRow = {
    id: "x", handle: "x", name: "X", discipline: "Art", city: null, visibility: "listed", status: "active",
    createdAt: new Date(), publishedAt: new Date(), lastPostAt: new Date(),
    followers: 0, newFollowers30d: 0, subscribers: 0, canceling: 0, newSubs30d: 0, tiers: 1, posts: 1, posts30d: 1,
    likes: 0, comments: 0, unlocks: 0, openReports: 0, conversations: 0, activeConversations30d: 0, messages30d: 0,
    fanMessages30d: 0, creatorMessages30d: 0, blastMessages30d: 0, heldMessages: 0, unread: 0, paidMessages30d: 0,
  };
  it("is empty for a healthy creator and lists each problem", () => {
    expect(attentionFlags(base)).toEqual([]);
    const now = Date.now();
    expect(attentionFlags({ ...base, openReports: 2, heldMessages: 1, unread: 5, subscribers: 4, canceling: 1, lastPostAt: new Date(now - 15 * 864e5) }, now))
      .toEqual(["2 open reports", "1 held message", "5 unread chats", "No post in 14 days", "High cancellations"]);
    expect(attentionFlags({ ...base, publishedAt: null })).toEqual(["Not published"]);
    expect(attentionFlags({ ...base, status: "suspended", publishedAt: null })).toEqual(["Suspended"]);
  });
});
