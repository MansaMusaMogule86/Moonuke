// Phase 3 end-to-end: recovery, email, MFA, account security, blocking,
// reporting & moderation, creator verification, admin UI state, axe.
// Requires a freshly seeded DB (pnpm db:seed), EMAIL_TRANSPORT=dev, a running server.
//   BASE=http://localhost:3000 DATABASE_URL=… SHOTS=./screenshots node scripts/e2e-phase3.mjs
import { createRequire } from "node:module";
import fs from "node:fs";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const { Client } = require("pg");
const axePath = require.resolve("axe-core/axe.min.js");
import { totp, freshCode, DEV_OWNER_TOTP_SECRET, devTotpSecretFor } from "./lib/totp.mjs";

const BASE = process.env.BASE ?? "http://localhost:3000";
const SHOTS = process.env.SHOTS;
const PW = "divafans-dev-password";
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const db = new Client({ connectionString: process.env.DATABASE_URL });
await db.connect();

const results = [];
const check = (name, ok, detail = "") => results.push({ name, ok: !!ok, detail });
const browser = await chromium.launch();
const desktop = { viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" };
const mobile = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: "reduce" };

async function shot(page, name) {
  if (!SHOTS) return;
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
}
async function axe(page, label) {
  await page.waitForTimeout(1400);
  await page.addScriptTag({ path: axePath });
  const r = await page.evaluate(() => axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } }));
  const v = r.violations.map((x) => `${x.id} (${x.nodes.length}): ${x.nodes.slice(0, 2).map((n) => n.target.join(" ")).join(" | ")}`);
  check(`axe ${label}`, v.length === 0, v.join("\n    "));
}
const formAlert = (page) => page.locator("form [role=alert], [data-form-message][role=alert]").first();
async function lastMail(to, template) {
  const r = await db.query(`select body_text from app.email_outbox where to_email = $1 and template = $2 order by created_at desc limit 1`, [to, template]);
  return r.rows[0]?.body_text ?? null;
}
async function signIn(email, password = PW, opts = desktop) {
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  await page.goto(`${BASE}/signin`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/(home|discover|studio|owner|admin|pending|signin\/verify|account\/security)/);
  // Creators complete two-step sign-in with their own dev factor; the owner's flow is tested explicitly below.
  const isCreator = (await db.query(`select 1 from app.users where email = $1 and role = 'creator'`, [email])).rowCount === 1;
  if (page.url().endsWith("/signin/verify") && isCreator) {
    await page.getByLabel("Code").fill(await freshCode(devTotpSecretFor(email)));
    await page.getByRole("button", { name: "Verify" }).click();
    await page.waitForURL(/\/(home|discover|studio|pending)/);
  }
  return { ctx, page };
}
let ownerSecret = DEV_OWNER_TOTP_SECRET;
async function ownerSignIn(opts = desktop) {
  const o = await signIn("owner@divafans.test", PW, opts);
  await o.page.getByLabel("Code").fill(await freshCode(ownerSecret));
  await o.page.getByRole("button", { name: "Verify" }).click();
  await o.page.waitForURL(/\/(owner|admin)/);
  return o;
}

// ================================================================ password recovery
{
  const ctx = await browser.newContext(desktop);
  const page = await ctx.newPage();
  await page.goto(`${BASE}/signin`);
  await page.getByRole("link", { name: "Forgot your password?" }).click();
  await page.waitForURL(/\/forgot$/);
  await axe(page, "/forgot @1440");
  await page.getByLabel("Email").fill("velvet@divafans.test");
  await page.getByRole("button", { name: "Send reset link" }).click();
  await page.getByText("If an account uses that address").waitFor();
  check("forgot: generic confirmation", true);
  const body = await lastMail("velvet@divafans.test", "password_reset");
  const link = body?.match(/https?:\/\/\S+\/reset\/[A-Za-z0-9_-]{43}/)?.[0];
  check("reset email queued with link", !!link);
  await page.goto(link.replace(/^https?:\/\/[^/]+/, BASE));
  await shot(page, "reset-desktop");
  await axe(page, "/reset/[token] @1440");
  await page.getByLabel("New password").fill("velvet-new-password-1");
  await page.getByLabel("Confirm password").fill("velvet-new-password-1");
  await page.getByRole("button", { name: "Set new password" }).click();
  await page.waitForURL(/\/signin\?reset=1/);
  check("reset → sign-in with notice", await page.getByText("Your password was changed").isVisible());
  await page.goto(link.replace(/^https?:\/\/[^/]+/, BASE));
  check("reset link is single-use", await page.getByRole("heading", { name: /expired/ }).isVisible());
  // unknown address → same response
  await page.goto(`${BASE}/forgot`);
  await page.getByLabel("Email").fill("nobody@example.com");
  await page.getByRole("button", { name: "Send reset link" }).click();
  await page.getByText("If an account uses that address").waitFor();
  check("forgot: unknown email gets identical response", true);
  const v = await signIn("velvet@divafans.test", "velvet-new-password-1");
  check("new password works", /\/(home|discover)$/.test(v.page.url()));
  await v.ctx.close();
  await ctx.close();
}

// ---- (later sections are appended by subsequent Phase 3 commits) ----
// ================================================================ MFA: owner challenge
{
  const o = await signIn("owner@divafans.test");
  check("owner sign-in → two-step challenge", o.page.url().endsWith("/signin/verify"));
  await shot(o.page, "mfa-verify-desktop");
  await axe(o.page, "/signin/verify @1440");
  const blocked = await o.page.goto(`${BASE}/admin`);
  check("owner pre-MFA: /admin redirects to challenge", o.page.url().endsWith("/signin/verify"), o.page.url());
  await o.page.getByLabel("Code").fill("000000");
  await o.page.getByRole("button", { name: "Verify" }).click();
  await formAlert(o.page).waitFor();
  check("wrong code rejected", (await formAlert(o.page).textContent()).includes("didn't work"));
  await o.page.getByLabel("Code").fill(await freshCode(ownerSecret));
  await o.page.getByRole("button", { name: "Verify" }).click();
  await o.page.waitForURL(/\/admin/);
  check("correct code → /admin", o.page.url().endsWith("/admin"));
  const owner = await db.query(`select count(*)::int as n from app.email_outbox where template = 'security_owner_signin'`);
  check("owner sign-in security notice queued", owner.rows[0].n >= 1);
  await o.ctx.close();
}

// ================================================================ MFA: mandatory owner enrolment
{
  await db.query(`delete from app.mfa_factors where user_id = (select id from app.users where email = 'owner@divafans.test')`);
  const o = await signIn("owner@divafans.test");
  check("owner without MFA → forced setup", /\/account\/security\?setup=required/.test(o.page.url()), o.page.url());
  for (const p of ["/admin", "/admin/invitations", "/discover"]) {
    await o.page.goto(`${BASE}${p}`);
    check(`owner without MFA: ${p} blocked`, /\/account\/security/.test(o.page.url()), o.page.url());
  }
  check("setup banner explains requirement", await o.page.getByRole("alert").filter({ hasText: "mandatory for owner accounts" }).isVisible());
  await o.page.getByRole("button", { name: /^Set up( two-step sign-in)?$/ }).click();
  const secretEl = o.page.getByTestId("mfa-secret");
  await secretEl.waitFor();
  ownerSecret = (await secretEl.textContent()).trim();
  check("QR code rendered", (await o.page.locator('[aria-label="QR code for your authenticator app"] svg').count()) === 1);
  await shot(o.page, "mfa-setup-desktop");
  await axe(o.page, "/account/security (setup) @1440");
  await o.page.getByLabel("Code from your app").fill(await freshCode(ownerSecret));
  await o.page.getByRole("button", { name: "Turn on two-step sign-in" }).click();
  await o.page.getByTestId("recovery-codes").waitFor();
  const codes = (await o.page.getByTestId("recovery-codes").textContent()).trim().split(/\s+/);
  check("10 recovery codes shown once", codes.length === 10, String(codes.length));
  await o.page.goto(`${BASE}/admin`);
  check("after enrolment the House opens", o.page.url().endsWith("/admin"));
  await o.ctx.close();
}

// ================================================================ member: optional MFA, recovery code, sessions, password
{
  const a = await signIn("nocturne@divafans.test");
  const b = await signIn("nocturne@divafans.test");
  await a.page.goto(`${BASE}/account/security?section=sessions`);
  await axe(a.page, "/account/security @1440");
  check("sessions list shows both sessions", (await a.page.getByText(/Signed in .* last active/i).count()) === 2);
  await a.page.getByRole("button", { name: "Sign out all other sessions" }).click();
  await a.page.getByText("Signed out 1 other session").waitFor();
  await b.page.goto(`${BASE}/discover`);
  check("revoked session is signed out", new URL(b.page.url()).pathname === "/signin", b.page.url());

  await a.page.goto(`${BASE}/account/security?section=security`);
  await a.page.getByRole("button", { name: /^Set up( two-step sign-in)?$/ }).click();
  await a.page.getByTestId("mfa-secret").waitFor();
  const secret = (await a.page.getByTestId("mfa-secret").textContent()).trim();
  await a.page.getByLabel("Code from your app").fill(await freshCode(secret));
  await a.page.getByRole("button", { name: "Turn on two-step sign-in" }).click();
  await a.page.getByTestId("recovery-codes").waitFor();
  const codes = (await a.page.getByTestId("recovery-codes").textContent()).trim().split(/\s+/);
  await shot(a.page, "mfa-codes-desktop");

  const c = await signIn("nocturne@divafans.test");
  check("member with MFA → challenge", c.page.url().endsWith("/signin/verify"));
  await c.page.getByLabel("Code").fill(codes[0]);
  await c.page.getByRole("button", { name: "Verify" }).click();
  await c.page.waitForURL(/\/(home|discover)/);
  check("recovery code signs in", /\/(home|discover)$/.test(c.page.url()));
  const d = await signIn("nocturne@divafans.test");
  await d.page.getByLabel("Code").fill(codes[0]);
  await d.page.getByRole("button", { name: "Verify" }).click();
  await formAlert(d.page).waitFor();
  check("recovery code is single-use", (await formAlert(d.page).textContent()).includes("didn't work"));

  await a.page.goto(`${BASE}/account/security?section=security`);
  await a.page.getByLabel("Current password").fill("wrong-password-x");
  await a.page.getByLabel("New password", { exact: true }).fill("nocturne-new-pass-1");
  await a.page.getByLabel("Confirm new password").fill("nocturne-new-pass-1");
  await a.page.getByRole("button", { name: "Change password" }).click();
  await a.page.getByText("Your current password is incorrect").first().waitFor();
  check("password change requires current password", true);
  await a.page.getByLabel("Current password").fill(PW);
  await a.page.getByLabel("New password", { exact: true }).fill("nocturne-new-pass-1");
  await a.page.getByLabel("Confirm new password").fill("nocturne-new-pass-1");
  await a.page.getByRole("button", { name: "Change password" }).click();
  await a.page.getByText("Password changed").waitFor();
  await c.page.goto(`${BASE}/discover`);
  check("password change signs out other sessions", new URL(c.page.url()).pathname === "/signin", c.page.url());
  await a.page.goto(`${BASE}/discover`);
  check("current session survives password change", a.page.url().endsWith("/discover"));
  for (const x of [a, b, c, d]) await x.ctx.close();
}

// ================================================================ safety: report, auto-hide, moderation, blocking
{
  const v = await signIn("velvet@divafans.test", "velvet-new-password-1");
  await v.page.goto(`${BASE}/c/isadora`);
  await v.page.getByRole("button", { name: "Report", exact: true }).click();
  const sheet = v.page.getByRole("dialog");
  await sheet.getByRole("button", { name: "Send report" }).click();
  await sheet.locator("[role=alert]").first().waitFor();
  check("report requires a reason", true);
  await shot(v.page, "report-sheet-desktop");
  await axe(v.page, "report sheet @1440");
  await sheet.getByLabel("Impersonation or fake identity").check();
  await sheet.getByLabel("Details (optional)").fill("Profile photos appear to be someone else.");
  await sheet.getByRole("button", { name: "Send report" }).click();
  await sheet.getByText("The house will review your report").waitFor();
  check("creator report filed", true);
  await v.page.keyboard.press("Escape");

  // Critical report on a visible post → hidden for everyone but the owner/creator
  const teaser = "Studio, 6 a.m.";
  const article = v.page.locator("article").filter({ hasText: teaser }).first();
  await article.getByRole("button", { name: /Report/ }).click();
  const s2 = v.page.getByRole("dialog");
  await s2.getByLabel("Shared without consent").check();
  await s2.getByRole("button", { name: "Send report" }).click();
  await s2.getByText("flagged as urgent").waitFor();
  check("critical report acknowledged as urgent", true);
  await v.page.keyboard.press("Escape");
  await v.page.reload();
  check("critically reported post hidden immediately", (await v.page.locator("article").filter({ hasText: teaser }).count()) === 0);

  // Block from profile → leaves the profile, shows confirmation, profile now 404
  await v.page.goto(`${BASE}/c/valentin`);
  await v.page.getByRole("button", { name: "Block", exact: true }).click();
  await v.page.getByRole("dialog").getByRole("button", { name: /Block (Diva )?Valentin/ }).click();
  await v.page.waitForURL(/\/discover\?blocked=1/);
  check("block → back to discovery with notice", await v.page.getByRole("status").filter({ hasText: "Blocked" }).isVisible());
  check("blocked creator gone from discovery", (await v.page.locator('a[href="/c/valentin"]').count()) === 0);
  const gone = await v.page.goto(`${BASE}/c/valentin`);
  check("blocked creator profile 404", gone.status() === 404);
  await v.page.goto(`${BASE}/account/privacy`);
  await shot(v.page, "privacy-desktop");
  await axe(v.page, "/account/privacy @1440");
  check("privacy lists report statuses", (await v.page.getByText("Received").count()) >= 1);
  await v.page.getByRole("button", { name: /Unblock (Diva )?Valentin Ash/ }).click();
  await v.page.getByText("Unblocked").waitFor();
  const back = await v.page.goto(`${BASE}/c/valentin`);
  check("unblock restores profile", back.status() === 200);

  // Owner: critical report on top; restore post; state updates in place
  const o = await ownerSignIn();
  await o.page.goto(`${BASE}/admin/moderation`);
  await shot(o.page, "moderation-desktop");
  await axe(o.page, "/admin/moderation @1440");
  const first = o.page.locator("article").first();
  check("critical report first in queue", (await first.getAttribute("aria-label")).startsWith("Critical"));
  check("auto-hidden badge shown", await first.getByText("Post hidden").isVisible());
  await first.getByRole("button", { name: "Restore post" }).click();
  await first.getByText("Post restored").waitFor();
  check("card reflects decision without reload", (await first.getByText("dismissed").count()) >= 1 && (await first.getByRole("button", { name: "Hide post" }).count()) === 1);
  await v.page.goto(`${BASE}/c/isadora`);
  check("restored post visible again", (await v.page.locator("article").filter({ hasText: teaser }).count()) === 1);

  // Escalation needs a reference
  await o.page.reload();
  const imp = o.page.locator("article").filter({ hasText: "Impersonation" }).first();
  await imp.getByRole("button", { name: "Escalate…" }).click();
  await imp.getByRole("button", { name: "Record escalation" }).click();
  await imp.locator("[role=alert]").first().waitFor();
  check("escalation requires external reference", true);
  await imp.getByLabel("External reference").fill("EXT-2026-001");
  await imp.getByRole("button", { name: "Record escalation" }).click();
  await imp.getByText("Escalation recorded").waitFor();
  check("escalation recorded", true);

  // Members can't reach moderation
  const mod = await v.page.goto(`${BASE}/admin/moderation`);
  check("member /admin/moderation → 404", mod.status() === 404);
  await v.ctx.close();
  await o.ctx.close();
}

// ================================================================ creator verification
{
  const m = await signIn("velvet@divafans.test", "velvet-new-password-1");
  const hiddenRes = await m.page.goto(`${BASE}/c/rhea`);
  check("unverified creator profile 404 for members", hiddenRes.status() === 404);
  const r = await signIn("rhea@divafans.test");
  check("creator nav shows Studio", /\/studio/.test(r.page.url()) && (await r.page.getByRole("link", { name: "Overview" }).first().isVisible()));
  await r.page.goto(`${BASE}/studio/settings?tab=verification`);
  check("studio shows submitted status", await r.page.getByText("Submitted", { exact: true }).isVisible());
  await shot(r.page, "studio-desktop");
  await axe(r.page, "/studio/settings @1440");
  await r.page.goto(`${BASE}/studio/settings?tab=profile`);
  await r.page.getByLabel("Tagline (optional)").fill("Kiln notes, glaze tests and the pieces that crack.");
  await r.page.getByRole("button", { name: "Save profile" }).click();
  await r.page.getByText("Profile saved").waitFor();
  check("creator can edit draft profile", true);

  const o = await ownerSignIn();
  await o.page.goto(`${BASE}/admin/creators`);
  await axe(o.page, "/admin/creators @1440");
  const card = o.page.locator("article").filter({ hasText: "Rhea Calder" });
  await card.getByRole("button", { name: "Verify & publish" }).click();
  await card.getByText(/Confirm before verifying/).waitFor();
  check("verify blocked until checklist complete", true);
  await card.getByLabel("Identity confirmed").check();
  await card.getByLabel(/18\+ confirmed/).check();
  await card.getByLabel(/Consent & records/).check();
  await card.getByRole("button", { name: "Verify & publish" }).click();
  await card.getByText("Verified and published").waitFor();
  check("card updates in place: verified + published", (await card.getByText("Published", { exact: true }).count()) === 1);
  await shot(o.page, "admin-creators-desktop");
  const live = await m.page.goto(`${BASE}/c/rhea`);
  check("verified creator now visible to members", live.status() === 200);
  for (const x of [m, r, o]) await x.ctx.close();
}

// ================================================================ admin rows update in place (stale-status fix)
{
  const o = await ownerSignIn();
  await o.page.goto(`${BASE}/admin`);
  const row = o.page.getByRole("listitem").filter({ hasText: "satellite@divafans.test" });
  check("application row starts pending", (await row.getByTestId("row-status").textContent()).trim() === "pending");
  await row.getByRole("button", { name: "Approve" }).click();
  await row.getByText("Approved. The account is now active.").waitFor();
  check("status badge flips to approved immediately", (await row.getByTestId("row-status").textContent()).trim() === "approved");
  check("decision buttons removed after decision", (await row.getByRole("button", { name: "Approve" }).count()) === 0);
  await row.getByRole("button", { name: "Done" }).click();
  await o.page.waitForTimeout(1200);
  const queue = o.page.getByRole("region", { name: "Awaiting approval" });
  check("Done refreshes: decided application leaves the queue", (await queue.getByRole("listitem").filter({ hasText: "satellite@divafans.test" }).count()) === 0);
  check("decided application appears in History with its approver", (await o.page.getByTestId("decision-history").getByRole("listitem").filter({ hasText: "satellite@divafans.test" }).filter({ hasText: /Approved\s*by/ }).count()) === 1);

  await o.page.goto(`${BASE}/admin/referrals`);
  const ref = o.page.getByRole("listitem").filter({ hasText: "celeste@example.com" });
  await ref.getByRole("button", { name: /Approve & issue/ }).click();
  await ref.getByTestId("invite-link").waitFor();
  check("referral badge flips to approved with link still visible", (await ref.getByTestId("row-status").textContent()).trim() === "approved");
  await shot(o.page, "admin-referral-decided-desktop");
  await ref.getByRole("button", { name: "Done" }).click();
  await o.page.waitForTimeout(1200);
  const after = o.page.getByRole("listitem").filter({ hasText: "celeste@example.com" });
  check("after refresh the persisted status is approved", (await after.getByTestId("row-status").textContent()).trim() === "approved");
  await o.ctx.close();
}

// ---------- CRM address: console sign-in page + sign-out stays on the CRM ----------
// The main e2e server has no CRM_HOST, so start the same build once more with CRM_HOST=crm.localhost
// (browsers resolve *.localhost to this machine) and open it by that name.
{
  const { spawn } = await import("node:child_process");
  const port = await new Promise((res) => {
    const s = require("node:net").createServer().listen(0, () => {
      const p = s.address().port;
      s.close(() => res(p));
    });
  });
  const server = spawn(process.execPath, [require.resolve("next/dist/bin/next"), "start", "-p", String(port), "-H", "0.0.0.0"], {
    // -H 0.0.0.0 as in the container: Next's internal request after a server-action redirect then carries the server's own Host.
    env: { ...process.env, NODE_ENV: "production", CRM_HOST: "crm.localhost" },
    stdio: "ignore",
  });
  try {
    const CRM = `http://crm.localhost:${port}`;
    let up = false;
    for (let i = 0; i < 60 && !up; i++) {
      up = await fetch(`http://localhost:${port}/api/health`).then((r) => r.ok, () => false);
      if (!up) await new Promise((r) => setTimeout(r, 500));
    }
    check("CRM-host server started", up);
    for (const [opts, size] of [[desktop, 1440], [mobile, 390]]) {
      const ctx = await browser.newContext(opts);
      const page = await ctx.newPage();
      await page.goto(`${CRM}/signin`);
      const body = await page.locator("body").innerText();
      check(`CRM sign-in reads as the owner console @${size}`, /Owner sign-in/.test(body) && (await page.getByTestId("signin-crm-note").isVisible()));
      check(`CRM sign-in has no fan join link, fan tagline or Google button @${size}`, !/Join as a fan|apply as a Diva|Welcome back|memberships and conversations/i.test(body) && (await page.getByTestId("google-signin-btn").count()) === 0 && (await page.locator('a[href^="/signup"]').count()) === 0);
      await shot(page, `crm-signin-${size}`);
      await axe(page, `crm host /signin @${size}`);
      await ctx.close();
    }
    // The checks above use up the owner's 5 sign-ins per 15 minutes.
    await db.query(`delete from app.rate_limits`);
    const ctx = await browser.newContext(desktop);
    const page = await ctx.newPage();
    await page.goto(`${CRM}/signin`);
    await page.getByLabel("Email").fill("owner@divafans.test");
    await page.getByLabel("Password").fill(PW);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL(/\/(signin\/verify|account\/security)/);
    check("CRM sign-in keeps the owner on the CRM address", page.url().startsWith(CRM));
    await page.getByRole("button", { name: /sign out|log out/i }).first().click();
    await page.waitForURL(/\/signin$/);
    check("sign-out on the CRM address lands on the CRM sign-in page", page.url() === `${CRM}/signin`, page.url());
    await ctx.close();

    // A registered owner passes two-step on the CRM address and must land on the CRM itself, not a 404.
    await db.query(`delete from app.rate_limits`);
    const octx = await browser.newContext(desktop);
    const op = await octx.newPage();
    await op.goto(`${CRM}/signin`);
    await op.getByLabel("Email").fill("jade.owner@divafans.test");
    await op.getByLabel("Password").fill(PW);
    await op.getByRole("button", { name: "Sign in" }).click();
    await op.waitForURL(/\/signin\/verify/);
    await op.getByLabel("Code").fill(await freshCode(devTotpSecretFor("jade.owner@divafans.test")));
    await op.getByRole("button", { name: "Verify" }).click();
    await op.waitForURL(/\/crm$/);
    check("owner lands on the CRM after two-step on the CRM address", op.url() === `${CRM}/crm` && (await op.getByText(/Operations CRM/).first().isVisible()), await op.title());
    // A34: the owner areas are served on the CRM address, and the main address hands them over to it.
    for (const [p, re] of [["/owner", /Welcome back/], ["/admin", /./]]) {
      const r = await op.goto(`${CRM}${p}`);
      check(`${p} is served on the CRM address`, r.status() === 200 && op.url() === `${CRM}${p}` && re.test(await op.locator("body").innerText()), `${r.status()} ${op.url()}`);
    }
    for (const p of ["/owner", "/admin/security"]) {
      const r = await fetch(`http://localhost:${port}${p}`, { redirect: "manual" });
      check(`${p} on the main address redirects to the CRM address`, r.status === 307 && r.headers.get("location") === `https://crm.localhost${p}`, `${r.status} ${r.headers.get("location")}`);
    }
    await op.goto(`${CRM}/forgot`);
    await op.getByLabel("Email").fill("jade.owner@divafans.test");
    await op.getByRole("button", { name: "Send reset link" }).click();
    await op.waitForTimeout(1500);
    const mail = await db.query(`select body_text from app.email_outbox where to_email = 'jade.owner@divafans.test' and template = 'password_reset' order by created_at desc limit 1`);
    check("reset link requested on the CRM address opens on the CRM address", (mail.rows[0]?.body_text ?? "").includes("https://crm.localhost/reset/"), (mail.rows[0]?.body_text ?? "").match(/https?:\/\/\S+/)?.[0]?.replace(/reset\/.*/, "reset/…"));
    await octx.close();
  } finally {
    server.kill();
  }
}

//@@SECTIONS@@

await browser.close();
await db.end();
let failed = 0;
for (const r of results) {
  if (!r.ok) failed++;
  console.log(`${r.ok ? "✓" : "✗"} ${r.name}${!r.ok && r.detail ? `\n    ${r.detail}` : ""}`);
}
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
