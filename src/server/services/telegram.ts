import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { brand } from "@/config/brand";
import { bucketKey } from "@/server/auth/crypto";
import type { Viewer } from "@/server/auth/permissions";
import { system } from "@/server/db";
import { deliverPending, emailEnabled } from "@/server/email/outbox";
import { appUrl, env } from "@/server/env";
import { crmHref } from "@/server/net/host";
import { isAppError } from "@/server/errors";
import { log } from "@/server/log";
import { audit } from "./audit";
import { approveCreatorApplicationAndInvite, blockCreatorApplication, decideCreatorApplication, type SubmittedSocialProfile } from "./creatorApplications";
import { hit, LIMITS } from "./rateLimit";

/**
 * Telegram owner bot (decision A31, docs/telegram.md).
 *
 * The owner hears about a new creator application in Telegram and can press
 * Approve / Reject / Block there. A button press has no signed-in session, so
 * this is an owner-approved, narrow exception to "owner powers need AAL2":
 *  - the webhook must carry the secret only Telegram and this server know;
 *  - the press must come from an allow-listed owner chat id, in a private chat;
 *  - only these three decisions on a PENDING application are possible, through
 *    the same service functions the dashboard uses (so RLS still applies, and
 *    the pending -> decided transition makes every button single-use);
 *  - every press, allowed or denied, is audited with source "telegram".
 * Nothing here can create an account: approval still only issues the
 * email-locked, single-use creator invitation.
 */

export type TelegramApi = (method: string, body: Record<string, unknown>) => Promise<unknown>;

function config() {
  const e = env();
  if (!e.TELEGRAM_BOT_TOKEN || !e.TELEGRAM_WEBHOOK_SECRET || !e.TELEGRAM_OWNER_CHAT_IDS) return null;
  return { token: e.TELEGRAM_BOT_TOKEN, secret: e.TELEGRAM_WEBHOOK_SECRET, chats: e.TELEGRAM_OWNER_CHAT_IDS.split(",").map((c) => Number(c.trim())) };
}

/** Bot API call. Errors carry the method and status only: the URL holds the token and is never logged. */
const callTelegram: TelegramApi = async (method, body) => {
  const r = await fetch(`https://api.telegram.org/bot${config()!.token}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  }).catch((e: Error) => {
    throw new Error(`telegram ${method} network error: ${e.name}`);
  });
  if (!r.ok) throw new Error(`telegram ${method} ${r.status}`);
  return ((await r.json()) as { result?: unknown }).result;
};

/** Telegram being down must never fail the request: email and the dashboard still carry the application. */
const quietly = (api: TelegramApi, method: string, body: Record<string, unknown>) =>
  api(method, body).catch((e: Error) => log("warn", "telegram.call_failed", { method, reason: e.message }));

const sha = (s: string) => createHash("sha256").update(s).digest();

/**
 * Message the owner chat(s) about a pending application: creator name, wanted
 * handle, the applicant's name, email and Telegram (if given), social links and
 * pitch. The owner chose to include the contact details (A31, 2026-12-11).
 */
type SentMessage = { chat_id: number; message_id: number };
type ApplicationRow = { status: string; desired_creator_name: string; desired_handle: string; full_name: string; email: string; telegram: string | null; social_profiles: SubmittedSocialProfile[]; bio_pitch: string | null; telegram_messages: SentMessage[] };

const loadApplication = (id: string) =>
  system((q) =>
    q.one<ApplicationRow>(
      `select status, desired_creator_name, desired_handle::text as desired_handle, full_name, email::text as email, telegram, social_profiles, bio_pitch, telegram_messages
         from app.creator_applications where id = $1`,
      [id],
    ),
  );

const applicationText = (a: ApplicationRow) =>
  [
    `New creator application · ${brand.name}`,
    `${a.desired_creator_name} (@${a.desired_handle})`,
    "",
    `Name: ${a.full_name}`,
    `Email: ${a.email}`,
    ...(a.telegram ? [`Telegram: @${a.telegram} (https://t.me/${a.telegram})`] : []),
    "",
    ...a.social_profiles.map((s) => `${s.platform}: ${s.url}`),
    ...(a.bio_pitch ? ["", a.bio_pitch.slice(0, 600)] : []),
    "",
    "Before approving: open the linked profiles. Adult content is not allowed (Content Policy).",
  ].join("\n");

/**
 * Once an application is decided (on the site, or by one owner in Telegram),
 * show the outcome on every Telegram message that announced it and drop the buttons.
 * Messages sent before message ids were stored are not known and stay as they are.
 */
export async function closeApplicationMessages(applicationId: string, api: TelegramApi = callTelegram, opts: { result?: string; skip?: SentMessage } = {}): Promise<void> {
  if (!config()) return;
  const a = await loadApplication(applicationId);
  if (!a || a.status === "pending") return;
  const result = opts.result ?? (a.status === "approved" ? "✅ Approved on the dashboard." : "❌ Rejected on the dashboard.");
  for (const m of a.telegram_messages) {
    if (opts.skip && m.chat_id === opts.skip.chat_id && m.message_id === opts.skip.message_id) continue;
    // No reply_markup: the buttons disappear with the edit.
    await quietly(api, "editMessageText", { ...m, text: `${applicationText(a)}\n\n${result}`, link_preview_options: { is_disabled: true } });
  }
}

export async function notifyOwnersOfApplication(applicationId: string, api: TelegramApi = callTelegram): Promise<void> {
  const cfg = config();
  if (!cfg) return;
  const a = await loadApplication(applicationId);
  if (!a || a.status !== "pending") return;
  const text = applicationText(a);
  // The CRM is where the owners decide applications; locally it is /crm on the app itself.
  const crm = crmHref();
  const dashboard = `${crm.startsWith("/") ? appUrl() + crm : crm}/pipeline#applications`;
  const keyboard = [
    [
      { text: "✅ Approve", callback_data: `approve:${applicationId}` },
      { text: "❌ Reject", callback_data: `reject:${applicationId}` },
      { text: "🚫 Block", callback_data: `block:${applicationId}` },
    ],
    // Telegram refuses non-https button links (local dev).
    ...(dashboard.startsWith("https://") ? [[{ text: "Open dashboard", url: dashboard }]] : []),
  ];
  // shortcut: no retry if Telegram is down (the email and dashboard still notify); add an outbox if this proves lossy.
  const sent: SentMessage[] = [];
  for (const chat_id of cfg.chats) {
    const r = (await quietly(api, "sendMessage", { chat_id, text, reply_markup: { inline_keyboard: keyboard }, link_preview_options: { is_disabled: true } })) as { message_id?: number } | undefined;
    if (typeof r?.message_id === "number") sent.push({ chat_id, message_id: r.message_id });
  }
  if (sent.length) await system((q) => q.query(`update app.creator_applications set telegram_messages = $2::jsonb where id = $1`, [applicationId, JSON.stringify(sent)]));
}

const updateSchema = z.object({
  message: z.object({ chat: z.object({ id: z.number(), type: z.string() }), text: z.string().optional() }).optional(),
  callback_query: z
    .object({
      id: z.string(),
      from: z.object({ id: z.number() }),
      data: z.string().max(64).optional(),
      message: z.object({ message_id: z.number(), chat: z.object({ id: z.number() }), text: z.string().optional() }).optional(),
    })
    .optional(),
});

const ACTION_RE = /^(approve|reject|block):([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;

/**
 * The owner account a Telegram decision is made as. This is the one place the
 * A31 exception lives: an allow-listed chat is treated as an AAL2 owner session
 * for the three application decisions only.
 * shortcut: every allow-listed chat acts as the first active owner (the chat id is in the audit row); map chat -> owner account if per-owner attribution is needed.
 */
async function telegramOwner(): Promise<Viewer | null> {
  const o = await system((q) =>
    q.one<{ id: string; alias: string; email: string }>(
      `select id, alias::text as alias, email::text as email from app.users where role = 'owner' and status = 'active' order by created_at asc limit 1`,
    ),
  );
  return o ? { ...o, role: "owner", status: "active", aal: 2, mfa: "verified", emailVerified: true } : null;
}

/**
 * Handle one webhook update. Returns the HTTP status for the route.
 * 404: bot not configured. 401: wrong secret. 200: handled (including denials,
 * so Telegram does not retry them).
 */
export async function handleTelegramUpdate(secretHeader: string | null, body: unknown, api: TelegramApi = callTelegram): Promise<200 | 401 | 404> {
  const cfg = config();
  if (!cfg) return 404;
  if (!secretHeader || !timingSafeEqual(sha(secretHeader), sha(cfg.secret))) return 401;
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) return 200;
  const { message, callback_query: cb } = parsed.data;

  const actor = cb?.from.id ?? message?.chat.id;
  if (actor === undefined) return 200;
  const actorRef = bucketKey("telegram", String(actor));
  try {
    await hit(`telegram:${actorRef}`, LIMITS.telegramChat);
  } catch (e) {
    if (!isAppError(e)) throw e;
    if (cb) await quietly(api, "answerCallbackQuery", { callback_query_id: cb.id, text: "Too many actions. Try again later.", show_alert: true });
    return 200;
  }

  // Setup helper: anyone who writes /start gets their own chat id back (it is theirs, not a secret).
  if (message) {
    if (message.chat.type === "private" && message.text?.startsWith("/start")) {
      await quietly(api, "sendMessage", { chat_id: message.chat.id, text: `Your chat id is ${message.chat.id}. Only owner chat ids listed on the server can use this bot.` });
    }
    return 200;
  }
  if (!cb) return 200;

  const answer = (text: string, alert = true) => quietly(api, "answerCallbackQuery", { callback_query_id: cb.id, text, show_alert: alert });

  // The press must come from an allow-listed owner, in their own private chat with the bot.
  if (!cfg.chats.includes(cb.from.id) || cb.message?.chat.id !== cb.from.id) {
    await system((q) => audit(q, { actorId: null, action: "telegram.denied", metadata: { source: "telegram", chatRef: actorRef } }));
    await answer("Not authorised.");
    return 200;
  }
  const m = ACTION_RE.exec(cb.data ?? "");
  if (!m) {
    await answer("Unknown action.");
    return 200;
  }
  const action = m[1] as "approve" | "reject" | "block";
  const id = m[2];
  const owner = await telegramOwner();
  if (!owner) {
    await answer("No active owner account.");
    return 200;
  }

  let outcome = "ok";
  let result: string;
  try {
    if (action === "approve") {
      // The one-time invite link goes to the applicant by email and never through Telegram.
      if (!emailEnabled()) {
        await answer("Email sending is off on the server, so the invite can't be sent. Approve this one on the dashboard.");
        return 200;
      }
      await approveCreatorApplicationAndInvite(owner, { id, note: "Approved via Telegram", sendEmail: true });
      await deliverPending().catch(() => {});
      result = "✅ Approved. The private invite was emailed to the applicant.";
    } else if (action === "reject") {
      await decideCreatorApplication(owner, { id, decision: "rejected", note: "Rejected via Telegram" });
      result = "❌ Rejected.";
    } else {
      await blockCreatorApplication(owner, { id, note: "Blocked via Telegram" });
      result = "🚫 Rejected, and this email can no longer apply.";
    }
  } catch (e) {
    if (!isAppError(e)) throw e;
    outcome = e.code;
    result = e.code === "conflict" ? "ℹ️ Already decided (here or on the dashboard)." : `⚠️ ${e.message}`;
  }

  await system((q) =>
    audit(q, {
      actorId: owner.id,
      action: `telegram.application_${action}`,
      targetType: "creator_application",
      targetId: id,
      metadata: { source: "telegram", chatId: cb.from.id, outcome },
    }),
  );
  // No reply_markup: the buttons disappear with the edit.
  await quietly(api, "editMessageText", {
    chat_id: cb.message.chat.id,
    message_id: cb.message.message_id,
    text: `${cb.message.text ?? "Creator application"}\n\n${result}`,
    link_preview_options: { is_disabled: true },
  });
  // The other owner's copy of the message gets the same outcome.
  await closeApplicationMessages(id, api, { result, skip: { chat_id: cb.message.chat.id, message_id: cb.message.message_id } });
  await answer(result, false);
  return 200;
}
