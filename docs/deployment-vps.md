# Self-hosted deployment: Ubuntu VPS + Docker + Traefik

This replaces Vercel (app hosting) and Supabase (Postgres) with one VPS running:

| Container | Image | Replaces | Notes |
|---|---|---|---|
| `app` | `divafans-app` (repo `Dockerfile`) | Vercel | `next start` on :3000, reached only through Traefik |
| `migrate` | `divafans-app` | `supabase db push` | Runs `pnpm db:migrate` once before `app` and `cron` start |
| `cron` | `divafans-app` | (nothing was scheduled) | `deploy/cron.sh`: `email:drain` and `blasts:run` every minute, `security:run` every 15 min, `maintenance` daily |
| `db` | `postgres:17` | Supabase Postgres | No host port. App connects as non-superuser `divafans` |
| `backup` | `postgres:17` | Supabase backups | Daily `pg_dump` to `deploy/backups/`, keeps 14 days |

**Decision (2026-11-29): start fresh.** There were no real users, and the Supabase project wasn't accessible, so no data is copied. The whole schema comes from `supabase/migrations/*.sql`; the folder name is historical. The owner is created again with `owner:create`.

Nothing in the app depends on Vercel or Supabase. Auth is the app's own (`AUTH_PROVIDER=own`), the database is plain `pg`, and the migrations already treat Supabase's roles as optional. The only Vercel-specific behaviour was defaults (`TRUSTED_PROXY=vercel`, `APP_URL` from `VERCEL_PROJECT_PRODUCTION_URL`, and the `divafans.io` → `www` redirect), and compose now sets all three explicitly.

Deployment needs owner approval (CLAUDE.md).

## 1. What was verified locally (not on the VPS)
- `docker compose build` builds the image without a database.
- On an empty database, `docker compose up -d` applies all migrations as the non-superuser role. All 90 `app` tables have RLS. `app` passes the production env check and reports healthy, and `/` sends HSTS plus a per-request CSP nonce. All four cron jobs ran, and the first backup was written.
- `owner:create` in a container creates the owner. A second run is refused with "Nothing was changed".
- Not verified: the real Traefik, real TLS issuance and a browser sign-in with MFA. Check these after go-live (§5).

## 2. Read your existing Traefik configuration
`deploy/.env` needs four values from the running Traefik:

```bash
docker inspect traefik-traefik-1 --format '{{json .Args}}' | tr ',' '\n'      # entrypoints, certresolver, providers
docker inspect traefik-traefik-1 --format '{{.HostConfig.NetworkMode}} {{json .NetworkSettings.Networks}}'
```
- **Entrypoints:** look for `--entrypoints.<name>.address=:443` and `:80`. These give `TRAEFIK_HTTPS_ENTRYPOINT` and `TRAEFIK_HTTP_ENTRYPOINT`.
- **Cert resolver:** look for `--certificatesresolvers.<name>.acme...`. That gives `TRAEFIK_CERTRESOLVER`.
- **Provider:** the labels only work if `--providers.docker=true`. If `--providers.docker.exposedbydefault=false` is set, that's fine, because the app sets `traefik.enable=true`.
- **Network:**
  - If NetworkMode is a named network (for example `traefik_default`), use that as `TRAEFIK_NETWORK`.
  - If it is `host` (likely, since `docker ps` shows no published ports), create a network with `docker network create divafans-edge` and use `TRAEFIK_NETWORK=divafans-edge`. Traefik in host mode can reach containers on any bridge network.

Also check whether the domain's DNS is proxied by Cloudflare (orange cloud). If it is, set `TRUSTED_PROXY=cloudflare` and firewall ports 80/443 to Cloudflare's IP ranges. Otherwise keep `hops:1`: Traefik appends the real client IP to `X-Forwarded-For`, and the app reads the last entry.

## 3. Install and start
```bash
git clone <repo> /opt/divafans && cd /opt/divafans/deploy
cp .env.example .env            # DOMAIN, APEX_DOMAIN, Traefik values, TRUSTED_PROXY
cp app.env.example app.env      # APP_SECRET, email settings; feature flags stay off
openssl rand -hex 32            # run three times: POSTGRES_SUPERUSER_PASSWORD and APP_DB_PASSWORD (in .env), APP_SECRET (in app.env)
chmod 600 .env app.env
docker compose build
docker compose up -d
docker compose ps               # app healthy, cron and backup up, migrate exited 0
```
- **`APP_SECRET`** is new. Keep it stable from now on: changing it later invalidates every enrolled authenticator and every signed media URL.
- **Email.** `EMAIL_TRANSPORT=disabled` works; the owner then shares invitation links by hand. With `smtp`, check that the VPS provider allows outbound 465/587. `resend` uses HTTPS and isn't affected; it needs SPF and DKIM on the sending domain.

## 4. Create the owner and point DNS
1. **Create the two owners**, once each: `OWNER_001` (Jade) and `OWNER_002` (Kael Veyre). Each slot has a reserved account id, and only those ids may hold the owner role. After the second one, both are registered with the 50/50 split. The password is read without echoing, so it stays out of the shell history and `ps`:
   ```bash
   read -rp "Slot (OWNER_001 or OWNER_002): " OWNER_SLOT; read -rp "Owner email: " OWNER_EMAIL; read -rsp "Owner password: " OWNER_PASSWORD; echo
   export OWNER_SLOT OWNER_EMAIL OWNER_PASSWORD
   docker compose run --rm -e OWNER_SLOT -e OWNER_EMAIL -e OWNER_PASSWORD app pnpm -s owner:create
   unset OWNER_PASSWORD
   ```
   Re-running a slot changes nothing. Only these two accounts can open the CRM (`CRM_HOST`).
2. **Point DNS** at the VPS: A/AAAA for `www` and the apex. Then remove both domains from the Vercel project, so Vercel stops answering and issuing certificates for them. With an HTTP-01 resolver, Traefik gets the Let's Encrypt certificate once DNS resolves to the VPS.
3. **First sign-in.** The owner is confined to mandatory TOTP enrolment. Store the recovery codes offline.

## 5. Check after go-live
```bash
curl -sI https://www.divafans.io | grep -iE '^HTTP|strict-transport|content-security'
curl -s  https://www.divafans.io/api/health                     # {"status":"ok"}
curl -sI https://divafans.io/some/path | grep -i '^location'     # → https://www.divafans.io/some/path
curl -sI http://www.divafans.io | grep -i '^location'            # → https://
docker compose logs --tail=50 app cron
```
- After the owner signs in, open `/admin/security`. The sign-in event should show **your real public IP**, not a 172.x Docker address. A Docker address means `TRUSTED_PROXY` is wrong for your Traefik setup.
- Send an invitation and confirm the email arrives (if email is enabled).

## 6. Day-to-day operations
| Task | Command (in `/opt/divafans/deploy`) |
|---|---|
| Deploy a new commit | `git pull && docker compose build && docker compose up -d`. Migrations run first, and `app` restarts only if they succeed. |
| Logs | `docker compose logs -f app` (redacted JSON lines) |
| One-off scripts | `docker compose run --rm app pnpm -s <script>` (`member:create`, `password:set`, `env:check`, …) |
| psql (superuser) | `docker compose exec db psql -U postgres -d divafans` |
| Backups | `deploy/backups/divafans-YYYY-MM-DD.dump`. **Copy them off the VPS** (rsync, restic or object storage): a backup on the same disk doesn't survive losing the server. Choosing a storage service needs approval if it costs money. |
| Restore drill | `docker run --rm -v $PWD/backups:/b postgres:17 pg_restore --list /b/<file>.dump`, then restore into a scratch database as in `docs/runbook.md` |
| Never | `pnpm db:seed` (it drops schema `app`; it refuses `NODE_ENV=production`, which the image sets) |
| Never | `docker compose down -v` in production. `-v` deletes the database volume. |

## 7. Rollback
Before DNS moves, nothing has changed for visitors. After DNS moves, rolling back means pointing DNS back at Vercel. The old Vercel deployment still needs its own database for that, so in practice the VPS is the only live stack from here on.
