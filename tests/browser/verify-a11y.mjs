/**
 * Standalone WCAG 2.1 A/AA accessibility, focus visibility, live-region,
 * RTL/LTR localization, and responsive overflow check using declared
 * devDependencies (playwright, axe-core, esbuild via tsx).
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
  path.join(os.tmpdir(), "open-loan-calculator-a11y-verify");
fs.mkdirSync(outDir, { recursive: true });

const req = createRequire(path.join(pkgRoot, "package.json"));
const { chromium } = req("playwright");
const axePath = req.resolve("axe-core/axe.min.js");
const axeSrc = fs.readFileSync(axePath, "utf8");
const esbuildBin = path.join(pkgRoot, "node_modules", "esbuild", "bin", "esbuild");

const harnessPath = path.join(outDir, "a11y-harness.tsx");
const bundlePath = path.join(outDir, "a11y-harness.js");
const reactEntry = path.join(pkgRoot, "dist", "esm", "react", "index.js").replace(/\\/g, "/");

fs.writeFileSync(
  harnessPath,
  `
import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { LoanCalculator } from "${reactEntry}";

function App() {
  const [lang, setLang] = useState<"fa" | "en">("fa");
  const [mode, setMode] = useState<"normal" | "unrep">("normal");
  return (
    <main>
      <h1 style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clipPath: "inset(50%)", whiteSpace: "nowrap" }}>
        OpenLoan Calculator Accessibility Test
      </h1>
      <button id="sw-en" onClick={() => setLang("en")}>EN</button>
      <button id="sw-fa" onClick={() => setLang("fa")}>FA</button>
      <button id="sw-unrep" onClick={() => setMode("unrep")}>UNREP</button>
      <LoanCalculator
        key={mode}
        dir={lang === "fa" ? "rtl" : "ltr"}
        locale={lang === "fa" ? "fa-IR" : "en-US"}
        initialAmount={mode === "unrep" ? 100_000_000_000 : 300_000_000}
        initialRate={mode === "unrep" ? 90 : 18}
        initialMonths={mode === "unrep" ? 360 : 36}
        maxAmount={100_000_000_000}
        minAmount={1}
      />
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
`
);

execFileSync(
  process.execPath,
  [
    esbuildBin,
    harnessPath,
    "--bundle",
    "--format=esm",
    "--platform=browser",
    "--jsx=automatic",
    `--outfile=${bundlePath}`,
  ],
  { stdio: "inherit", cwd: pkgRoot, env: { ...process.env, NODE_PATH: path.join(pkgRoot, "node_modules") } }
);

const css = fs.readFileSync(path.join(pkgRoot, "dist", "styles.css"), "utf8");
const js = fs.readFileSync(bundlePath, "utf8");
const html = `<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>open-loan-calculator a11y</title><link rel="stylesheet" href="/s.css"><style>body{margin:0;background:#f8fafc;font-family:Tahoma,system-ui,sans-serif;}</style></head><body><div id="root"></div><script type="module" src="/h.js"></script></body></html>`;

const server = http.createServer((request, response) => {
  if (request.url === "/s.css") {
    response.writeHead(200, { "content-type": "text/css; charset=utf-8" });
    response.end(css);
    return;
  }
  if (request.url === "/h.js") {
    response.writeHead(200, { "content-type": "text/javascript; charset=utf-8" });
    response.end(js);
    return;
  }
  response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  response.end(html);
});

await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const baseUrl = `http://127.0.0.1:${server.address().port}/`;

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

try {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  const consoleErrors = [];
  const pageErrors = [];
  page.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text()); });
  page.on("pageerror", (e) => pageErrors.push(e.message));

  await page.goto(baseUrl, { waitUntil: "networkidle" });
  await page.waitForSelector(".olc-root");
  await page.addScriptTag({ content: axeSrc });

  // 1. Landmark semantics & keyboard focus visibility
  const rootTag = await page.evaluate(() => document.querySelector(".olc-root")?.tagName);
  assert.equal(rootTag, "SECTION", "Expected .olc-root to use semantic <section> landmark");

  await page.locator('[role="tab"]').nth(0).focus();
  await page.keyboard.press("ArrowLeft");
  await page.waitForTimeout(100);
  const focusStyle = await page.evaluate(() => {
    const el = document.activeElement;
    const cs = el ? getComputedStyle(el) : null;
    return { tag: el?.tagName, role: el?.getAttribute("role"), outlineWidth: cs?.outlineWidth, boxShadow: cs?.boxShadow };
  });
  assert.equal(focusStyle.role, "tab");
  assert.ok(focusStyle.outlineWidth !== "0px" || focusStyle.boxShadow !== "none", "Expected visible focus indicator");

  // 2. Open schedule and assert scrollable region attributes
  await page.locator('[role="tab"]').nth(0).click();
  await page.locator(".olc-schedule-toggle").click();
  await page.waitForSelector(".olc-table tbody tr");
  const scrollAttrs = await page.evaluate(() =>
    Array.from(document.querySelectorAll(".olc-table-scroll")).map((el) => ({
      role: el.getAttribute("role"),
      tabIndex: el.getAttribute("tabindex"),
      ariaLabel: el.getAttribute("aria-label"),
    }))
  );
  assert.ok(scrollAttrs.length >= 1);
  for (const attr of scrollAttrs) {
    assert.equal(attr.role, "region");
    assert.equal(attr.tabIndex, "0");
    assert.ok(attr.ariaLabel && attr.ariaLabel.length > 0);
  }

  // 3. axe-core WCAG 2.1 A/AA across 4 scenarios (0 violations AND 0 aria-prohibited-attr incomplete)
  const results = [];
  for (const [name, fn] of [
    ["rtl-equal-schedule-open", async () => { await page.waitForTimeout(500); }],
    ["rtl-marriage", async () => { await page.locator('[role="tab"]').nth(3).click(); await page.waitForTimeout(500); }],
    ["ltr-early-settlement", async () => { await page.locator("#sw-en").click(); await page.locator('[role="tab"]').nth(2).click(); await page.waitForTimeout(500); }],
    ["ltr-unrepresentable-error", async () => { await page.locator("#sw-unrep").click(); await page.waitForTimeout(800); }],
  ]) {
    await fn();
    const res = await page.evaluate(async () => {
      const r = await window.axe.run(document.querySelector(".olc-root"), {
        runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] },
      });
      return {
        passes: r.passes.length,
        incomplete: r.incomplete.map((i) => ({ id: i.id, nodes: i.nodes.length })),
        violations: r.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length })),
      };
    });
    assert.equal(res.violations.length, 0, `axe violations in ${name}: ${JSON.stringify(res.violations)}`);
    assert.equal(
      res.incomplete.some((i) => i.id === "aria-prohibited-attr"),
      false,
      `aria-prohibited-attr must be resolved in ${name}`
    );
    results.push({ scenario: name, ...res });
  }

  // 4. Live region + zero Persian leak in EN unrepresentable error
  const errBox = (await page.locator(".olc-error-box").textContent()) || "";
  const liveText = (await page.locator('[role="status"]').textContent()) || "";
  assert.ok(errBox.length > 0 && /5%/.test(errBox), "Expected EN error box to reference 5% distortion policy");
  assert.equal(/[\u0600-\u06FF]/.test(errBox), false, "EN error box must not contain Persian characters");
  assert.equal(/[\u0600-\u06FF]/.test(liveText), false, "EN live region must not contain Persian characters");

  // 5. Switch back to FA and verify localized error
  await page.locator("#sw-fa").click();
  await page.waitForTimeout(800);
  const faErrBox = (await page.locator(".olc-error-box").textContent()) || "";
  assert.ok(/[\u0600-\u06FF]/.test(faErrBox), "FA error box must render localized Persian text");

  // 6. Responsive zero overflow across 1280, 768, 390
  for (const [label, w, h] of [["desktop", 1280, 900], ["tablet", 768, 1024], ["mobile", 390, 844]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(100);
    const ov = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    assert.equal(ov, false, `Unexpected horizontal overflow on ${label}`);
  }

  assert.equal(consoleErrors.length, 0, `Console errors: ${consoleErrors.join("; ")}`);
  assert.equal(pageErrors.length, 0, `Page errors: ${pageErrors.join("; ")}`);

  console.log(JSON.stringify({ status: "PASS", scenarios: results, focusStyle, scrollRegions: scrollAttrs.length }, null, 2));
} finally {
  await browser.close();
  server.close();
}
