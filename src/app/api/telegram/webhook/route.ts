import { handleTelegramUpdate } from "@/server/services/telegram";

export const dynamic = "force-dynamic";

/**
 * Telegram owner-bot webhook (decision A31, docs/telegram.md). All checks
 * (secret header, owner chat allow-list, rate limit, audit) live in the service.
 * Local testing without a public URL: `pnpm telegram:poll`.
 */
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const status = await handleTelegramUpdate(req.headers.get("x-telegram-bot-api-secret-token"), body);
  return new Response(status === 200 ? "ok" : "Not found", { status });
}
