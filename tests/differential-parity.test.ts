/**
 * Standalone differential & invariant parity suite:
 * Compares BOTH built dist/esm/core/index.js AND dist/cjs/core/index.js against:
 * 1) All 71 frozen baseline snapshots captured from the reference implementation
 * 2) 60 deterministic seeded random loans asserting ESM === CJS exact equality
 *    and exact schedule reconciliation invariants
 * 3) 101 Solar Hijri (Jalali) years (1350..1450) ESM === CJS parity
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

function normalizeForJson(value: unknown): unknown {
  return JSON.parse(JSON.stringify(value));
}

function invoke(mod: typeof esmPkg, fn: string, args: unknown[]) {
  const realArgs = args.map((a) =>
    a === "__NAN__" ? Number.NaN : a === "__UNDEFINED__" ? undefined : a
  );
  switch (fn) {
    case "equal":
      return mod.calculateEqualInstallments(realArgs[0] as number, realArgs[1] as number, realArgs[2] as number, realArgs[3] as never);
    case "qarz":
      return mod.calculateQarzAlHasaneh(realArgs[0] as number, realArgs[1] as number, realArgs[2] as number, realArgs[3] as never, realArgs[4] as boolean, realArgs[5] as never);
    case "commercial":
      return mod.calculateCommercialAnnuity(realArgs[0] as number, realArgs[1] as number, realArgs[2] as number, realArgs[3] as never, realArgs[4] as boolean);
    case "stepped":
      return mod.calculateSteppedInstallments(realArgs[0] as number, realArgs[1] as number, realArgs[2] as number, realArgs[3] as number, realArgs[4] as boolean, realArgs[5] as never);
    case "early_settlement":
      return mod.calculateEarlySettlement(realArgs[0] as number, realArgs[1] as number, realArgs[2] as number, realArgs[3] as number, realArgs[4] as never);
    case "marriage":
      return mod.calculateMarriageLoan(realArgs[0] as never, realArgs[1] as never);
    case "overdue_penalty":
      return mod.calculateOverduePenalty(realArgs[0] as number, realArgs[1] as number, realArgs[2] as number, realArgs[3] as number | undefined, realArgs[4] as 365 | 366, realArgs[5] as never);
    default:
      throw new Error(`Unknown fn: ${fn}`);
  }
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let passed = 0;

// 1. Frozen baseline parity (ESM + CJS)
for (const tc of baseline.direct) {
  const esmRes = normalizeForJson(invoke(esmPkg, tc.fn, tc.args));
  const cjsRes = normalizeForJson(invoke(cjsPkg, tc.fn, tc.args));
  const exp = normalizeForJson(tc.expected);
  assert.deepEqual(esmRes, exp, `ESM mismatch on baseline case: ${tc.id}`);
  assert.deepEqual(cjsRes, exp, `CJS mismatch on baseline case: ${tc.id}`);
  passed++;
}

// 2. Seeded randomized ESM === CJS parity + schedule reconciliation invariants
const rng = mulberry32(20261226);
const randInt = (min: number, max: number) => min + Math.floor(rng() * (max - min + 1));

let randomCases = 0;
for (let i = 0; i < 60; i++) {
  const principal = randInt(1, 10_000) * 100_000 + randInt(0, 999);
  const bucket = i % 5;

  let fn: string;
  let args: unknown[];

  if (bucket === 0) {
    const rate = Math.round(rng() * 30 * 100) / 100;
    const months = randInt(1, 240);
    const contracts = ["morabaha", "installment_sale", "joaleh"];
    fn = "equal";
    args = [principal, rate, months, { includeSchedule: true, contractType: contracts[randInt(0, 2)] }];
  } else if (bucket === 1) {
    const rate = Math.round(rng() * 4 * 100) / 100;
    const method = i % 2 === 0 ? "equal_monthly" : "annual_11m";
    const months = method === "annual_11m" && i % 4 === 1 ? randInt(1, 10) * 12 : randInt(1, 120);
    const policy = i % 3 === 0 ? "restrict" : "illustrative_prorated";
    fn = "qarz";
    args = [principal, rate, months, method, true, { partialYearPolicy: policy }];
  } else if (bucket === 2) {
    fn = "stepped";
    args = [principal, randInt(5, 25), randInt(12, 120), randInt(0, 25), true, "morabaha"];
  } else if (bucket === 3) {
    const isQarz = i % 2 === 0;
    const rate = isQarz ? randInt(0, 4) : randInt(5, 23);
    const months = randInt(6, 120);
    const settled = randInt(1, months - 1);
    const opts = isQarz
      ? { contractType: "qarz_al_hasaneh", qarzMethod: i % 4 === 0 ? "annual_11m" : "equal_monthly" }
      : { contractType: "morabaha" };
    fn = "early_settlement";
    args = [principal, rate, months, settled, opts];
  } else {
    const isQarz = i % 2 === 0;
    const overdue = randInt(100_000, 50_000_000);
    const daysInYear = i % 3 === 0 ? 366 : 365;
    if (isQarz) {
      fn = "overdue_penalty";
      args = [overdue, randInt(0, 4), randInt(0, 900), undefined, daysInYear, { contractType: "qarz_al_hasaneh" }];
    } else if (i % 4 === 1) {
      fn = "overdue_penalty";
      args = [overdue, randInt(5, 23), randInt(1, 59), undefined, daysInYear, { contractType: "morabaha" }];
    } else {
      const startDay = randInt(1, 28);
      const startMonth = randInt(1, 6);
      const dueStr = `1404/${String(startMonth).padStart(2, "0")}/${String(startDay).padStart(2, "0")}`;
      const assessYear = startMonth <= 3 ? 1405 : 1406;
      const assessStr = `${assessYear}/${String(randInt(1, 12)).padStart(2, "0")}/${String(randInt(1, 28)).padStart(2, "0")}`;
      const d1 = esmPkg.parseJalaliDate(dueStr)!;
      const d2 = esmPkg.parseJalaliDate(assessStr)!;
      const elapsed = esmPkg.diffJalaliDays(d1, d2);
      fn = "overdue_penalty";
      args = [overdue, randInt(5, 23), elapsed, undefined, daysInYear, { contractType: "morabaha", dueDateJalali: dueStr, assessmentDateJalali: assessStr }];
    }
  }

  const esmRaw = invoke(esmPkg, fn, args) as esmPkg.LoanCalculationResult;
  const cjsRaw = invoke(cjsPkg, fn, args) as esmPkg.LoanCalculationResult;
  assert.deepEqual(normalizeForJson(esmRaw), normalizeForJson(cjsRaw), `ESM/CJS mismatch #${i} (${fn})`);

  if (fn !== "overdue_penalty" && !esmRaw.errorCode && esmRaw.amortizationSchedule?.length) {
    const sumPrincipal = esmRaw.amortizationSchedule.reduce((s, r) => s + r.principalPortion, 0);
    const sumInterest = esmRaw.amortizationSchedule.reduce((s, r) => s + r.interestPortion, 0);
    const sumPayment = esmRaw.amortizationSchedule.reduce((s, r) => s + r.payment, 0);
    assert.equal(sumPrincipal, esmRaw.principalToman, `Principal reconciliation failed #${i} (${fn})`);
    assert.equal(sumInterest, esmRaw.totalInterestToman, `Interest reconciliation failed #${i} (${fn})`);
    assert.equal(sumPayment, esmRaw.totalPaymentToman, `Payment reconciliation failed #${i} (${fn})`);
    assert.equal(esmRaw.amortizationSchedule.at(-1)?.remainingBalance, 0, `Ending balance non-zero #${i} (${fn})`);
  }
  randomCases++;
}

// 3. Explicit excluded-symbol check
assert.equal("calculateScoreTransferLoan" in esmPkg, false, "ESM must not export calculateScoreTransferLoan");
assert.equal("calculateScoreTransferLoan" in cjsPkg, false, "CJS must not export calculateScoreTransferLoan");
assert.equal("IrrSolverStatus" in esmPkg, false, "ESM must not export IrrSolverStatus");

// 4. Jalali year parity checks (1350..1450)
for (let y = 1350; y <= 1450; y++) {
  assert.equal(esmPkg.isJalaliLeapYear(y), cjsPkg.isJalaliLeapYear(y));
  assert.equal(esmPkg.getJalaliMonthLength(y, 12), cjsPkg.getJalaliMonthLength(y, 12));
}

console.log(`PASS differential-parity: ${passed} baseline cases + ${randomCases} seeded random cases (ESM/CJS exact parity & reconciliation) + 101 Jalali year parity checks.`);
