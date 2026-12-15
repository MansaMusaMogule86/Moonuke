// Follow every link each role can see, with the site split over two addresses as in production
// (main site + CRM_HOST). Fails on dead links, server errors, page crashes, and links that drop a
// signed-in person on a sign-in page. The other suites run on one address and can't see those.
// Needs a production build and a freshly seeded DATABASE_URL; starts its own server.
//   node scripts/e2e-links.mjs
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import net from "node:net";
import { freshCode, devTotpSecretFor } from "./lib/totp.mjs";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const { Client } = require("pg");

const PW = "divafans-dev-password";
const port = await new Promise((res) => {
  const s = net.createServer().listen(0, () => {
    const p = s.address().port;
    s.close(() => res(p));
  });
});
const MAIN = `http://localhost:${port}`;
const CRM = `http://crm.localhost:${port}`;
// The app writes its CRM address as https without a port; locally that is this server.
const local = (url) => url.replace(/^https:\/\/crm\.localhost(?=\/|$)/, CRM);

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => {
  ok ? pass++ : fail++;
  console.log(`${ok ? "✓" : "✗"} ${name}${!ok && detail ? `\n    ${detail}` : ""}`);
};

const server = spawn(process.execPath, [require.resolve("next/dist/bin/next"), "start", "-p", String(port), "-H", "0.0.0.0"], {
  env: { ...process.env, NODE_ENV: "production", APP_URL: MAIN, CRM_HOST: "crm.localhost" },
  stdio: "ignore",
});
const db = new Client({ connectionString: process.env.DATABASE_URL });
let browser;
try {
  await db.connect();
  let up = false;
  for (let i = 0; i < 120 && !up; i++) {
    up = await fetch(`${MAIN}/api/health`).then((r) => r.ok, () => false);
    if (!up) await new Promise((r) => setTimeout(r, 500));
  }
  check("two-address server started", up);
  if (!up) throw new Error("server did not start");
  browser = await chromium.launch();

  // Redirects to https://crm.localhost can't load here, so follow redirects by hand.
  async function open(page, url) {
    for (let hop = 0; hop < 8; hop++) {
      // Node can't resolve crm.localhost everywhere: ask localhost and name the address in the header, as the proxy does.
      const u = new URL(url);
      const cookie = (await page.context().cookies()).filter((c) => c.domain === u.hostname).map((c) => `${c.name}=${c.value}`).join("; ");
      const r = await fetch(MAIN + u.pathname + u.search, { redirect: "manual", headers: { cookie, "x-forwarded-host": u.host } });
      await r.body?.cancel();
      const to = r.status >= 300 && r.status < 400 ? r.headers.get("location") : null;
      if (!to) break;
      url = local(new URL(to, url).href);
    }
    const res = await page.goto(url, { waitUntil: "load", timeout: 30_000 });
    await page.waitForTimeout(250);
    return res?.status() ?? 0;
  }

  const roles = [
    ["visitor", null, MAIN, "/"],
    ["fan", "nocturne@divafans.test", MAIN, "/home"],
    ["creator", "isadora@divafans.test", MAIN, "/studio"],
    ["owner", "kael.owner@divafans.test", CRM, "/crm"],
  ];
  for (const [role, email, base, start] of roles) {
    await db.query("delete from app.rate_limits");
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    if (email) {
      await page.goto(`${base}/signin`);
      await page.getByLabel("Email").fill(email);
      await page.getByLabel("Password").fill(PW);
      await page.getByRole("button", { name: "Sign in" }).click();
      await page.waitForURL((u) => !u.pathname.startsWith("/signin") || u.pathname === "/signin/verify");
      if (page.url().includes("/signin/verify")) {
        await page.getByLabel("Code").fill(await freshCode(devTotpSecretFor(email)));
        await page.getByRole("button", { name: "Verify" }).click();
        await page.waitForURL((u) => !u.pathname.startsWith("/signin"));
      }
    }

    const queue = [[`${base}${start}`, "start page"]];
    const seen = new Set([queue[0][0]]);
    const perShape = new Map(); // /c/x, /messages/<id>: a few of each are enough
    const problems = [];
    let visited = 0;
    while (queue.length) {
      const [url, from] = queue.shift();
      const errors = [];
      const onConsole = (m) => m.type() === "error" && errors.push(m.text().slice(0, 200));
      const onPageError = (e) => errors.push(String(e).slice(0, 200));
      page.on("console", onConsole);
      page.on("pageerror", onPageError);
      let status = 0;
      try {
        status = await open(page, url);
      } catch (e) {
        errors.push(String(e).slice(0, 200));
      }
      page.off("console", onConsole);
      page.off("pageerror", onPageError);
      visited++;
      const at = new URL(page.url());
      if (status >= 400 || status === 0) problems.push(`${status} ${url}  (linked from ${from}) ${errors.join(" | ")}`);
      else if (email && at.pathname.startsWith("/signin")) problems.push(`lands on sign-in: ${url}  (linked from ${from})`);
      else if (errors.length) problems.push(`${url}: ${errors.join(" | ")}`);
      if (status >= 400 || status === 0) continue;

      for (const href of await page.locator("a[href]").evaluateAll((as) => as.map((a) => a.href))) {
        const u = new URL(local(href));
        u.hash = "";
        if (![MAIN, CRM].includes(u.origin) || u.pathname.startsWith("/api/") || seen.has(u.href)) continue;
        const shape = u.host + u.pathname.replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/g, ":id").replace(/^\/c\/[^/]+/, "/c/:name") + [...u.searchParams.keys()].sort();
        const n = perShape.get(shape) ?? 0;
        seen.add(u.href);
        if (n >= 4) continue;
        perShape.set(shape, n + 1);
        queue.push([u.href, at.pathname]);
      }
    }
    check(`${role}: every link works (${visited} pages)`, problems.length === 0 && visited > 3, problems.join("\n    ") || `only ${visited} pages reached`);
    await ctx.close();
  }
} finally {
  await browser?.close();
  await db.end().catch(() => {});
  server.kill();
}
console.log(`\n${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
