import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { _resetEnvCache } from "@/server/env";
import { blockCreatorApplication, decideCreatorApplication, submitCreatorApplication } from "@/server/services/creatorApplications";
import { closeApplicationMessages, handleTelegramUpdate, notifyOwnersOfApplication, type TelegramApi } from "@/server/services/telegram";
import type { SeedResult } from "@/server/seed";
import { asViewer, closePool, meta, resetDb, rlsError, system, viewer } from "./helpers";

const SECRET = "telegram-webhook-secret-for-tests-0000000";
const OWNER_CHAT = 111222333;
const STRANGER_CHAT = 999888777;

let s: SeedResult;
let calls: { method: string; body: Record<string, unknown> }[];
// Like Telegram, sendMessage answers with the new message (its id is what lets us close it later).
const api: TelegramApi = async (method, body) => ({ message_id: calls.push({ method, body }) });

beforeEach(async () => {
  s = await resetDb();
  calls = [];
  vi.stubEnv("TELEGRAM_BOT_TOKEN", "123456:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA");
  vi.stubEnv("TELEGRAM_WEBHOOK_SECRET", SECRET);
  vi.stubEnv("TELEGRAM_OWNER_CHAT_IDS", `${OWNER_CHAT}, 444555666`);
  _resetEnvCache();
});
afterEach(() => {
  vi.unstubAllEnvs();
  _resetEnvCache();
});
afterAll(closePool);

const apply = (email = "nova@example.test", handle = "nova-star") =>
  submitCreatorApplication(
    { fullName: "Private Legal Name", email, desiredCreatorName: "Nova", desiredHandle: handle, socials: { instagram: "@novastar" }, bioPitch: "Dancer and model.", telegram: "https://t.me/Nova_Star" },
    meta,
  );

const press = (action: string, id: string, from = OWNER_CHAT, chat = from) => ({
  update_id: 1,
  callback_query: { id: "cb1", from: { id: from }, data: `${action}:${id}`, message: { message_id: 7, chat: { id: chat }, text: "New creator application" } },
});

const appStatus = (id: string) => system((q) => q.one<{ status: string }>(`select status from app.creator_applications where id = $1`, [id])).then((r) => r?.status);
const count = (sql: string, params: unknown[] = []) => system((q) => q.one<{ n: number }>(`select count(*)::int as n from ${sql}`, params)).then((r) => r!.n);

describe("new application notifications", () => {
  it("emails the owner and messages every owner chat with the applicant's name, email and Telegram", async () => {
    const a = await apply();
    const mail = await system((q) => q.query<{ to_email: string; body_text: string }>(`select to_email::text as to_email, body_text from app.email_outbox where template = 'creator_application_received'`));
    expect(mail).toHaveLength(await count(`app.users where role = 'owner' and status = 'active'`));
    expect(mail[0].body_text).toContain("@nova-star");
    expect(mail[0].body_text).toContain("Private Legal Name");
    expect(mail[0].body_text).toContain("nova@example.test");
    expect(mail[0].body_text).toContain("@nova_star");

    await notifyOwnersOfApplication(a.id, api);
    expect(calls.map((c) => c.body.chat_id)).toEqual([OWNER_CHAT, 444555666]);
    const sent = JSON.stringify(calls[0].body);
    expect(sent).toContain("nova-star");
    expect(sent).toContain(`approve:${a.id}`);
    expect(sent).toContain("Name: Private Legal Name");
    expect(sent).toContain("Email: nova@example.test");
    expect(sent).toContain("https://t.me/nova_star");

    // Telegram is optional, and a malformed username is refused.
    await expect(submitCreatorApplication({ fullName: "No Telegram", email: "plain@example.test", desiredCreatorName: "Plain", desiredHandle: "plain-one", socials: { x: "@plain" } }, meta)).resolves.toBeTruthy();
    await expect(submitCreatorApplication({ fullName: "Bad Telegram", email: "bad@example.test", desiredCreatorName: "Bad", desiredHandle: "bad-one", socials: { x: "@bad" }, telegram: "not a name!" }, meta)).rejects.toMatchObject({ code: "validation", field: "telegram" });
  });

  it("stays silent when the bot is not configured", async () => {
    const a = await apply();
    vi.stubEnv("TELEGRAM_BOT_TOKEN", undefined);
    _resetEnvCache();
    await notifyOwnersOfApplication(a.id, api);
    expect(calls).toHaveLength(0);
    expect(await handleTelegramUpdate(SECRET, press("reject", a.id), api)).toBe(404);
    expect(await appStatus(a.id)).toBe("pending");
  });
});

describe("telegram webhook: denials", () => {
  it("rejects a missing or wrong secret before doing anything", async () => {
    const a = await apply();
    expect(await handleTelegramUpdate(null, press("approve", a.id), api)).toBe(401);
    expect(await handleTelegramUpdate("wrong-secret", press("approve", a.id), api)).toBe(401);
    expect(await appStatus(a.id)).toBe("pending");
    expect(calls).toHaveLength(0);
  });

  it("refuses a chat id that is not an owner's, and audits it", async () => {
    const a = await apply();
    expect(await handleTelegramUpdate(SECRET, press("approve", a.id, STRANGER_CHAT), api)).toBe(200);
    // An owner's id pressed from another chat (a group) is refused too.
    expect(await handleTelegramUpdate(SECRET, press("block", a.id, OWNER_CHAT, -100123), api)).toBe(200);
    expect(await appStatus(a.id)).toBe("pending");
    expect(await count(`app.audit_log where action = 'telegram.denied'`)).toBe(2);
    expect(await count(`app.invitations where email = 'nova@example.test'`)).toBe(0);
    expect(calls.every((c) => c.method === "answerCallbackQuery")).toBe(true);
  });

  it("ignores malformed button data", async () => {
    const a = await apply();
    expect(await handleTelegramUpdate(SECRET, press("delete", a.id), api)).toBe(200);
    expect(await handleTelegramUpdate(SECRET, press("approve", "1; drop table app.users"), api)).toBe(200);
    expect(await appStatus(a.id)).toBe("pending");
  });

  it("rate-limits a chat", async () => {
    const a = await apply();
    for (let i = 0; i < 60; i++) await handleTelegramUpdate(SECRET, press("nope", a.id), api);
    expect(await handleTelegramUpdate(SECRET, press("reject", a.id), api)).toBe(200);
    expect(await appStatus(a.id)).toBe("pending");
  });
});

describe("telegram webhook: owner decisions", () => {
  it("approve issues the email-locked invite by email, once; a replayed press changes nothing", async () => {
    const a = await apply();
    expect(await handleTelegramUpdate(SECRET, press("approve", a.id), api)).toBe(200);
    expect(await appStatus(a.id)).toBe("approved");
    expect(await count(`app.invitations where email = 'nova@example.test' and intended_role = 'creator'`)).toBe(1);
    expect(await count(`app.email_outbox where template = 'invitation' and to_email = 'nova@example.test'`)).toBe(1);
    // Approval alone never creates an account.
    expect(await count(`app.users where email = 'nova@example.test'`)).toBe(0);
    // The invite link is never sent to Telegram.
    expect(JSON.stringify(calls)).not.toContain("/invite/");
    expect(calls.some((c) => c.method === "editMessageText" && String(c.body.text).includes("Approved"))).toBe(true);

    calls = [];
    expect(await handleTelegramUpdate(SECRET, press("approve", a.id), api)).toBe(200);
    expect(await handleTelegramUpdate(SECRET, press("block", a.id), api)).toBe(200);
    expect(await appStatus(a.id)).toBe("approved");
    expect(await count(`app.invitations where email = 'nova@example.test'`)).toBe(1);
    expect(await count(`app.creator_application_blocks`)).toBe(0);
    expect(calls.some((c) => c.method === "editMessageText" && String(c.body.text).includes("Already decided"))).toBe(true);

    const trail = await system((q) => q.query<{ action: string; metadata: { source: string; chatId: number; outcome: string } }>(`select action, metadata from app.audit_log where action like 'telegram.application_%' order by at`));
    expect(trail.map((t) => [t.action, t.metadata.outcome])).toEqual([
      ["telegram.application_approve", "ok"],
      ["telegram.application_approve", "conflict"],
      ["telegram.application_block", "conflict"],
    ]);
    expect(trail[0].metadata).toMatchObject({ source: "telegram", chatId: OWNER_CHAT });
  });

  it("does not approve from Telegram when email sending is off (the invite could not reach the applicant)", async () => {
    const a = await apply();
    vi.stubEnv("EMAIL_TRANSPORT", "disabled");
    _resetEnvCache();
    expect(await handleTelegramUpdate(SECRET, press("approve", a.id), api)).toBe(200);
    expect(await appStatus(a.id)).toBe("pending");
    expect(await count(`app.invitations where email = 'nova@example.test'`)).toBe(0);
  });

  it("reject marks the application rejected", async () => {
    const a = await apply();
    expect(await handleTelegramUpdate(SECRET, press("reject", a.id), api)).toBe(200);
    expect(await appStatus(a.id)).toBe("rejected");
    expect(await count(`app.invitations where email = 'nova@example.test'`)).toBe(0);
  });

  it("block rejects and stops that email from applying again", async () => {
    const a = await apply();
    expect(await handleTelegramUpdate(SECRET, press("block", a.id), api)).toBe(200);
    expect(await appStatus(a.id)).toBe("rejected");
    await expect(apply("NOVA@example.test", "nova-two")).rejects.toMatchObject({ code: "forbidden", field: "email" });
    await expect(apply("someone.else@example.test", "nova-two")).resolves.toBeTruthy();
  });

  it("replies to /start with the sender's chat id and nothing else", async () => {
    expect(await handleTelegramUpdate(SECRET, { update_id: 2, message: { chat: { id: STRANGER_CHAT, type: "private" }, text: "/start" } }, api)).toBe(200);
    expect(calls).toHaveLength(1);
    expect(calls[0].body).toMatchObject({ chat_id: STRANGER_CHAT });
  });
});

describe("block: app-layer and RLS denials", () => {
  it("only an AAL2 owner can block or touch the block list", async () => {
    const a = await apply();
    await expect(blockCreatorApplication(await viewer(s.memberId), { id: a.id })).rejects.toMatchObject({ code: "forbidden" });
    await expect(blockCreatorApplication({ ...(await viewer(s.ownerId)), aal: 1 }, { id: a.id })).rejects.toMatchObject({ code: "forbidden" });
    const insert = `insert into app.creator_application_blocks (email) values ('x@example.test')`;
    expect(await rlsError(s.memberId, insert)).toBe("42501");
    expect(await rlsError(s.ownerId, insert, [], 1)).toBe("42501");
    expect(await rlsError(s.ownerId, insert, [], 2)).toBeNull();
    const seen = await asViewer(s.memberId, (q) => q.query(`select 1 from app.creator_application_blocks`));
    expect(seen).toHaveLength(0);
    expect(await appStatus(a.id)).toBe("pending");
  });
});

describe("closing Telegram messages after a decision", () => {
  it("a decision on the site edits every announced message and removes its buttons", async () => {
    const a = await apply();
    await notifyOwnersOfApplication(a.id, api);
    await closeApplicationMessages(a.id, api);
    expect(calls.filter((c) => c.method === "editMessageText")).toHaveLength(0); // still pending: nothing to close

    await decideCreatorApplication(await viewer(s.jadeUserId), { id: a.id, decision: "rejected" }, meta);
    await closeApplicationMessages(a.id, api);
    const edits = calls.filter((c) => c.method === "editMessageText");
    expect(edits.map((e) => [e.body.chat_id, e.body.message_id])).toEqual([[OWNER_CHAT, 1], [444555666, 2]]);
    expect(String(edits[0].body.text)).toContain("Rejected on the dashboard");
    expect(edits[0].body.reply_markup).toBeUndefined();
  });

  it("a press by one owner also closes the other owner's message", async () => {
    const a = await apply();
    await notifyOwnersOfApplication(a.id, api);
    const update = press("reject", a.id);
    update.callback_query.message.message_id = 1;
    expect(await handleTelegramUpdate(SECRET, update, api)).toBe(200);
    const edits = calls.filter((c) => c.method === "editMessageText");
    expect(edits.map((e) => [e.body.chat_id, e.body.message_id])).toEqual([[OWNER_CHAT, 1], [444555666, 2]]);
  });
});
