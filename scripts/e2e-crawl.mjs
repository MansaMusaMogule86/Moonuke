// Crawl every static page as each role and fail on server errors, page crashes or
// browser console errors. Catches broken dashboard pages the flow suites don't visit.
// Requires a freshly seeded DB and a running server.
//   BASE=http://localhost:3000 node scripts/e2e-crawl.mjs
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { freshCode, DEV_OWNER_TOTP_SECRET, devTotpSecretFor } from "./lib/totp.mjs";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const BASE = process.env.BASE ?? "http://localhost:3000";
const PW = "divafans-dev-password";
let pass = 0, fail = 0;
const check = (name, ok, detail = "") => {
  ok ? pass++ : fail++;
  console.log(`${ok ? "✓" : "✗"} ${name}${!ok && detail ? `\n    ${detail}` : ""}`);
};

// Every page route without a dynamic segment, plus a few seeded dynamic ones.
const routes = [];
(function walk(dir, segs) {
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    if (fs.statSync(p).isDirectory()) walk(p, /^\(.*\)$/.test(f) ? segs : [...segs, f]);
    else if (/^page\.tsx?$/.test(f) && !segs.some((s) => s.startsWith("[")) && !segs.includes("api")) routes.push("/" + segs.join("/"));
  }
})("src/app", []);
routes.push("/c/isadora", "/join/isadora");

const browser = await chromium.launch();
async function session(email, secret) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  if (email) {
    await page.goto(`${BASE}/signin`);
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(PW);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL((u) => !u.pathname.startsWith("/signin") || u.pathname === "/signin/verify");
    if (page.url().includes("/signin/verify")) {
      await page.getByLabel("Code").fill(await freshCode(secret ?? devTotpSecretFor(email)));
      await page.getByRole("button", { name: "Verify" }).click();
      await page.waitForURL((u) => !u.pathname.startsWith("/signin"));
    }
  }
  return { ctx, page };
}

const roles = [
  ["public", null],
  ["fan", "nocturne@divafans.test"],
  ["creator", "isadora@divafans.test"],
  ["owner (house)", "owner@divafans.test", DEV_OWNER_TOTP_SECRET],
  ["platform owner", "kael.owner@divafans.test"],
];
for (const [role, email, secret] of roles) {
  const { ctx, page } = await session(email, secret);
  for (const route of routes) {
    const errors = [];
    const onConsole = (m) => m.type() === "error" && errors.push(`console: ${m.text().slice(0, 160)}`);
    const onPageError = (e) => errors.push(`pageerror: ${String(e).slice(0, 160)}`);
    page.on("console", onConsole);
    page.on("pageerror", onPageError);
    let status = 0;
    try {
      const res = await page.goto(`${BASE}${route}`, { waitUntil: "load", timeout: 30_000 });
      status = res?.status() ?? 0;
      await page.waitForTimeout(300);
    } catch (e) {
      errors.push(`navigation: ${String(e).slice(0, 160)}`);
    }
    page.off("console", onConsole);
    page.off("pageerror", onPageError);
    // 404 is the expected answer for routes a role may not see; it is never an error by itself.
    const expected404 = status === 404;
    const realErrors = errors.filter((e) => !(expected404 && /status of 404/.test(e)));
    check(`${role} ${route} → ${status}`, status > 0 && status < 500 && realErrors.length === 0, realErrors.join("\n    "));
  }
  await ctx.close();
}
await browser.close();
console.log(`\n${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
