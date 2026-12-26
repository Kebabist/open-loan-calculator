/**
 * API parity suite:
 * Verifies calculateLoan() (ESM & CJS) matches captured canonical /api/calculator snapshots
 * across active modes, Persian/Arabic digit parsing, validation errors, aliases, and 403 compliance block.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import * as esmPkg from "../dist/esm/core/index.js";

const require = createRequire(import.meta.url);
const cjsPkg = require("../dist/cjs/core/index.js");

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const snapshotPath = path.resolve(__dirname, "baseline", "reference-snapshots.json");
const baseline = JSON.parse(fs.readFileSync(snapshotPath, "utf8"));

function mapGetUrlToInput(urlStr: string): esmPkg.CalculatorInput {
  const sp = new URL(urlStr).searchParams;
  const numOrStr = (k: string) => (sp.has(k) ? sp.get(k)! : undefined);
  const input: esmPkg.CalculatorInput = {
    mode: sp.get("mode") ?? "equal",
    contractType: (sp.get("contractType") ?? undefined) as esmPkg.ContractType | undefined,
    qarzMethod: (sp.get("qarzMethod") ?? undefined) as esmPkg.QarzMethod | undefined,
    principalToman: numOrStr("principal") ?? numOrStr("amount"),
    annualRatePercent: numOrStr("rate"),
    termMonths: numOrStr("term") ?? numOrStr("months"),
    annualStepPercent: numOrStr("step"),
    settledAtMonth: numOrStr("settled"),
    tier: (sp.get("tier") ?? undefined) as esmPkg.MarriageTier | undefined,
    includeSchedule: sp.get("schedule") === "true",
    allowIllustrativePartialYear: sp.get("allowIllustrativePartialYear") === "true",
    lateDays: numOrStr("lateDays"),
    daysInYear: numOrStr("daysInYear"),
    penaltyBaseType: (sp.get("penaltyBaseType") ?? undefined) as esmPkg.PenaltyBaseType | undefined,
    dueDateJalali: sp.has("dueDateJalali") ? sp.get("dueDateJalali")! : undefined,
    assessmentDateJalali: sp.has("assessmentDateJalali") ? sp.get("assessmentDateJalali")! : undefined,
    paymentDateJalali: sp.has("paymentDateJalali") ? sp.get("paymentDateJalali")! : undefined,
    nextDueDateJalali: sp.has("nextDueDateJalali") ? sp.get("nextDueDateJalali")! : undefined,
  };
  if (sp.has("overdueAmountToman")) input.overdueAmountToman = sp.get("overdueAmountToman")!;
  if (sp.has("overdueAmount")) input.overdueAmount = sp.get("overdueAmount")!;
  if (sp.has("overdueBaseToman")) input.overdueBaseToman = sp.get("overdueBaseToman")!;
  return input;
}

let verified = 0;
let httpOnlySkipped = 0;

for (const tc of baseline.api) {
  // Two HTTP query-string transport checks (400 missing query param, boolean string "yes" parser)
  // belong strictly to the HTTP adapter layer rather than the typed JS library function.
  if (tc.id === "get-missing-principal-400" || tc.id === "get-invalid-bool-422") {
    httpOnlySkipped++;
    continue;
  }

  const input = tc.method === "POST" ? tc.body : mapGetUrlToInput(tc.url);
  const esmRes = esmPkg.calculateLoan(input);
  const cjsRes = cjsPkg.calculateLoan(input);

  assert.equal(esmRes.status, tc.status, `ESM status mismatch on ${tc.id}`);
  assert.equal(cjsRes.status, tc.status, `CJS status mismatch on ${tc.id}`);

  if (tc.status === 200) {
    assert.equal(esmRes.ok, true);
    assert.equal(cjsRes.ok, true);
    assert.deepEqual(
      JSON.parse(JSON.stringify(esmRes.calculation)),
      JSON.parse(JSON.stringify(tc.response.calculation)),
      `ESM calculation mismatch on ${tc.id}`
    );
    assert.deepEqual(
      JSON.parse(JSON.stringify(cjsRes.calculation)),
      JSON.parse(JSON.stringify(tc.response.calculation)),
      `CJS calculation mismatch on ${tc.id}`
    );
  } else {
    assert.equal(esmRes.ok, false);
    assert.equal(cjsRes.ok, false);
    assert.equal(esmRes.errorCode, tc.response.errorCode, `ESM errorCode mismatch on ${tc.id}`);
    assert.equal(cjsRes.errorCode, tc.response.errorCode, `CJS errorCode mismatch on ${tc.id}`);
    assert.equal(esmRes.error, tc.response.error, `ESM error message mismatch on ${tc.id}`);
  }
  verified++;
}

// Verify strict parser edge cases directly
assert.equal(Number.isNaN(esmPkg.parseStrictNumber("0x10", true)), true);
assert.equal(Number.isNaN(esmPkg.parseStrictNumber("0b101", true)), true);
assert.equal(Number.isNaN(esmPkg.parseStrictNumber("0o77", true)), true);
assert.equal(Number.isNaN(esmPkg.parseStrictNumber("1e7", true)), true);
assert.equal(esmPkg.parseStrictNumber("۳۰۰٬۰۰۰٬۰۰۰", true), 300_000_000);
assert.equal(esmPkg.parseStrictNumber("۱۸٫۵", false), 18.5);
assert.equal(esmPkg.parseStrictNumber("١٢٬٥٠٠", true), 12_500);

// Verify missing principal in library returns 422 cleanly
const missingPrincipal = esmPkg.calculateLoan({ mode: "equal", annualRatePercent: 18, termMonths: 12 });
assert.equal(missingPrincipal.ok, false);
assert.equal(missingPrincipal.status, 422);

// Verify runtime score_transfer variants always return 403 MODE_DISABLED_COMPLIANCE
for (const variant of ["score_transfer", " SCORE_TRANSFER ", "Score_Transfer\t"]) {
  const blocked = esmPkg.calculateLoan({ mode: variant, principalToman: 100_000_000, annualRatePercent: 4, termMonths: 12 });
  assert.equal(blocked.ok, false);
  assert.equal(blocked.status, 403);
  assert.equal(blocked.errorCode, "MODE_DISABLED_COMPLIANCE");
}

console.log(`PASS api-parity: ${verified} exact API snapshots matched (ESM & CJS) + ${httpOnlySkipped} HTTP-transport-only cases explicitly noted + parser & 403 compliance checks.`);
