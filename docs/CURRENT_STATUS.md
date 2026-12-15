# Current status

**Branch:** `feat/auth-onboarding-audit-redesign` (base `claude/cool-noether-uvf5h7`). **Deployed:** no. **Payments active:** no.

**Brand:** **DivaFans** (gold DF logo, black, gold and pink design system). See `docs/design-system.md` and `docs/deployment.md` §7.

## Completed phases

| Phase | What | Commits |
|---|---|---|
| 1 | Identity, design system, homepage, responsive navigation | `3aa531d` |
| 2 | Invitation-only access, RLS schema, owner console, discovery, profiles, locked/PPV UI, signed media | `3602779`, `59d4436` |
| 3 | Brand centralisation and validated env; IP handling and CSP | `08edf4b` |
| 3 | Email and password recovery | `384159e` |
| 3 | Owner MFA and sessions | `675604b` |
| 3 | Blocking, reporting, moderation | `a548d22` |
| 3 | Creator verification | `a57bf0d` |
| 3 | Stale-UI fix | `123475a` |
| 3 | CI workflow, now disabled | `b5df861` |
| 3 | Docs | `5a6dfcd`, `de3e0a7` |
| 4 | Pause CI, add `pnpm verify` | `67629dd` |
| 4 | Onboarding server: cases, proposals, socials, AI assistant | `be7b342` |
| 4 | Onboarding UI and e2e tests | `0513865` |
| 4 | Studio fix, full verify passing | `43faf7f` |
| 4 | Profile imports: parser, service, migration, RLS, server tests | `1abb412` |
| 4 | Profile imports UI (studio, owner case page) | `aa94a7f` |
| 4 | Profile imports e2e and docs | `fd93768`, `738d683` |
| 5a | Studio posts: drafts, scheduling, publishing (server, RLS, tests) | `9698c20` |
| 5a | Posts UI and e2e | `81433c9`, `88fe9b7` |
| 5b | Studio tiers (server, RLS, tests) | `65181ac` |
| 5b | Tiers UI and e2e | `a552160` |
| 5 | Docs | `54bfd9e` |
| 5c | Studio analytics (aggregates only) and docs | `f296276`, `6e7a72b` |
| H | Hardening: schema lint | `487d667` |
| H | Hardening: 404/error pages, health, redacted logs | `32d8962`, `71bc38e` |
| H | Hardening: maintenance job | `851378f`, `63cac29` |
| H | Hardening: backup drill and dependency audit in verify | `b08825e` |
| H | Hardening: docs and runbook | `3abcf98` |
| 6 | Fan app server: vault, purchases, memberships, notifications (RLS, tests) | `2043552` |
| 6 | Fan app UI and e2e | `d35abcf` |
| 6 | Docs | `07e2002` |
| 7a | Messaging server: permissions, risk rules, moderation (RLS, tests) | `2cfa7eb` |
| 7a | Messaging UI, house review, e2e | `2076024` |
| 7a | Docs | `237e6cc` |
| 7b/7c | Blasts and appeals server (RLS, worker, tests) | `6f698aa` |
| 7b/7c | Blasts and appeals UI and e2e | `3584a0b` |
| 7b/7c | Docs | `cb942bc` |
| 8 | Worker hardening, indexes, security regression suite | `1a2bf42` |
| 8 | Payments, uploads and auth seam (disabled behind flags) | `b8b0d94` |
| 8 | CI workflow updated (still disabled); loading.tsx reverted | `147045c`, `8f6a0d5` |
| 8 | Blast worker daily-cap ordering and DB-clock fix | `2334756` |
| 8 | Safety and compliance server: takedowns, review gate, participants, safeguarding | `ab47a0b` |
| 8 | Safety and compliance UI and e2e | `96dd1d2` |
| 9 | Creator statements of reasons and appeals (server, UI, e2e) | `ac961f7`, `be5805b` |
| 10 | Age assurance and regional rules, switched off | see git log |
| 11 | Restricted moderator role, switched off | see git log |

What Phase 4 delivered:
- White-glove cases and the pipeline board.
- Profile proposals that need the creator's consent.
- Social connections verified by proof code.
- The AI profile assistant: local template, with Claude as an opt-in.
- Verified socials on profiles.
- Profile imports: paste text or upload a `.txt`/`.json` export. It's parsed locally into name, tagline, bio and links, always filed as a proposal, duplicate-proof, and the raw text is never stored.

What Phase 5 has delivered so far (the creator studio; details in `docs/phase-5-architecture.md`):
- **Posts** (`/studio/posts`): compose, draft, schedule, publish, edit, two-step delete.
  - Drafts and scheduled posts stay invisible and locked in RLS.
  - A bought post keeps its access level and publish time, and can't be deleted.
- **Tiers** (`/studio/tiers`): add, edit price, perks and seats, switch off, delete.
  - A subscribed tier keeps its kind and can't be deleted.
  - Seats can't drop below current members.
- **Analytics** (`/studio/analytics`): aggregate counts from existing data only — members, followers, weekly trend, tier fill, posts by state, pay-per-view unlocks. No fan identities, no view tracking, no money figures.

Release hardening (details in `docs/release-hardening.md`, operations in `docs/runbook.md`):
- A schema security lint covering RLS, policies, grants, definer `search_path` and invoker guards.
- Branded, non-revealing 404 and error pages.
- `/api/health` and redacted JSON error logs.
- `pnpm maintenance`.
- A backup and restore drill, plus a dependency audit, both inside `pnpm verify`.

Phase 6, the fan app (details in `docs/phase-6-architecture.md`):
- `/library`: overview of memberships, following, the latest vault posts and counts.
- `/library/vault`: unlocked posts with signed, viewer-bound media, checked by the database.
- `/library/memberships`: cancel at period end, and keep.
- `/library/purchases`: live entitlement state; no amounts are shown, because no payments exist.
- `/notifications`: read and unread, with an unread badge; ready for Messaging and Blasts.

Phase 7a, messaging (details in `docs/phase-7-messaging.md`):
- Free text DMs between creators and their members, with near-real-time updates (polling).
- Creator settings; mute, restrict and block.
- Rule-based risk scoring: reject, or hold for house review. Rate limits, idempotency and automatic pauses.
- Message reports with minimal, audited house review.
- Audit-first exceptional access.
- Notifications without message text.
- Blasts (7b):
  - Segments, custom member lists, templates and scheduling.
  - An idempotent background worker (`pnpm blasts:run`).
  - Aggregate delivery, read and reply counts; fan opt-out.
- Appeals of messaging pauses (7c).
- Attachments and paid features are blocked by storage and payments. The full list of blocked work is in `docs/NEXT_PHASE.md`.

Phase 8, zero-cost production readiness (`docs/PHASE_8_REPORT.md`):
- Security fixes to the Blast worker and appeals.
- An RLS regression suite.
- Indexes.
- Payment, upload and auth infrastructure, **built and disabled**.

Phase 8, safety and compliance (`docs/phase-8-safety-compliance.md`):
- Public takedown notices at `/takedown`, with a 48-hour clock and removal of identical copies.
- A pre-publication review gate, enforced in the database.
- Encrypted participant identity, age and consent records.
- A training-gated safeguarding queue with 365-day legal holds and manual-only NCMEC preparation.
- Proposed defaults SC1–SC11 await the owner (`docs/DECISION_REGISTER.md` §7).

Phase 9, creator statements of reasons and appeals (`docs/phase-9-notices-appeals.md`):
- Every house restriction notifies the creator with the decision, facts, ground, automation and redress.
- One appeal per decision, decided by the owner. Overturning reverses the restriction where it's safe.
- Proposed defaults AP1–AP6 await the owner.

Phases 10 and 11 (built, **switched off**; production refuses them):
- **Age assurance and regional rules** (`docs/phase-10-age-geo.md`): an access gate, a provider seam with a test-only mock, and owner-prepared country rules. Proposed defaults AG1–AG6.
- **Restricted moderator role** (`docs/phase-11-moderators.md`): capability grants for members with MFA, reusing the existing queues, with every view and decision audited. Proposed defaults MOD1–MOD5.

What's still open is in `docs/NEXT_PHASE.md`.

Launch debug pass (2026-11-29, branch `feat/auth-onboarding-audit-redesign`; decisions A21–A23 in `docs/DECISIONS.md`):
- **Invitation-only restored.** Recent commits had opened fan sign-up: Google sign-in created active accounts (and recorded 18+ without asking), and `/signup` had an open fan form. Now:
  - Google signs in existing accounts only (`/signin?oauth=no_account` explains why otherwise).
  - `registerPublicFan` refuses without a live creator invite link and the `creator_referrals` flag.
  - `/signup` without an invite link is the creator application only.
- **Invite-link fans need owner approval.** Both invite-link paths create a `pending` member plus an application (`applications.referral_creator_id`, migration `20261129000002`). The owner approves from the normal queue ("Vouched for by …").
- **Creator MFA is optional** (owner MFA unchanged). Seeded creators keep a dev factor so the challenge path is tested.
- **Fixed:** JS colour tokens out of sync with `tokens.css`; hard-coded brand name and domain on Studio and Account pages; browser tests behind the tabbed Settings redesign.
- **Translated (FR/AR):** all panels and forms on Creator Settings and Account & Settings. Messages returned by server actions and the forms inside Creator Settings (`StudioForms.tsx`) are still English.
- `pnpm verify` needs `pg_dump` on `PATH` for the backup drill (Windows: `C:\Program Files\PostgreSQL\18\bin`).

Likes and comments (2026-12-03, decision A25): on unlocked posts in creator profiles and the fan library.
- **Proposed defaults, awaiting the owner:** other fans see a commenter only as "Member", while the post's creator and the house see the alias; like counts are visible to the creator and the house only.
- The author, the post's creator or the house can remove a comment. It is hidden, not deleted.
- Comments use the message safety rules and respect blocks and messaging pauses. Members can report a comment; it appears in Admin → Moderation, where the house can hide or restore it, and critical reports hide it at once. When the house hides a comment, its author gets an in-app notification, except during a safeguarding case or when a critical report hid it automatically.
- The like, comment and report screens are in English, French and Arabic, including their error messages. Server errors elsewhere in the app are still English.

Creator uploads (2026-12-09, decision A29):
- **Photos and videos on posts:** Studio → Posts → New post has "Add photos or videos" (progress bars, reorder, remove). Files stream to `/api/uploads`, are checked by their bytes, have photo GPS/camera data removed, count against a 5 GB quota, and are stored privately under `MEDIA_DIR`. Fans see them through `/api/media` (signed, per-viewer, 5 minutes; video supports seeking); sets get previous/next controls.
- **Safety:** every post with uploaded files waits for owner approval in /admin/safety/review (database-enforced, migration `20261212000001`). There is no automated CSAM hash-matching yet.
- **Disappearing posts:** "Disappears after 24 hours / 7 / 30 days" (not pay-per-view). The daily maintenance job deletes the post; unused files are deleted after 7 days.
- **Turning it on (VPS):** in `deploy/app.env` set `FEATURE_UPLOADS=on`, `STORAGE_PROVIDER=disk`, `SCAN_PROVIDER=house_review`; the `media` volume comes from `deploy/docker-compose.override.yml`. `backup.sh` archives it daily to `deploy/backups/media-YYYY-MM-DD.tar` (kept `MEDIA_KEEP_DAYS`, default 3, so taken-down files leave backups quickly; skipped with a log line when the disk lacks room). Restore: `docker compose run --rm -v ./backups:/b app tar -xf /b/media-DATE.tar -C /data/media`.

Creator workflow fixes (2026-12-09, decisions A26–A28):
- **Invitation form:** after an error, Role no longer jumps back to Member (React's form reset turned a refused Creator invite into a Member invite on the second click). Creator invites require the creator's email and are single-use.
- **Creator addresses:** the two-address limit in code is gone. Approving a creator application or issuing a Creator invitation adds the address (owner at AAL2, RLS, migration `20261211000001`).
- **Fan → creator:** a signed-in fan who opens a Creator invitation for their own email becomes a pending creator for owner approval.
- **Stripe memberships (2026-12-15, test mode only, not deployed):** real checkout, renewals, cancellation and refunds; refused in production. See `docs/PAYMENTS_AND_WITHDRAWALS_STATUS.md`. Unlocks, paid messages and tips are not on Stripe yet.
- **Creator bank setup and withdrawals (2026-12-15, test mode only, not deployed):** Stripe collects identity and bank details and pays the creator's bank. Replaces a simulated form that marked creators as verified without a check. Same document.
- **Separate logins (2026-12-15, A34, replaces the next line):** the main site and the CRM address each have their own session; Governance and Operations are served on the CRM address, and `/owner` and `/admin` on the main site redirect there.
- **Sign-out on two addresses (superseded by A34):** with `CRM_HOST` set, one session cookie covers the main site and the CRM address, so signing out of one signs out of both.

Owner and creator polish (2026-12-10):
- **Approval history:** Admin → Applications has a History section under "Awaiting approval": everyone let in or turned away, who invited or vouched for them, when they joined, who decided and when, and notes. Filters for everyone, creators and members. Owners and reviewers only.
- **Creator names:** every creator-name field (sign-up, invitation application, fan → creator, Studio → Settings) shows a locked "Diva" box; only the name after it is editable. The server strips a typed "Diva".
- **Password fields:** every shared password field has a show/hide button ("Show characters" / "Hide characters").
- **Earnings and Referrals:** no longer crash before a creator saves a profile; they point to Settings instead.
- **Look:** the logo files are now transparent (`*-clear.png`, see `docs/ASSETS.md`), so no box shows behind the logo on blurred or light headers. The smoke is two churning layers (`src/components/ui/Smoke.tsx`) and stays still for people who reduce motion. The homepage hero and header follow the light theme; cards with their own gradient get the light surface in light mode.

Join and sign-in (2026-12-10, decision A30):
- **Join page (`/signup`):** one page with a Fan / Creator switch (Creator by default; `?mode=fan` or a creator's invite link opens Fan). Fans create an active account at once with email or Google; creators apply and are reviewed. Every Join button on the site leads here. The brand panel stays pinned with the moving smoke.
- **Fields:** "Your Diva name" and "Profile link" (filled in from the Diva name, shows the full address).
- **Sign-out:** clears the shared cookie properly and lands on the website; from the CRM address it lands on the CRM sign-in page (changed 2026-12-11).
- **CRM sign-in page (2026-12-11):** on the CRM address the sign-in, two-step, reset and pending screens read as the owners' console (no fan join link or fan tagline). "Continue with Google" is hidden there because Google's return address is the main site.
- **Not built yet:** Apple sign-in (the owner will set it up).
- **Email is on (live):** `EMAIL_TRANSPORT=smtp` through the Hostinger mailbox `welcome@divafans.io` (SMTP 465; SPF, DKIM and DMARC already set on divafans.io). Welcome emails (invites, welcome, approvals) are sent from welcome@; security emails (password resets, sign-in and device notices, alerts, digest) are sent from `security@divafans.io` through its own login (`SECURITY_SMTP_URL`, `SECURITY_EMAIL_FROM`), and alerts are delivered to security@ (`SECURITY_EMAIL_TO`). Both passwords live only in the server's `deploy/app.env`. Emails created while sending was off stay suppressed.

## Latest full local run (`pnpm verify`, 2026-12-10)
All steps pass, run locally (not CI): typecheck, audit, 527 / 527 unit and PostgreSQL tests (58 files), build, env check, every browser suite with axe (44, 70, 67, 47, 39, 53, 44, 21, 52, 22, 33, 11, 34, 30), and the backup and restore drill (92 tables, 166 policies, 120 definer functions, 47 triggers).

## Earlier full run (last full local run: `pnpm verify`, launch debug pass on `c0130d1`, 2026-11-29, 1754 s)
This was a **local** run. GitHub Actions did not run.

| Step | Result |
|---|---|
| TypeScript strict | pass |
| Dependency audit (`pnpm audit --prod`) | no known vulnerabilities |
| Vitest: UI and PostgreSQL security tests | 466 / 466 (49 files) |
| Production build, env-safety check | pass |
| Browser: Phases 1–7 and hardening | 44 / 44, 70 / 70, 66 / 66, 47 / 47 *, 39 / 39, 40 / 40, 44 / 44, 21 / 21 |
| Browser: safety, notices, age and regional rules (off), moderators (off), security monitoring, two-owner | 52 / 52, 22 / 22, 13 / 13, 11 / 11, 34 / 34, 30 / 30 |
| Backup and restore drill | 92 tables, 166 policies, 108 definer functions, 45 triggers matched |

* Phase 4 failed in that run (a test still expected creator MFA setup to be forced). After the fix and the `SecurityForms` translations, Phases 3 and 4, security monitoring, two-owner and hardening were rerun against a fresh production build: all pass (66, 47, 34, 30, 21). The whole suite was not rerun after that.

## Known issues and limitations
- **Telegram owner bot (A31, 2026-12-11):** built and covered by server tests with a fake Telegram (`tests/server/telegram.test.ts`), but **not yet run against a real bot** (needs the owner's token in `.env.local`) and **not enabled in production** (needs approval). No retry if Telegram is down; no unblock UI. See `docs/telegram.md`.
- **Legal pages:** sign-up asks people to accept "the Terms, Privacy Policy, and community rules", but there are no Terms or Privacy pages yet. The text needs counsel.
- **Auth:** our own implementation; the Supabase switch is planned, not done. There's no ID-verification vendor; checks are manual.
- **Studio:** a cohesive workspace (persistent sidebar + Overview dashboard + Earnings). Blasts are implemented (composer, custom lists, templates, worker, history). Photo and video uploads are built (A29) with owner review instead of automated scanning. Earnings is a read-only interface over the payment ledger — payments are off, so it shows availability, not income. Analytics are counts only. See `docs/CREATOR_STUDIO_IMPLEMENTATION.md`.
- **Messaging:** text only, no attachments (storage not approved) and no paid messages or tips (payments). Updates arrive by polling, not websockets. Not end-to-end encrypted. No separate moderator role. Appeals cover messaging pauses only.
- **Fan app:** no tips, notification preferences or email or push notifications. The unread badge updates on navigation, not live. Memberships never renew, because there's no billing. Scheduled posts go live silently, with no notification.
- **Media:** placeholder SVGs only. No uploads, no object storage, no CSAM/NCII hash-matching (required before real uploads).
- **Email:** never sent through a real SMTP provider.
- **AI:** the Claude adapter is typechecked against the official SDK but **never called live** (no key, no cost).
- **Safety filter:** pattern-based, not a classifier.
- **Social verification:** manual; there are no platform APIs.
- **Imports:** generic parsing only, with no per-platform adapters or OAuth. No avatar or image import, because there's no storage yet.
- **Escalation:** recorded only, not wired to outside reporting bodies.
- **CSP:** allows inline styles.
- **Rate limits:** depend on a correctly set `TRUSTED_PROXY`.
- **Ops:** no external log drain, uptime monitor or error tracker (they need accounts or money). No pentest or load test. The `APP_SECRET` rotation path for MFA hasn't been exercised.
- **UI:** after approving an application or referral, the row keeps its state until you press "Done". This is intentional.
- **Imagery:** there is no stock or model photography anywhere. The homepage hero is a photography-free branded composition (gold/pink gradient field, arch hairline, DF monogram watermark); creator covers are abstract unless a real, permissioned photo exists. Discovery lists only real, listed, published creators from the database, and shows a branded empty state ("Something exclusive is coming.") when there are none. Dev/test fixtures (`@divafans.test`) exist only in seeded databases and are refused in production.

## Infrastructure
- **CI:** GitHub Actions is paused. The workflow lives at `ci/github-actions.disabled.yml`. Its earlier runs never got a runner, which looked like a repository or account Actions/billing block. **Verification is local only (`pnpm verify`).**
- **Environment used for development:** an ephemeral cloud container with a local PostgreSQL 16 cluster.
  - Data directory `/home/user/pgdata`, port `54329`.
  - Databases: `divafans` (dev), `divafans_test`, `divafans_e2e`.
  - Container restarts stop Postgres. Restart it with:
    `su postgres -c "/usr/lib/postgresql/16/bin/pg_ctl -D /home/user/pgdata -l /home/user/pgdata/log.txt -o '-p 54329 -k /tmp' start"`
  - `.env.local` (not committed) holds `DATABASE_URL`, `APP_SECRET`, `TRUSTED_PROXY=none`, `ALLOW_LOCAL_PRODUCTION=true`, `EMAIL_TRANSPORT=dev`. Recreate it from `.env.example` if missing.
- **Dev logins:** printed by `pnpm db:seed`. The password is `divafans-dev-password`. The owner needs the dev TOTP secret, which is printed too and lives in `scripts/lib/totp.mjs`.
