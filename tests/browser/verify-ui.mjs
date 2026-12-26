/**
 * Headless Chromium UI parity verification for open-loan-calculator/react + styles.css.
 * Bundles tests/browser/harness.tsx with esbuild, serves over 127.0.0.1 ephemeral port,
 * verifies RTL Persian & LTR English rendering, all 4 tabs, schedule toggle, keyboard
 * navigation, onApply callback, responsive overflow, and zero console/page errors.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pkgRoot = path.resolve(__dirname, "..", "..");
const outDir =
  process.env.OLC_BROWSER_OUT ||
  path.join(os.tmpdir(), "open-loan-calculator-browser-verify");
fs.mkdirSync(outDir, { recursive: true });

const req = createRequire(path.join(pkgRoot, "package.json"));
const { chromium } = req("playwright");
const esbuildBin = path.join(pkgRoot, "node_modules", "esbuild", "bin", "esbuild");

const bundlePath = path.join(outDir, "harness.js");
execFileSync(
  process.execPath,
  [
    esbuildBin,
    path.join(pkgRoot, "tests", "browser", "harness.tsx"),
    "--bundle",
    "--format=esm",
    "--platform=browser",
    "--jsx=automatic",
    `--outfile=${bundlePath}`,
  ],
  { stdio: "inherit", cwd: pkgRoot }
);

const cssContent = fs.readFileSync(path.join(pkgRoot, "dist", "styles.css"), "utf8");
const jsContent = fs.readFileSync(bundlePath, "utf8");

const html = `<!doctype html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>open-loan-calculator UI Test</title>
  <link rel="stylesheet" href="/styles.css" />
  <style>
    body { margin: 0; background: #f8fafc; font-family: Tahoma, "Segoe UI", system-ui, sans-serif; }
  </style>
</head>
<body>
  <div id="root"></div>
  <script type="module" src="/harness.js"></script>
</body>
</html>`;

const server = http.createServer((request, response) => {
  if (request.url === "/styles.css") {
    response.writeHead(200, { "content-type": "text/css; charset=utf-8" });
    response.end(cssContent);
    return;
  }
  if (request.url === "/harness.js") {
    response.writeHead(200, { "content-type": "text/javascript; charset=utf-8" });
    response.end(jsContent);
    return;
  }
  response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  response.end(html);
});

await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const { port } = server.address();
const baseUrl = `http://127.0.0.1:${port}/`;

// Import built core engine to cross-check rendered UI figures
const core = await import(new URL(`file:///${path.join(pkgRoot, "dist", "esm", "core", "index.js").replace(/\\/g, "/")}`).href);

let browser;
try {
  browser = await chromium.launch({ headless: true });
} catch {
  try {
    browser = await chromium.launch({ headless: true, channel: "chrome" });
  } catch {
    browser = await chromium.launch({ headless: true, channel: "msedge" });
  }
}
const consoleErrors = [];
const pageErrors = [];

try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => pageErrors.push(err.message));

  await page.goto(baseUrl, { waitUntil: "networkidle" });
  await page.waitForSelector(".olc-root");

  // 1. Default RTL Equal tab (300M, 18%, 36m)
  const expectedEq = core.calculateEqualInstallments(300_000_000, 18, 36, { includeSchedule: true, contractType: "morabaha" });
  const heroTextFa = await page.locator(".olc-metric-value").textContent();
  assert.equal(heroTextFa?.trim(), core.formatToman(expectedEq.monthlyPayment));
  assert.equal(await page.locator(".olc-root").getAttribute("dir"), "rtl");
  assert.equal(await page.locator('[role="tab"]').count(), 4);

  // Confirm score_transfer is NOT in DOM
  const bodyText = await page.textContent("body");
  assert.equal(/score_transfer|خرید امتیاز/i.test(bodyText || ""), false);

  // Confirm zero horizontal overflow on desktop
  const desktopOverflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  assert.equal(desktopOverflow, false, "Unexpected desktop horizontal overflow");
  await page.screenshot({ path: path.join(outDir, "rtl-equal-desktop.png"), fullPage: true });

  // 2. Schedule toggle (36 rows)
  await page.locator(".olc-schedule-toggle").click();
  await page.waitForSelector(".olc-table tbody tr");
  assert.equal(await page.locator(".olc-table tbody tr").count(), 36);

  // 3. onApply callback
  await page.locator(".olc-cta").click();
  const applied = JSON.parse((await page.locator("#applied-output").textContent()) || "{}");
  assert.deepEqual(applied, {
    amount: 300_000_000,
    rate: 18,
    term: 36,
    contractType: "morabaha",
  });

  // 4. Keyboard ArrowLeft moves to Stepped tab in RTL
  const equalTab = page.locator('[role="tab"]').nth(0);
  await equalTab.focus();
  await page.keyboard.press("ArrowLeft");
  await page.waitForTimeout(100);
  const steppedSelected = await page.locator('[role="tab"]').nth(1).getAttribute("aria-selected");
  assert.equal(steppedSelected, "true");
  const expectedStepped = core.calculateSteppedInstallments(300_000_000, 18, 36, 10, true, "morabaha");
  assert.equal((await page.locator(".olc-metric-value").textContent())?.trim(), core.formatToman(expectedStepped.firstMonthPayment));

  // 5. Early settlement tab
  await page.locator('[role="tab"]').nth(2).click();
  const expectedEs = core.calculateEarlySettlement(300_000_000, 18, 36, 12, { contractType: "morabaha" });
  assert.equal((await page.locator(".olc-metric-value").textContent())?.trim(), core.formatToman(expectedEs.settlementPayableAmountToman));

  // 6. Marriage tab (default standard_300 annual_11m, then couple_600)
  await page.locator('[role="tab"]').nth(3).click();
  const expectedM300 = core.calculateMarriageLoan("standard_300", "annual_11m");
  assert.equal((await page.locator(".olc-metric-value").textContent())?.trim(), core.formatToman(expectedM300.monthlyPayment));
  await page.locator(".olc-tier-btn").nth(2).click();
  const expectedM600 = core.calculateMarriageLoan("couple_600", "annual_11m");
  assert.equal((await page.locator(".olc-metric-value").textContent())?.trim(), core.formatToman(expectedM600.monthlyPayment));
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(outDir, "rtl-marriage-desktop.png"), fullPage: true });

  // 7. Toggle English LTR mode
  await page.locator("#toggle-en").click();
  assert.equal(await page.locator(".olc-root").getAttribute("dir"), "ltr");
  assert.equal((await page.locator(".olc-metric-value").textContent())?.trim(), core.formatCurrency(expectedM600.monthlyPayment, "Toman", "en-US"));
  await page.locator('[role="tab"]').nth(0).click();
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(outDir, "ltr-equal-desktop.png"), fullPage: true });
  const ltrBody = await page.locator(".olc-root").textContent();
  assert.equal(/[\u0600-\u06FF]/.test(ltrBody || ""), false, "LTR en-US view must not leak Persian text");

  // 8. Verify LTR keyboard ArrowRight moves forward
  await page.locator('[role="tab"]').nth(0).focus();
  await page.keyboard.press("ArrowRight");
  assert.equal(await page.locator('[role="tab"]').nth(1).getAttribute("aria-selected"), "true");

  // 9. Mobile 390x844 overflow check
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator("#toggle-fa").click();
  await page.locator('[role="tab"]').nth(0).click();
  await page.waitForTimeout(100);
  const mobileOverflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  assert.equal(mobileOverflow, false, "Unexpected mobile horizontal overflow");
  await page.screenshot({ path: path.join(outDir, "rtl-equal-mobile.png"), fullPage: true });

  assert.equal(consoleErrors.length, 0, `Console errors: ${consoleErrors.join("; ")}`);
  assert.equal(pageErrors.length, 0, `Page errors: ${pageErrors.join("; ")}`);

  console.log("PASS browser-ui: RTL/LTR, all 4 tabs exact parity, 36-row schedule, keyboard nav, onApply, desktop+mobile zero overflow, 0 errors.");
} finally {
  await browser.close();
  server.close();
}
