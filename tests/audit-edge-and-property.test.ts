/**
 * Independent Audit Regression, Boundary, Property-Based, Metamorphic, Fuzz,
 * Jalali-ICU Exhaustive, and Security/DoS Test Suite.
 *
 * Seed: 20261227 (mulberry32 deterministic PRNG)
 * Targets BOTH built dist/esm/core/index.js AND dist/cjs/core/index.js.
 * Does NOT import production formulas to generate expected values.
 */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import * as esm from "../dist/esm/core/index.js";

const require = createRequire(import.meta.url);
const cjs = require("../dist/cjs/core/index.js") as typeof esm;

const SEED = 20261227;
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
const failed: Array<{ id: string; error: string }> = [];
const documentedLimitations: Array<{ id: string; note: string; observed: unknown }> = [];

function test(id: string, fn: () => void) {
  try {
    fn();
    passed++;
  } catch (err) {
    failed.push({ id, error: (err as Error).message });
  }
}

function recordLimitation(id: string, note: string, probe: () => unknown) {
  documentedLimitations.push({ id, note, observed: probe() });
}

// =========================================================================
// 1. decimal.ts primitives & F9 regressions
// =========================================================================
test("REG-DEC-01-sci-round-half-up", () => {
  assert.equal(esm.dFromNumber(5e-37), 1n);
  assert.equal(cjs.dFromNumber(5e-37), 1n);
  assert.equal(esm.dFromNumber(4e-37), 0n);
  assert.equal(esm.dFromNumber(-5e-37), -1n);
  assert.equal(esm.dFromNumber(-4e-37), 0n);
});

test("REG-DEC-02-roundToMultiple-invalid-unit", () => {
  assert.ok(Number.isNaN(esm.roundToMultiple(1234.4, 0)));
  assert.ok(Number.isNaN(esm.roundToMultiple(1234.4, -100)));
  assert.ok(Number.isNaN(esm.roundToMultiple(1234.4, Number.NaN)));
  assert.equal(esm.roundToMultiple(1234, 100), 1200);
  assert.equal(esm.roundToMultiple(1250, 100), 1300);
});

test("DEC-03-dRoundInt-half-away-from-zero", () => {
  const half = esm.DECIMAL_SCALE / 2n;
  assert.equal(esm.dRoundInt(half), 1);
  assert.equal(esm.dRoundInt(-half), -1);
  assert.equal(esm.dRoundInt(esm.DECIMAL_SCALE + half), 2);
  assert.equal(esm.dRoundInt(-(esm.DECIMAL_SCALE + half)), -2);
  assert.ok(Object.is(esm.dRoundInt(0n), 0));
});

test("DEC-04-error-guards", () => {
  assert.throws(() => esm.dDiv(esm.DECIMAL_SCALE, 0n));
  assert.throws(() => esm.dPow(esm.DECIMAL_SCALE, -1));
  assert.throws(() => esm.dPow(esm.DECIMAL_SCALE, 1.5));
  assert.throws(() => esm.dFromNumber(Number.NaN));
  assert.throws(() => esm.dFromNumber(Number.POSITIVE_INFINITY));
});

// =========================================================================
// 2. loan-math.ts numerical & validation regressions (F1-F4, F6, F11, F12)
// =========================================================================
test("REG-F1-extreme-annuity-unrepresentable-rejected", () => {
  // Large principal, high rate, long term (balloon, early payoff, >25% final-payment distortion)
  const mustRejectEqual: Array<[number, number, number]> = [
    [100_000_000_000, 70, 360],    // last=9.34B vs nom=5.83B (+60%)
    [100_000_000_000, 75, 360],    // last=12.88B vs nom=6.25B (+106%)
    [100_000_000_000, 78, 360],    // last=3.87B vs nom=6.50B (-40%)
    [100_000_000_000, 80, 360],    // zero-principal balloon (+100B)
    [100_000_000_000, 81, 360],    // zero-principal balloon (+100B)
    [100_000_000_000, 82, 360],    // early payoff leaving last=0 (-78.3B interest error)
    [100_000_000_000, 83, 360],    // zero-principal balloon (+100B)
    [100_000_000_000, 90, 360],    // zero-principal balloon (+100B)
    [100_000_000_000, 95, 360],    // zero-principal balloon (+100B)
    [100_000_000_000, 100, 360],   // zero-principal balloon (+100B)
    // Small principal, realistic or high rate, long term
    [1, 12, 12],                   // nom=0, 11 zero-principal months
    [10, 100, 360],                // nom=1, 359 zero-principal months, last=11
    [1_000, 4, 360],               // early payoff (29 empty tail months)
    [1_000, 18, 240],              // 239 zero-principal months, last=1015
    [10_000, 23, 360],             // 359 zero-principal months, last=10192
    [100_000, 23, 360],            // early payoff (5 empty tail months)
    [1_000_000, 23, 360],          // last=32151 vs nom=19187 (+68%)
  ];
  for (const [P, R, n] of mustRejectEqual) {
    const rE = esm.calculateEqualInstallments(P, R, n, { includeSchedule: true, contractType: "morabaha" });
    const rC = cjs.calculateEqualInstallments(P, R, n, { includeSchedule: true, contractType: "morabaha" });
    assert.equal(rE.errorCode, "INTEGER_ROUNDING_UNREPRESENTABLE", `equal(${P}, ${R}, ${n}) must reject`);
    assert.equal(rC.errorCode, "INTEGER_ROUNDING_UNREPRESENTABLE");
    const api = esm.calculateLoan({ mode: "equal", principalToman: P, annualRatePercent: R, termMonths: n, contractType: "morabaha" });
    assert.equal(api.ok, false);
    assert.equal(api.status, 422);
    if (!api.ok) assert.equal(api.errorCode, "INTEGER_ROUNDING_UNREPRESENTABLE");
  }

  // Stepped with step=0% must also reject distorted extreme rates consistently
  for (const [P, R, n] of [[100_000_000_000, 70, 360], [100_000_000_000, 75, 360]] as const) {
    const st = esm.calculateSteppedInstallments(P, R, n, 0, true, "morabaha");
    assert.equal(st.errorCode, "INTEGER_ROUNDING_UNREPRESENTABLE", `stepped(${P}, ${R}, ${n}, 0) must reject`);
  }

  // Realistic ceiling combinations & shorter high-rate loans remain accepted cleanly
  for (const [P, R, n] of [
    [100_000_000_000, 23, 360],
    [500_000_000, 23, 360],
    [100_000_000_000, 50, 360],
    [100_000_000_000, 60, 360],
    [100_000_000_000, 100, 12],
    [100_000_000_000, 100, 120],
    [100_000, 23, 120],
  ] as const) {
    const ok = esm.calculateEqualInstallments(P, R, n, { includeSchedule: true, contractType: "morabaha" });
    assert.equal(ok.errorCode, undefined, `valid (${P}, ${R}, ${n}) must stay accepted`);
    assert.ok(ok.amortizationSchedule!.at(-1)!.remainingBalance === 0);
    assert.ok(ok.lastMonthPayment! > 0);
  }
});

test("REG-A11-NO-FEE-AFTER-ZERO-BALANCE", () => {
  for (const [P, R, n] of [[121, 4, 192], [462, 4, 300], [217, 4, 323], [263, 3.75, 324]] as const) {
    const resE = esm.calculateQarzAlHasaneh(P, R, n, "annual_11m", true, { partialYearPolicy: "illustrative_prorated" });
    const resC = cjs.calculateQarzAlHasaneh(P, R, n, "annual_11m", true, { partialYearPolicy: "illustrative_prorated" });
    assert.deepEqual(resE, resC);
    const sched = resE.amortizationSchedule!;
    for (let i = 0; i < sched.length; i++) {
      const startBal = sched[i].remainingBalance + sched[i].principalPortion;
      if (startBal === 0) {
        assert.equal(sched[i].interestPortion, 0, `a11(${P}, ${R}, ${n}) charged fee at month ${sched[i].month} after balance hit 0`);
      }
    }
    assert.equal(sched.reduce((s, r) => s + r.principalPortion, 0), P);
    assert.equal(sched.reduce((s, r) => s + r.interestPortion, 0), resE.totalInterestToman);
    assert.equal(sched.at(-1)!.remainingBalance, 0);
  }
});

test("REG-F2-penalty-weightedRateDays-no-float-drift", () => {
  const resEsm = esm.calculateOverduePenalty(36_500, 0.3, 0, undefined, 365, {
    contractType: "morabaha",
    dueDateJalali: "1404/01/01",
    assessmentDateJalali: "1404/03/04",
  });
  const resCjs = cjs.calculateOverduePenalty(36_500, 0.3, 0, undefined, 365, {
    contractType: "morabaha",
    dueDateJalali: "1404/01/01",
    assessmentDateJalali: "1404/03/04",
  });
  // Exact: (62 * 6.3 + 3 * 8.3) = 415.5 -> 36500 * 415.5 / 36500 = 415.5 -> half-up 416
  assert.equal(resEsm.progressivePenaltyToman, 416);
  assert.equal(resCjs.progressivePenaltyToman, 416);
  assert.equal(resEsm.penaltyToman, null);

  // Also verify effectivePenaltyRatePercent avoids IEEE-754 0.1 + 0.2 = 0.30000000000000004
  const custom = esm.calculateOverduePenalty(1_825_000_000, 0.1, 1, 0.2, 365, { contractType: "morabaha" });
  assert.equal(custom.effectivePenaltyRatePercent, 0.3);
  assert.equal(custom.penaltyToman, 15_000);
});

test("REG-F3-annual11m-multiply-before-divide-exact-half", () => {
  const e = esm.calculateQarzAlHasaneh(125, 4, 72, "annual_11m", true);
  const c = cjs.calculateQarzAlHasaneh(125, 4, 72, "annual_11m", true);
  // Year 4: 125 * (33/66) = 62.5 -> 62.5 * 0.04 = 2.5 -> half-up 3; total = 5+4+3+3+2+1 = 18
  assert.deepEqual(e.estimateMeta?.annualFeeInstallments, [5, 4, 3, 3, 2, 1]);
  assert.equal(e.totalInterestToman, 18);
  assert.equal(e.totalPaymentToman, 143);
  assert.equal(c.totalInterestToman, 18);
});

test("REG-F4-penalty-uses-rounded-safeOverdue-base", () => {
  const r = esm.calculateOverduePenalty(1000.4, 19, 1825, 6, 365, { contractType: "morabaha" });
  assert.equal(r.overdueInstallmentToman, 1000);
  assert.equal(r.penaltyToman, 1250); // 1000 * 25 * 1825 / 36500 = 1250
  assert.equal(r.totalDueWithPenaltyToman, 2250);
});

test("REG-F6-early-settlement-direct-rejects-invalid-month", () => {
  for (const bad of [0, -5, 12, 999, 5.7, Number.NaN, Number.POSITIVE_INFINITY]) {
    const r = esm.calculateEarlySettlement(100_000_000, 18, 12, bad, { contractType: "morabaha" });
    assert.equal(r.errorCode, "INVALID_SETTLED_MONTH", `expected rejection for settledAtMonth=${bad}`);
  }
});

test("REG-F11-penalty-qarz-zero-days-metadata", () => {
  const r = esm.calculateOverduePenalty(10_000_000, 4, 0, undefined, 365, { contractType: "qarz_al_hasaneh" });
  assert.equal(r.penaltyToman, 0);
  assert.equal(r.effectivePenaltyRatePercent, 12);
  assert.equal(r.penaltySpreadPercent, 8);
  assert.equal(r.forgivenessCapRatePercent, 8);
  assert.equal(r.classificationBasis, "qarz_flat_rate");
});

test("REG-F12-penalty-qarz-exact-forgivenessCap", () => {
  const r = esm.calculateOverduePenalty(10_000_000, 3.125, 30, undefined, 365, { contractType: "qarz_al_hasaneh" });
  assert.equal(r.forgivenessCapRatePercent, 8.875);
  assert.equal(r.penaltySpreadPercent, 8.875);
});

// =========================================================================
// 3. jalali.ts exhaustive 1350..1450 verification + F7/F10 regressions
// =========================================================================
const icuPersian = new Intl.DateTimeFormat("en-US-u-ca-persian", {
  year: "numeric",
  month: "numeric",
  day: "numeric",
  timeZone: "UTC",
});

function getIcuPersianParts(utcMs: number) {
  const parts = icuPersian.formatToParts(new Date(utcMs));
  const map: Record<string, number> = {};
  for (const p of parts) {
    if (p.type === "year" || p.type === "month" || p.type === "day") map[p.type] = Number(p.value);
  }
  return { year: map.year, month: map.month, day: map.day };
}

test("JAL-01-exhaustive-1350-1450-vs-icu", () => {
  let utcMs = Date.UTC(1971, 2, 21);
  assert.deepEqual(getIcuPersianParts(utcMs), { year: 1350, month: 1, day: 1 });
  let prevDn = 0;
  let count = 0;
  let minTwoMonths = 999;
  const DAY_MS = 86_400_000;
  while (true) {
    const p = getIcuPersianParts(utcMs);
    if (p.year > 1450) break;
    const dn = esm.jalaliToDayNumber(p);
    if (count > 0) assert.equal(dn, prevDn + 1);
    const parsed = esm.parseJalaliDate(esm.formatJalaliDate(p));
    assert.deepEqual(parsed, p);
    if (p.month === 12 && p.day === 29) {
      const nextP = getIcuPersianParts(utcMs + DAY_MS);
      assert.equal(esm.isJalaliLeapYear(p.year), nextP.month === 12 && nextP.day === 30);
    }
    const plus2 = esm.addJalaliMonths(p, 2);
    if (plus2.year <= 1450) {
      const dur = esm.diffJalaliDays(p, plus2);
      if (dur < minTwoMonths) minTwoMonths = dur;
    }
    prevDn = dn;
    count++;
    utcMs += DAY_MS;
  }
  assert.equal(minTwoMonths, 59, "Minimum 2 Jalali calendar months must be 59 days (proving 0..59 guaranteed <= 2m)");
  assert.ok(count > 36800);
});

test("REG-F7-jalali-daynum-before-1350-and-after-1450", () => {
  // 1349 is non-leap (1349 % 33 = 29, not in leap set) -> 365 days before 1350/01/01 (day 1) => -364
  assert.equal(esm.jalaliToDayNumber({ year: 1349, month: 1, day: 1 }), -364);
  assert.equal(esm.diffJalaliDays({ year: 1349, month: 12, day: 29 }, { year: 1350, month: 1, day: 1 }), 1);
  // Year 1451 support for addJalaliMonths(1450/xx/xx, 18)
  const d1450 = esm.classifyJalaliOverdueTier({ year: 1450, month: 6, day: 1 }, { year: 1450, month: 12, day: 29 });
  assert.equal(d1450.bucketDays.reduce((a, b) => a + b, 0), d1450.elapsedDays);
});

test("REG-F10-jalali-month-len-integer-guard", () => {
  assert.throws(() => esm.getJalaliMonthLength(1405, 1.5));
  assert.throws(() => esm.getJalaliMonthLength(1405.5, 1));
});

test("JAL-05-parse-jalali-edge-cases", () => {
  for (const bad of ["1404/12/30", "1405/07/31", "1405/05-15", "1349/01/01", "1451/01/01", "1405/00/10", "1405/13/10", "1405/01/00", "1405/01/32", "\u200f1405/05/15", "", null, undefined]) {
    assert.equal(esm.parseJalaliDate(bad as string), null);
  }
  for (const good of ["1403/12/30", "۱۴۰۵/۰۵/۱۵", "١٤٠٥-٠٥-١٥", " 1405/5/5 "]) {
    assert.notEqual(esm.parseJalaliDate(good), null);
  }
});

test("JAL-06-random-500-antisymmetry-and-bucket-sum", () => {
  const rng = mulberry32(SEED + 1);
  for (let i = 0; i < 500; i++) {
    const y1 = 1350 + Math.floor(rng() * 98);
    const m1 = 1 + Math.floor(rng() * 12);
    const d1 = 1 + Math.floor(rng() * esm.getJalaliMonthLength(y1, m1));
    const y2 = y1 + Math.floor(rng() * 4);
    const m2 = 1 + Math.floor(rng() * 12);
    const d2 = 1 + Math.floor(rng() * esm.getJalaliMonthLength(y2, m2));
    const a = { year: y1, month: m1, day: d1 };
    const b = { year: y2, month: m2, day: d2 };
    const ab = esm.diffJalaliDays(a, b);
    const ba = esm.diffJalaliDays(b, a);
    assert.equal(ab, ba === 0 ? 0 : -ba);
    const [start, end] = ab >= 0 ? [a, b] : [b, a];
    const cls = esm.classifyJalaliOverdueTier(start, end);
    assert.equal(cls.bucketDays.reduce((s, x) => s + x, 0), cls.elapsedDays);
    if (cls.elapsedDays < 60) assert.equal(cls.tier, "current_delay_2m");
  }
});

// =========================================================================
// 4. validation.ts & parseStrictNumber boundaries + F5/F8 regressions
// =========================================================================
test("REG-F5-F8-validation-tier-empty-null-and-safe-int", () => {
  for (const badTier of ["", null, "invalid_tier"]) {
    const r = esm.calculateLoan({ mode: "marriage", tier: badTier as esm.MarriageTier });
    assert.equal(r.ok, false);
    assert.equal(r.status, 422);
  }
  assert.ok(Number.isNaN(esm.parseStrictNumber("9007199254740993", true)));
  assert.ok(Object.is(esm.parseStrictNumber("-0", false), 0));
  assert.ok(Object.is(esm.parseStrictNumber("-0", true), 0));
  assert.equal(esm.parseStrictNumber("9007199254740991", true), Number.MAX_SAFE_INTEGER);
});

test("VAL-01-strict-parser-matrix", () => {
  const reject: Array<[unknown, boolean]> = [
    ["0x10", true], ["0b101", true], ["0o77", true], ["1e7", true], ["1E7", false],
    ["12,34", true], ["12,,345", true], [",123", true], ["123,", true],
    ["1234,567", true], ["1.2.3", false], [".5", false], ["5.", false],
    ["", false], ["   ", false], ["NaN", false], ["Infinity", false], ["-Infinity", false],
    [Number.NaN, false], [Number.POSITIVE_INFINITY, false], [Number.NEGATIVE_INFINITY, false],
    [null, false], [undefined, false], [{}, false], [[], false], [true, false], [12n, true],
    ["100\u0000", true], ["\u200f100", true], ["100 تومان", true],
    ["18.5", true], [18.5, true], ["1" + "0".repeat(400), true],
  ];
  for (const [inp, intOnly] of reject) {
    assert.ok(Number.isNaN(esm.parseStrictNumber(inp, intOnly)), `expected NaN for ${String(inp)}`);
    assert.ok(Number.isNaN(cjs.parseStrictNumber(inp, intOnly)));
  }
  assert.equal(esm.parseStrictNumber("۳۰۰٬۰۰۰٬۰۰۰", true), 300_000_000);
  assert.equal(esm.parseStrictNumber("١٢٬٥٠٠", true), 12_500);
  assert.equal(esm.parseStrictNumber("۱۸٫۵", false), 18.5);
  assert.equal(esm.parseStrictNumber("1,000,000", true), 1_000_000);
});

test("VAL-02-calculateLoan-exact-boundaries", () => {
  const cases: Array<[esm.CalculatorInput, boolean, number, string?]> = [
    [{ mode: "equal", principalToman: 0, annualRatePercent: 18, termMonths: 12 }, false, 422],
    [{ mode: "equal", principalToman: 1, annualRatePercent: 18, termMonths: 1 }, true, 200],
    [{ mode: "equal", principalToman: 1, annualRatePercent: 0, termMonths: 12 }, true, 200],
    [{ mode: "equal", principalToman: 1, annualRatePercent: 18, termMonths: 12 }, false, 422, "INTEGER_ROUNDING_UNREPRESENTABLE"],
    [{ mode: "equal", principalToman: 100_000_000_000, annualRatePercent: 18, termMonths: 12 }, true, 200],
    [{ mode: "equal", principalToman: 100_000_000_001, annualRatePercent: 18, termMonths: 12 }, false, 422],
    [{ mode: "equal", principalToman: 100.5, annualRatePercent: 18, termMonths: 12 }, false, 422],
    [{ mode: "equal", principalToman: 100_000_000, annualRatePercent: 18, termMonths: 0 }, false, 422],
    [{ mode: "equal", principalToman: 100_000_000, annualRatePercent: 18, termMonths: 1 }, true, 200],
    [{ mode: "equal", principalToman: 100_000_000, annualRatePercent: 18, termMonths: 360 }, true, 200],
    [{ mode: "equal", principalToman: 100_000_000, annualRatePercent: 18, termMonths: 361 }, false, 422],
    [{ mode: "equal", principalToman: 100_000_000, annualRatePercent: -0.01, termMonths: 12 }, false, 422],
    [{ mode: "equal", principalToman: 100_000_000, annualRatePercent: 0, termMonths: 12 }, true, 200],
    [{ mode: "equal", principalToman: 100_000_000, annualRatePercent: 100, termMonths: 12 }, true, 200],
    [{ mode: "equal", principalToman: 100_000_000, annualRatePercent: 100.01, termMonths: 12 }, false, 422],
    [{ mode: "equal", contractType: "qarz_al_hasaneh", principalToman: 100_000_000, annualRatePercent: 4, termMonths: 12 }, true, 200],
    [{ mode: "equal", contractType: "qarz_al_hasaneh", principalToman: 100_000_000, annualRatePercent: 4.01, termMonths: 12 }, false, 422],
    [{ mode: "stepped", principalToman: 100_000_000, annualRatePercent: 18, termMonths: 24, annualStepPercent: -0.01 }, false, 422],
    [{ mode: "stepped", principalToman: 100_000_000, annualRatePercent: 18, termMonths: 24, annualStepPercent: 0 }, true, 200],
    [{ mode: "stepped", principalToman: 100_000_000, annualRatePercent: 18, termMonths: 24, annualStepPercent: 50 }, true, 200],
    [{ mode: "stepped", principalToman: 100_000_000, annualRatePercent: 18, termMonths: 24, annualStepPercent: 50.01 }, false, 422],
    [{ mode: "early_settlement", principalToman: 100_000_000, annualRatePercent: 18, termMonths: 12, settledAtMonth: 0 }, false, 422],
    [{ mode: "early_settlement", principalToman: 100_000_000, annualRatePercent: 18, termMonths: 12, settledAtMonth: 1 }, true, 200],
    [{ mode: "early_settlement", principalToman: 100_000_000, annualRatePercent: 18, termMonths: 12, settledAtMonth: 11 }, true, 200],
    [{ mode: "early_settlement", principalToman: 100_000_000, annualRatePercent: 18, termMonths: 12, settledAtMonth: 12 }, false, 422],
    [{ mode: "equal", principalToman: 100_000_000, annualRatePercent: 18, termMonths: 12, lateDays: -1 }, false, 422],
    [{ mode: "equal", contractType: "qarz_al_hasaneh", principalToman: 100_000_000, annualRatePercent: 4, termMonths: 12, lateDays: 3650 }, true, 200],
    [{ mode: "equal", contractType: "qarz_al_hasaneh", principalToman: 100_000_000, annualRatePercent: 4, termMonths: 12, lateDays: 3651 }, false, 422],
    [{ mode: "equal", principalToman: 100_000_000, annualRatePercent: 18, termMonths: 12, daysInYear: 364 }, false, 422],
    [{ mode: "equal", principalToman: 100_000_000, annualRatePercent: 18, termMonths: 12, daysInYear: 365 }, true, 200],
    [{ mode: "equal", principalToman: 100_000_000, annualRatePercent: 18, termMonths: 12, daysInYear: 366 }, true, 200],
    [{ mode: "equal", principalToman: 100_000_000, annualRatePercent: 18, termMonths: 12, daysInYear: 367 }, false, 422],
    [{ mode: "constructor" }, false, 422],
    [{ mode: "__proto__" }, false, 422],
    [{ mode: "SCORE_TRANSFER" }, false, 403, "MODE_DISABLED_COMPLIANCE"],
    [{ mode: "  score_transfer\r\n" }, false, 403, "MODE_DISABLED_COMPLIANCE"],
    [{ mode: "equal", principalToman: 100_000_000, annualRatePercent: 18, termMonths: 12, lateDays: 10, overdueAmountToman: 1000, overdueAmount: 2000 }, false, 422, "CONFLICTING_OVERDUE_AMOUNT_PARAMS"],
    [{ mode: "equal", principalToman: 100_000_000, annualRatePercent: 18, termMonths: 12, lateDays: 10, overdueAmountToman: 1000, overdueAmount: "۱٬۰۰۰", overdueBaseToman: 1000 }, true, 200],
    [{ mode: "equal", principalToman: 100_000_000, annualRatePercent: 18, termMonths: 12, lateDays: 10, penaltyBaseType: "overdue_balance_principal_and_profit" }, false, 422, "OVERDUE_AMOUNT_REQUIRED"],
  ];
  for (const [inp, expOk, expStatus, expCode] of cases) {
    const r = esm.calculateLoan(inp);
    const rc = cjs.calculateLoan(inp);
    assert.deepEqual(JSON.parse(JSON.stringify(r)), JSON.parse(JSON.stringify(rc)));
    assert.equal(r.ok, expOk, JSON.stringify(inp));
    assert.equal(r.status, expStatus, JSON.stringify(inp));
    if (expCode) assert.equal(!r.ok ? r.errorCode : undefined, expCode);
  }
});

// =========================================================================
// 5. Property-based & metamorphic invariants (1,000 seeded trials)
// =========================================================================
test("PROP-01-1000-seeded-invariants", () => {
  const rng = mulberry32(SEED);
  for (let i = 0; i < 1000; i++) {
    const P = 100_000 + Math.floor(rng() * 50_000_000_000);
    const R1 = Math.round(rng() * 50 * 100) / 100;
    const R2 = R1 + Math.round((0.01 + rng() * 20) * 100) / 100;
    const n1 = 1 + Math.floor(rng() * 359);
    const n2 = Math.min(360, n1 + 1 + Math.floor(rng() * 24));

    const z = esm.calculateEqualInstallments(P, 0, n1, { includeSchedule: true, contractType: "morabaha" });
    assert.equal(z.totalInterestToman, 0);
    assert.equal(z.totalPaymentToman, P);

    const a1 = esm.calculateEqualInstallments(P, R1, n1, { includeSchedule: true, contractType: "morabaha" });
    const a2 = esm.calculateEqualInstallments(P, R2, n1, { includeSchedule: true, contractType: "morabaha" });
    if (a1.errorCode || a2.errorCode) {
      assert.ok(!a1.errorCode || a1.errorCode === "INTEGER_ROUNDING_UNREPRESENTABLE");
      assert.ok(!a2.errorCode || a2.errorCode === "INTEGER_ROUNDING_UNREPRESENTABLE");
      continue;
    }
    assert.ok(a2.monthlyPayment >= a1.monthlyPayment);
    assert.ok(a2.totalInterestToman >= a1.totalInterestToman);

    const b2 = esm.calculateEqualInstallments(P, R1, n2, { includeSchedule: true, contractType: "morabaha" });
    if (!b2.errorCode) {
      assert.ok(b2.monthlyPayment <= a1.monthlyPayment);
    }

    if (P <= 50_000_000_000 && n1 >= 2) {
      const s2 = esm.calculateEqualInstallments(P * 2, R1, n1, { contractType: "morabaha" });
      if (!s2.errorCode) {
        assert.ok(Math.abs(s2.monthlyPayment - a1.monthlyPayment * 2) <= 2);
      }
    }

    if (i % 20 === 0) {
      const ascii = P.toLocaleString("en-US");
      const persian = esm.toPersianDigits(ascii).replace(/,/g, "٬");
      const rNum = esm.calculateLoan({ mode: "equal", principalToman: P, annualRatePercent: R1, termMonths: n1, contractType: "morabaha" });
      const rAsc = esm.calculateLoan({ mode: "equal", principalToman: ascii, annualRatePercent: String(R1), termMonths: String(n1), contractType: "morabaha" });
      const rFa = esm.calculateLoan({ mode: "equal", principalToman: persian, annualRatePercent: esm.toPersianDigits(String(R1)).replace(".", "٫"), termMonths: esm.toPersianDigits(String(n1)), contractType: "morabaha" });
      assert.ok(rNum.ok && rAsc.ok && rFa.ok);
      assert.equal(rNum.calculation.monthlyPayment, rAsc.calculation.monthlyPayment);
      assert.equal(rNum.calculation.monthlyPayment, rFa.calculation.monthlyPayment);
    }

    assert.equal(a2.amortizationSchedule!.reduce((s, r) => s + r.principalPortion, 0), P);
    assert.equal(a2.amortizationSchedule!.reduce((s, r) => s + r.interestPortion, 0), a2.totalInterestToman);
    assert.equal(a2.amortizationSchedule!.at(-1)!.remainingBalance, 0);
  }
});

test("PROP-02-marriage-couple-vs-veteran", () => {
  for (const method of ["annual_11m", "equal_monthly"] as const) {
    const s300 = esm.calculateMarriageLoan("standard_300", method);
    const c600 = esm.calculateMarriageLoan("couple_600", method);
    const v600 = esm.calculateMarriageLoan("veteran_600", method);
    const y350 = esm.calculateMarriageLoan("youth_350", method);
    const c700 = esm.calculateMarriageLoan("couple_700", method);
    const v700 = esm.calculateMarriageLoan("veteran_700", method);

    assert.equal(c600.monthlyPayment, s300.monthlyPayment * 2);
    assert.equal(c600.totalInterestToman, s300.totalInterestToman * 2);
    assert.equal(c600.totalPaymentToman, s300.totalPaymentToman * 2);
    assert.equal(c600.estimateMeta?.contractCount, 2);
    assert.equal(v600.estimateMeta?.contractCount, 1);

    assert.equal(c700.monthlyPayment, y350.monthlyPayment * 2);
    assert.equal(c700.totalInterestToman, y350.totalInterestToman * 2);
    assert.equal(c700.totalPaymentToman, y350.totalPaymentToman * 2);
    assert.equal(c700.estimateMeta?.contractCount, 2);
    assert.equal(v700.estimateMeta?.contractCount, 1);
  }
});

test("PERF-01-extreme-max-bounds-timing", () => {
  const t0 = performance.now();
  for (let i = 0; i < 25; i++) {
    esm.calculateEqualInstallments(100_000_000_000, 100, 360, { includeSchedule: true, contractType: "morabaha" });
    esm.calculateSteppedInstallments(100_000_000_000, 23, 360, 10, true, "morabaha");
    esm.calculateEarlySettlement(100_000_000_000, 23, 360, 180, { contractType: "morabaha", paymentDateJalali: "1405/01/01", nextDueDateJalali: "1405/02/01" });
    esm.calculateOverduePenalty(100_000_000_000, 23.15, 0, undefined, 365, { contractType: "morabaha", dueDateJalali: "1400/01/01", assessmentDateJalali: "1409/12/29" });
  }
  const ms = performance.now() - t0;
  assert.ok(ms < 2000, `Expected <2000ms, got ${ms.toFixed(1)}ms`);
});

// =========================================================================
// 6. Documented non-breaking limitations (intentionally preserved for API/snapshot stability)
// =========================================================================
recordLimitation("LIM-01-parseStrictNumber-trims-newline", "trim() accepts trailing newline '100\\n'", () => esm.parseStrictNumber("100\n", true));
recordLimitation("LIM-02-includeSchedule-string-false", "Boolean('false') === true in typed JS input (HTTP query parsing belongs in route adapter per README)", () => {
  const r = esm.calculateLoan({ mode: "equal", principalToman: 100_000_000, annualRatePercent: 18, termMonths: 12, includeSchedule: "false" });
  return r.ok ? r.calculation.amortizationSchedule?.length : r;
});
recordLimitation("LIM-03-stepped-default-contract", "mode:'stepped' at rate<=4 defaults to morabaha whereas mode:'equal' defaults to qarz_al_hasaneh", () => {
  const r = esm.calculateLoan({ mode: "stepped", principalToman: 100_000_000, annualRatePercent: 4, termMonths: 36 });
  return r.ok ? r.calculation.contractType : r;
});
recordLimitation("LIM-04-marriage-ignores-unused-fields", "mode:'marriage' ignores contractType/annualRatePercent/termMonths/principalToman", () => {
  const r = esm.calculateLoan({ mode: "marriage", contractType: "morabaha", annualRatePercent: 25, tier: "standard_300" });
  return r.ok ? { contractType: r.calculation.contractType, rate: r.calculation.annualRatePercent } : r;
});
recordLimitation("LIM-05-qarz-annual11m-0pct-coercion", "Preserved per baseline snapshot qarz-11m-0pct-36: 0% annual_11m returns qarzMethod='equal_monthly'", () => {
  const r = esm.calculateQarzAlHasaneh(300_000_000, 0, 120, "annual_11m", true);
  return { qarzMethod: r.qarzMethod, monthlyPayment: r.monthlyPayment };
});
recordLimitation("LIM-06-penalty-direct-unbounded-rates", "calculateOverduePenalty direct call has no upper cap on contractRatePercent (calculateLoan enforces 0..100 & qarz<=4)", () => ({
  qarz15: esm.calculateOverduePenalty(10_000_000, 15, 30, undefined, 365, { contractType: "qarz_al_hasaneh" }).effectivePenaltyRatePercent,
  comm999: esm.calculateOverduePenalty(10_000_000, 999, 30, undefined, 365, { contractType: "morabaha" }).effectivePenaltyRatePercent,
}));
recordLimitation("LIM-07-penalty-default-commercial-at-4pct", "calculateOverduePenalty without contractType defaults to commercial (+6 pp) even at rate=4%", () => {
  const r = esm.calculateOverduePenalty(10_000_000, 4, 30);
  return { tier: r.penaltyTier, eff: r.effectivePenaltyRatePercent, penaltyToman: r.penaltyToman };
});
recordLimitation("LIM-08-format-math-round-negative", "formatToman(-1000.5) uses JS Math.round (-1000) rather than half-away-from-zero (-1001)", () => esm.formatToman(-1000.5));
recordLimitation("LIM-09-direct-term-no-upper-cap", "Direct calculateEqualInstallments has no max termMonths cap (calculateLoan enforces <=360); 50000m runs ~34ms", () => {
  const t0 = performance.now();
  const r = esm.calculateEqualInstallments(100_000_000, 18, 50_000, { includeSchedule: false, contractType: "morabaha" });
  return { monthlyPayment: r.monthlyPayment, ms: Number((performance.now() - t0).toFixed(1)) };
});
recordLimitation("LIM-10-jalali-classify-negative-elapsed", "classifyJalaliOverdueTier assumes assessmentDate >= dueDate; negative elapsed returns bucketDays=[0,0,0,0]", () => {
  const r = esm.classifyJalaliOverdueTier({ year: 1405, month: 6, day: 10 }, { year: 1405, month: 6, day: 1 });
  return { elapsedDays: r.elapsedDays, bucketDays: r.bucketDays };
});

console.log(JSON.stringify({ seed: SEED, passed, failedCount: failed.length, failed, documentedLimitations }, null, 2));
process.exitCode = failed.length === 0 ? 0 : 1;
