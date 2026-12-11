# Telegram owner bot

When someone applies to be a creator you get:

1. an **email** (to every active owner account),
2. the application in the **dashboard** at `/admin/onboarding`,
3. a **Telegram message** with three buttons: **Approve**, **Reject**, **Block**.

What the buttons do:

| Button | Result |
|---|---|
| Approve | Same as the dashboard: the applicant's email is allow-listed and a private, single-use invite link is **emailed to them**. The link is never shown in Telegram. If email sending is off on the server, Telegram tells you to approve on the dashboard instead. |
| Reject | The application is marked rejected. |
| Block | Rejected, and that email address can never apply again. |

After a press the message is edited to show the outcome and the buttons disappear. The same happens on every owner's copy, and when the application is decided on the site instead (messages sent before 2026-12-11 are not tracked and keep their buttons). A button only ever works once; pressing an old one says "Already decided".

The Telegram message shows the creator name, the wanted @username, the applicant's real name, email and Telegram username (if they filled it in), their social links and their pitch. Remember these sit in Telegram's chat history.

Security model (decision A31 in `docs/DECISIONS.md`): the buttons work without your two-step sign-in code. To make up for that, the server only accepts a press that (a) carries a secret only Telegram and the server know, and (b) comes from your own numeric Telegram id, in your private chat with the bot. Every press is written to the audit log. **Turn on Telegram's own Two-Step Verification** (Telegram → Settings → Privacy and Security → Two-Step Verification): whoever controls your Telegram account can approve creators.

## Setup (about 5 minutes)

### 1. Create the bot
1. In Telegram, open a chat with **@BotFather** (blue tick).
2. Send `/newbot`. Give it a name (for example "DivaFans Owner") and a username ending in `bot`.
3. BotFather replies with a **token** that looks like `123456789:AAH...`. This is a password. Don't post it anywhere and don't paste it into a chat with an AI assistant.

### 2. Put three values in `.env.local`
Open `.env.local` in the project folder and add:

```
TELEGRAM_BOT_TOKEN=<the token from BotFather>
TELEGRAM_WEBHOOK_SECRET=<any random 32+ letters and digits>
TELEGRAM_OWNER_CHAT_IDS=<filled in at step 3>
```

For the secret, this prints a good random one:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### 3. Find your chat id
You can't know your id before the bot is running, so put a placeholder first: `TELEGRAM_OWNER_CHAT_IDS=1`. Then:

1. Start the site (`pnpm dev`) and, in a second terminal, the local forwarder: `pnpm telegram:poll`.
2. In Telegram, open your new bot and press **Start**.
3. The bot answers "Your chat id is 123456789".
4. Put that number in `TELEGRAM_OWNER_CHAT_IDS`. For two owners, each presses Start and you list both: `TELEGRAM_OWNER_CHAT_IDS=123456789,987654321`.
5. Restart `pnpm dev`.

Each owner must have pressed **Start** once, otherwise Telegram does not let the bot message them.

### 4. Try it locally
With `pnpm dev` and `pnpm telegram:poll` both running, submit a test application at `/signup` (Creator tab). The Telegram message arrives within a few seconds; press a button and check `/admin/onboarding`.

Why the forwarder: Telegram delivers button presses to a public `https://` address, which your computer doesn't have. `pnpm telegram:poll` fetches them from Telegram and hands them to the local site, so no tunnel is needed. It is for local use only.

## Production (needs the owner's go-ahead)

Nothing here is switched on in production yet. When approved:

1. Add the same three variables to the server's environment on the VPS and restart the app. Use a **separate bot** for production so local testing can't interfere.
2. Tell Telegram where to send presses (run once, on the server, so the token never leaves it):

   ```bash
   curl -s "https://api.telegram.org/bot$TELEGRAM_BOT_TOKEN/setWebhook" \
     -d "url=https://<your-domain>/api/telegram/webhook" \
     -d "secret_token=$TELEGRAM_WEBHOOK_SECRET" \
     -d 'allowed_updates=["message","callback_query"]'
   ```
3. Don't run `pnpm telegram:poll` against the production bot: Telegram allows a webhook or polling, not both.

To switch the bot off, remove any of the three variables and restart: the webhook then answers 404 and no messages are sent.

## Limits to know about
- If Telegram is unreachable when an application arrives, the Telegram message is not retried. The email and the dashboard still show it.
- All Telegram decisions are recorded under the first owner account; the audit row carries the Telegram chat id, which tells the owners apart.
- There is no "unblock" button yet. A blocked email is a row in `app.creator_application_blocks`.

## For developers
- Service: `src/server/services/telegram.ts`. Route: `src/app/api/telegram/webhook/route.ts`. Tests: `tests/server/telegram.test.ts`.
- A fuller Telegram app later can reuse `handleTelegramUpdate` (it already separates authentication from the action) and the `TelegramApi` function type.
