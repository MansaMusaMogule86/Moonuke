/**
 * LOCAL DEV ONLY: Telegram can't reach localhost, so this asks Telegram for new
 * updates (long polling) and forwards each to the local webhook route with the
 * secret header, exactly as Telegram would in production.
 *   pnpm telegram:poll        (with `pnpm dev` running)
 * Don't run it against a bot that has a production webhook set: Telegram
 * allows either a webhook or polling, not both.
 */
const { TELEGRAM_BOT_TOKEN: token, TELEGRAM_WEBHOOK_SECRET: secret, APP_URL = "http://localhost:3000" } = process.env;
if (!token || !secret) {
  console.error("Set TELEGRAM_BOT_TOKEN and TELEGRAM_WEBHOOK_SECRET in .env.local first.");
  process.exit(1);
}
const target = `${APP_URL.replace(/\/$/, "")}/api/telegram/webhook`;
console.log(`Forwarding Telegram updates to ${target} (Ctrl+C to stop)`);

let offset = 0;
for (;;) {
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/getUpdates?timeout=25&offset=${offset}`);
    const data = await r.json();
    if (!data.ok) throw new Error(`getUpdates ${r.status}: ${data.description}`);
    for (const update of data.result) {
      offset = update.update_id + 1;
      const res = await fetch(target, { method: "POST", headers: { "Content-Type": "application/json", "X-Telegram-Bot-Api-Secret-Token": secret }, body: JSON.stringify(update) });
      console.log(`update ${update.update_id} -> ${res.status}`);
    }
  } catch (e) {
    console.error(e.message);
    await new Promise((r) => setTimeout(r, 3000));
  }
}
