# Decisions

**Approved** means the owner stated it in writing. **Confirmed defaults** were built as defaults and then confirmed in bulk by the owner on 2026-11-05 ("confirm the 40 defaults"). Detailed rationale is in the phase docs.

## Approved by the owner

| # | Decision | Source |
|---|---|---|
| A1 | Invitation-only, no unrestricted registration; a single owner controls access; owner approval is required after invitation | Phase 2 brief |
| A2 | Referral requests allowed; only the owner issues or approves invitations | Phase 2 brief |
| A3 | Supabase Auth is the **target**. Prepare a migration plan and **don't switch** until it is tested and approved | Phase 3 brief |
| A4 | Transactional email for invitations, recovery, approvals and security notices; manual link delivery stays | Phase 3 brief |
| A5 | Keep the private-profile access model, applied consistently to metadata, feeds, media and search | Phase 3 brief |
| A6 | Discovery behind authenticated, approved membership; the public sees marketing only | Phase 3 brief |
| A7 | Design ID and age verification, but **don't select or activate** a vendor before review | Phase 3 brief |
| A8 | Mandatory owner MFA | Phase 3 brief |
| A9 | Keep branding centralised in `src/config/brand.ts` (the product is DivaFans) | Phase 3 brief |
| A10 | **No spending:** no GitHub Actions or billing, paid CI, live payments, deployment, paid photography or purchased services without approval | Phase 3 and 4 directives |
| A11 | GitHub-hosted CI paused; run all verification locally | Phase 4 directive |
| A12 | Keep integrations configurable; buy no third-party services | Phase 4 directive |
| A13 | Placeholder portraits until the visual direction is approved | Phase 2 brief |
| A14 | Profile imports: paste or export file, platform-agnostic; display name, tagline, bio and links; avatars later (needs storage) | Phase 4 session answers |
| A16 | Next phase after Phase 4: the creator studio | Phase 5 session answer |
| A17 | After Phase 5c: release hardening | Hardening session answer |
| A20 | Phase 8: zero-cost production readiness; payments, uploads and Supabase Auth prepared but disabled | Phase 8 brief |
| A19 | Phase 7 messaging: hybrid creator-controlled DMs, rich media, paid features, Blasts and layered moderation. Paid features stay disabled until a compliant provider is integrated; prioritise secure free messaging | Phase 7 brief |
| A18 | Phase 6, the fan app: dashboard, vault, purchases, memberships with cancellation, notification centre ready for Messaging and Blasts. No payments, no new tracking, no fake transactions | Phase 6 brief |
| A15 | Defer proposal emails, stalled-stage reminders and AI-drafted tiers or perks | Phase 4 session answers |
| A21 | Launch stays **invitation-only** (reaffirms A1). No open fan sign-up: "Continue with Google" signs in existing accounts only and never creates one; `/signup` without a creator invite link is the creator application only | Launch debug session, 2026-11-29 |
| A22 | Two-step sign-in is **optional for creators** (like fans). Owner MFA stays mandatory (A8) | Launch debug session, 2026-11-29 |
| A23 | Fans who join through a creator's invite link (flag `creator_referrals`) start **pending** and need owner approval in the normal application queue, like invitation applicants | Launch debug session, 2026-11-29 |
| A24 | **No Supabase.** The production database and the app run on the owner's Hostinger VPS. Supersedes the planned Supabase Auth switch (A3). `supabase/migrations` stays: it is the app's own schema history | Session, 2026-12-03 |
| A25 | Build the likes and comments screens | Session, 2026-12-03 |
| A26 | **The owner approves creator addresses.** The fixed two-address creator list is lifted: approving a creator application, or issuing a Creator invitation from Admin → Invitations, adds that email to `app.creator_allowlist` (owner at AAL2, `production` rows only; RLS-enforced). Creator invitations stay single-use and email-bound, and each new creator still needs owner approval before Studio opens. An existing fan account can't be switched to creator | Session, 2026-12-09 |
| A27 | **A fan can become a creator through a creator invitation.** When a signed-in fan opens a Creator invitation issued to their own email, they choose a Diva name and the account becomes a **pending** creator (fan alias kept for Fan View); its application returns to the owner's queue and Studio opens only after approval. Signed out, the link explains to sign in first. Members still can't upgrade themselves without an owner-issued, email-bound invitation | Session, 2026-12-09 |
| A28 | **(Replaced by A34 on 2026-12-15.) One login for the main site and the CRM address.** With `CRM_HOST` set, the session cookie is scoped to the parent domain both share (`divafans.io`, cookie `__Secure-mk_session`), so signing in or out on either address applies to both. Every subdomain of that parent receives the cookie, so no untrusted service may run on a `*.divafans.io` subdomain. Deploying this signs everyone out once (the cookie name changes) | Session, 2026-12-09 |
| A29 | **Creator uploads on the server's own disk, with owner review instead of an automated scanner.** Photos and videos are stored privately on the VPS (`STORAGE_PROVIDER=disk`, Docker volume `media`, 5 GB per creator by default) and are only ever streamed through `/api/media` after the session, signature and entitlement checks. No hash-matching (CSAM) service is integrated yet, so `SCAN_PROVIDER=house_review`: file type checks, blocked-fingerprint checks and photo location/camera metadata removal run automatically, and **every post carrying an uploaded file waits for the owner's approval in the review queue before anyone else can see it**, whatever the review mode (enforced in the database). A takedown fingerprint is the file's hash, so a removed file can't be re-uploaded. Creators may set a post to disappear after 24 hours, 7 or 30 days (never pay-per-view); the daily job deletes it, and files no post uses are deleted after 7 days. Not done: burned-in watermarks on real files, video metadata removal. The media volume is archived daily by `backup.sh` (3 days kept; added 2026-12-10). An approved hash-matching vendor should replace house review before scale | Session, 2026-12-09 |
| A30 | **Fans sign up openly; creators stay invitation-only.** Replaces invitation-only for fans (A1-era rule). The Join page (`/signup`) has a Fan / Creator switch. Fans create an account with email and password, or with Google, and are **active at once** (no invitation, no owner approval); they still confirm 18+ and accept the Terms. A creator's invite link (`/signup?creator=handle`) only records that creator as the referrer. Creators apply on the Creator tab; the owner reviews, and approved applicants get a single-use, email-bound invitation link (A26) before Studio opens. Owner and creator accounts are never created by sign-up. Every Join / Apply button on the site leads to `/signup` | Owner, 2026-12-10 |
| A31 | **Telegram owner bot for creator applications (owner choice, 2026-12-11).** A new public creator application emails every active owner, shows in `/admin/onboarding`, and is sent to the owner's Telegram chat with Approve / Reject / Block buttons. **The buttons act directly, without a two-step sign-in code**: this is a deliberate, narrow exception to "owner powers require AAL2". It covers only these three decisions on a pending application and is guarded by Telegram's webhook secret header, an allow-list of the owner's numeric chat ids (`TELEGRAM_OWNER_CHAT_IDS`, private chat only), a per-chat rate limit, single-use (pending → decided) and an audit row for every press with `source: telegram`. Approving still only issues the email-locked, single-use invitation, emailed to the applicant; the link never goes to Telegram, and with email off Telegram approval is refused. **Block** = reject + the email can no longer apply (`app.creator_application_blocks`); also a dashboard button. The Telegram message and the owner email show the creator name, wanted handle, the applicant's real name, email and Telegram username if they gave one (owner changed this the same day; first choice was to leave name and email out); the Telegram message also has the social links and pitch. The application form has an optional Telegram field. The bot is off unless all three `TELEGRAM_*` variables are set. Turning it on in production (setting the webhook on the VPS) still needs the owner's go-ahead. See `docs/telegram.md`. |
| A32 | **No adult content.** Nudity and sexually explicit content are banned on DivaFans as a business decision. Asked "Is adult content (nudity, sexual content) really banned on DivaFans as a business decision?", the owner answered "Yes, banned". **Not yet defined:** where the line sits (swimwear, lingerie, implied nudity), and whether any surface is an exception; assume posts, messages, profile images and paid posts are all covered. **Enforcement (2026-12-11):** the Content Policy is published (`/content-policy`); reviewers have a fixed "Not allowed: adult content" rejection reason for posts and creator applications (`src/lib/rejectReasons.ts`), and approving an application on the dashboard requires confirming the linked profiles were checked (the Telegram Approve button only carries a reminder). It is a person's judgement, not automated detection. **Still open:** review mode is `flagged` unless the owner switches it to `all`, so text-only posts aren't reviewed; existing posts and creators were not re-checked. Supersedes the "adult-approved processor" assumption in `docs/DECISION_REGISTER.md` (P-1, §4) and `docs/launch-recovery/*`, which have not been rewritten. See `docs/STRIPE_UNDERWRITING_COMPLIANCE_REPORT.md` | Owner, 2026-12-11 |
| A33 | **Platform fee: 20%.** Creators keep 80% of what fans pay; the platform keeps 20% (`feeBps = 2000`). Owner's words: "80% for creators 20% for owners". Replaces the 15% proposed in `docs/DECISION_REGISTER.md` B-1. **Applied in code (2026-12-12):** defaults in `src/server/payments/ledger.ts` and `policy.ts`, migration `20261218000001_platform_fee_20_percent.sql`, and the screens that state the split. The creator-referral rule is unchanged at 10% of the platform fee, which is now 2% of an eligible sale (owner: "go" on that recommendation). The recruitment page previously told creators 85%. Not decided: who bears the payment provider's own processing fees, the payout schedule and the minimum payout | Owner, 2026-12-12 |
| A34 | **Separate logins; owners work on the CRM address (replaces A28).** With `CRM_HOST` set, the session cookie is per address again (`__Host-mk_session`), so signing in on `crm.<domain>` does not sign in on the main site and the reverse. The owner areas (`/owner`, `/admin`) are served on the CRM address with the CRM; on the main site those paths redirect to it, so older email links still work. An owner who signs in on the main site is sent to the CRM address to sign in there. Club stays on the main site (separate sign-in), so the owner header has no Club link when `CRM_HOST` is set; the owner's notifications open on the CRM address. Deploying this ends every session once (migration `20261219000001`) | Owner, 2026-12-15 |

## Confirmed defaults (owner confirmation, 2026-11-05)

All of the defaults below, 52 in total, were confirmed together. They can still be changed by a later owner decision. Confirming them doesn't answer the open legal questions below, such as retention periods and age assurance: defaults that say "until decided" stay that way.

| # | Default | Where |
|---|---|---|
| D1 | Own email and password sessions until the Supabase switch | ARCHITECTURE |
| D3 | `private` profile means visible to current subscribers, the creator and the owner | phase-2 doc |
| D5 | Fans give an 18+ attestation plus owner review. **Not verified age assurance** | phase-2 doc |
| D6 | Referral requesters see the status only, never the invitation token | phase-2 doc |
| D7 | Invitations issued from referrals are single-use, email-locked and last 7 days | phase-2 doc |
| D8 | The owner is an administrator only, not a creator | phase-2 doc |
| D9 | Rate-limit values as in the code (`src/server/services/rateLimit.ts`) | — |
| S1 | Critical post reports (possible minor, non-consensual, illegal) **hide the post immediately**, pending review | phase-3 doc |
| S2 | Blocks hide both people from each other | phase-3 doc |
| S3 | Nobody can block the owner | phase-3 doc |
| S4 | Reporters see the status only | phase-3 doc |
| M1 | Members may turn MFA on or off; the owner can't turn it off | phase-3 doc |
| M2 | A password change keeps the current session and revokes the others | phase-3 doc |
| V1 | The Phase 2 seeded and curated creators migrated as verified and published | phase-3 doc |
| V2 | The owner checklist is attested after out-of-band checks | phase-3 doc |
| E1 | Approval emails are sent; rejection emails are not | phase-3 doc |
| W1 | White-glove invitations last 14 days and are single-use and email-locked | phase-4 doc |
| W2 | The welcome call and socials are optional steps | phase-4 doc |
| W3 | Social verification is manual (proof code in the bio) | phase-4 doc |
| W4 | The AI provider defaults to `template` (local and free) | phase-4 doc |
| W5 | `AI_MODEL` defaults to `claude-opus-5-5` when Anthropic is enabled | phase-4 doc |
| I1 | Import limits: 20,000 characters, 64 KB file, 8 links, 20 imports per day | phase-4 doc |
| I2 | Imported links become unverified, hidden claims | phase-4 doc |
| I3 | An identical parsed import is refused unless the earlier one was superseded | phase-4 doc |
| P1 | PPV and tier prices $1–$1,000, USD only | phase-5 doc |
| P2 | Bought posts: access and publish time fixed, no delete | phase-5 doc |
| P3 | Scheduling up to 365 days ahead | phase-5 doc |
| T1 | At most 8 tiers and 8 perks; no free tiers | phase-5 doc |
| T2 | Tier price changes affect new quotes only | phase-5 doc |
| T3 | A tier that has had subscribers keeps its kind; it can be switched off but not deleted | phase-5 doc |
| T4 | At least one tier stays active once a creator has tiers | phase-5 doc |
| F1 | Cancelling ends a membership at the close of the current period; no immediate cancel, no refunds | phase-6 doc |
| F2 | The vault excludes free previews and the fan's own posts | phase-6 doc |
| F3 | Purchases show no amount until payments record one | phase-6 doc |
| F4 | Notifications are kept indefinitely until retention is decided | phase-6 doc |
| F5 | Post notifications go to followers and current members; no per-creator mute yet | phase-6 doc |
| R1 | Housekeeping: rate limits 2 days, reset tokens 7 days, ended sessions 30 days | release-hardening doc |
| R2 | No pruning of the audit log, outbox, accounts or content until retention is decided | release-hardening doc |
| MSG1 | Fans need a current membership to send; creators open with current members and message their audience | phase-7 doc |
| MSG2 | Members can message by default | phase-7 doc |
| MSG3 | Risk: reject at 100, hold at 60. Rate limits 40 per 10 minutes and 15 per minute per conversation. 5 refusals in an hour pause messaging for 1 hour | phase-7 doc |
| MSG4 | Reported-message context: 2 before, 1 after, within 24 hours | phase-7 doc |
| MSG5 | Exceptional access: owner only, justification of at least 40 characters, audit-first | phase-7 doc |
| MSG6 | Messages are kept indefinitely until retention is decided | phase-7 doc |
| B1 | Blasts: 3 per day, up to 5,000 recipients, up to 30 days ahead, 3 attempts | phase-7 doc |
| B2 | Custom Blast lists hold members only; followers stay anonymous | phase-7 doc |
| B3 | Content held in a direct message is refused in a Blast | phase-7 doc |
| U1 | Upload limits: images 25 MB, video 2 GB, audio 50 MB; 10 uploads in progress; abandoned after 24 hours | phase-8 doc |
| U2 | Quarantined media is kept, never served, until retention is decided | phase-8 doc |
| PAY1 | Platform fee is rounded down in the creator's favour (the fee itself is undecided) | phase-8 doc |
| PAY2 | A purchase stays after a refund or chargeback until decided | phase-8 doc |
| C1 | `style-src 'unsafe-inline'` is allowed (React and Motion style attributes); scripts are nonce-locked | phase-3 doc |

## Pricing and tier defaults (P1–P3, T1–T4): confirmed
These defaults set what creators may charge once payments exist:
- Prices are $1–$1,000, in USD only.
- A bought post is locked.
- Posts can be scheduled up to 365 days ahead.
- Creators can have 8 tiers with 8 perks each.
- A price change applies to new quotes only (no grandfathering mechanism exists yet).
- A tier that has had subscribers is type-locked.
- At least one tier stays active.

Still open: the platform fee, payout schedule and currencies beyond USD (open question #6).

## Proposed, awaiting confirmation (safety and compliance, 2026-11-06)
Roadmap items 1–4 (takedowns, pre-publication review, participant records, safeguarding) were approved and built. They introduce proposed defaults **SC1–SC11**, listed in `docs/DECISION_REGISTER.md` §7a. They're **not** confirmed and don't change any confirmed default above.

Phase 11 (restricted moderator role, switched off) adds proposed defaults **MOD1–MOD5** (`docs/phase-11-moderators.md`).

Phase 10 (age assurance and regional rules, switched off) adds proposed defaults **AG1–AG6** (`docs/phase-10-age-geo.md`).

Phase 9 (creator statements of reasons and appeals) adds proposed defaults **AP1–AP6** (`docs/phase-9-notices-appeals.md`), also unconfirmed.

## Phase 8 conflict needing a decision
- **Visual identity.** The Phase 8 brief asks for an identity "distinct from the competitor's black-and-gold identity". The approved identity (Phase 1, `MASTER_PRD.md` §1) *is* black and gold, with fixed tokens. Changing it is a rebrand, and the brief also says "do not perform a full visual rebrand without approval". **Nothing was changed.** The owner should decide whether to keep the approved palette or commission a new direction.

## Open questions (unresolved — do not assume)
1. **Missing PRD.** The original product PRD was never supplied. Should it be added to `docs/`?
2. **Creator studio, remaining slices.** Which analytics metrics (5c)? Should Blasts and messaging wait for the fan app? Are exclusive drops wanted? Should media storage be approved (which provider)?
3. **Profile imports, later.** Per-platform export adapters or OAuth (app review on each platform)? Avatar import once storage exists?
4. **Supabase Auth.** Can it import scrypt hashes? How should recovery codes work? Is per-session revocation needed? What JWT lifetime is acceptable for suspensions? See `docs/supabase-auth-migration.md` §10.
5. **Legal.** Which jurisdictions are served? Record-keeping standard (for example, 2257-style)? Mandatory-reporting process? Is fan age assurance required? Data retention periods?
6. **Commercial.** Platform fee percentage, payout schedule, supported currencies, payment providers to apply to.
7. **Email.** Which SMTP provider, and the sending domain (SPF, DKIM, DMARC)?
8. **Visual direction.** Approval to commission or generate editorial photography.
9. **Hosting target**, when deployment is approved (Vercel, Cloudflare or another platform), and the matching `TRUSTED_PROXY`.
