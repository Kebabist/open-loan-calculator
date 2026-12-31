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
import * as esmDecimal from "../dist/esm/core/decimal.js";

const require = createRequire(import.meta.url);
const cjs = require("../dist/cjs/core/index.js") as typeof esm;
const cjsDecimal = require("../dist/cjs/core/decimal.js") as typeof esmDecimal;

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

test("REG-DEC-05-internal-helpers-not-public-root", () => {
  // DEC-03: keep precision helpers internal to decimal.ts, not added to public root index.ts
  for (const name of ["dFromString", "dToNumber", "dRatioPercent"]) {
    assert.equal(name in esm, false, `${name} must not leak onto ESM root export`);
    assert.equal(name in cjs, false, `${name} must not leak onto CJS root export`);
  }
  assert.equal(typeof (esmDecimal as Record<string, unknown>).dFromString, "function");
  assert.equal(typeof (cjsDecimal as Record<string, unknown>).dFromString, "function");
  assert.equal(typeof (esmDecimal as Record<string, unknown>).dToNumber, "function");
  assert.equal(typeof (cjsDecimal as Record<string, unknown>).dToNumber, "function");
  assert.equal(typeof (esmDecimal as Record<string, unknown>).dRatioPercent, "function");
  assert.equal(typeof (cjsDecimal as Record<string, unknown>).dRatioPercent, "function");
});

test("REG-DEC-06-dFromString-exact-and-36th-digit-rounding", () => {
  const dFromStrE = (esmDecimal as unknown as { dFromString: (s: string) => bigint }).dFromString;
  const dFromStrC = (cjsDecimal as unknown as { dFromString: (s: string) => bigint }).dFromString;
  assert.equal(dFromStrE("18.1234567890123456789"), 181234567890123456789n * 10n ** 17n);
  assert.equal(dFromStrC("18.1234567890123456789"), 181234567890123456789n * 10n ** 17n);
  assert.equal(dFromStrE("-18.1234567890123456789"), -(181234567890123456789n * 10n ** 17n));
  assert.equal(dFromStrE("0." + "0".repeat(36) + "5"), 1n);
  assert.equal(dFromStrE("-" + "0." + "0".repeat(36) + "5"), -1n);
  assert.equal(dFromStrE("0." + "0".repeat(36) + "4999999999"), 0n);
  assert.equal(dFromStrE("-" + "0." + "0".repeat(36) + "4999999999"), 0n);
  assert.equal(dFromStrE("0." + "0".repeat(36) + "5000000001"), 1n);
  assert.equal(dFromStrE("-" + "0." + "0".repeat(36) + "5000000001"), -1n);
  assert.equal(dFromStrE("+42.25"), 4225n * 10n ** 34n);
  assert.equal(dFromStrE("-0"), 0n);
  assert.equal(dFromStrE("-0.000"), 0n);
  assert.equal(dFromStrE("0"), 0n);
  // Consistency with scientific notation path in dFromNumber
  assert.equal(dFromStrE("0." + "0".repeat(36) + "5"), esm.dFromNumber(5e-37));
  assert.equal(dFromStrE("-" + "0." + "0".repeat(36) + "5"), esm.dFromNumber(-5e-37));
  // Strict rejection of malformed, whitespace, non-decimal, scientific, and non-finite inputs
  for (const bad of [
    "",
    "   ",
    " 1.5",
    "1.5 ",
    "1.5\n",
    "0x10",
    "0b101",
    "0o77",
    "1e7",
    "1E-5",
    "NaN",
    "Infinity",
    "-Infinity",
    "1,000",
    ".",
    ".5",
    "5.",
    "+",
    "-",
    "1.2.3",
    "abc",
  ]) {
    assert.throws(() => dFromStrE(bad), `expected dFromString to reject ${JSON.stringify(bad)}`);
    assert.throws(() => dFromStrC(bad), `expected CJS dFromString to reject ${JSON.stringify(bad)}`);
  }
});

test("REG-DEC-07-dToNumber-boundaries", () => {
  const dToNumE = (esmDecimal as unknown as { dToNumber: (d: bigint) => number }).dToNumber;
  const dToNumC = (cjsDecimal as unknown as { dToNumber: (d: bigint) => number }).dToNumber;
  assert.ok(Object.is(dToNumE(0n), 0));
  assert.ok(Object.is(dToNumC(0n), 0));
  assert.equal(dToNumE(esm.DECIMAL_SCALE), 1);
  assert.equal(dToNumE(-esm.DECIMAL_SCALE), -1);
  assert.equal(dToNumE(185n * 10n ** 35n), 18.5);
  assert.equal(dToNumC(-185n * 10n ** 35n), -18.5);
  assert.equal(dToNumE(1n), 1e-36);
  assert.equal(dToNumE(-1n), -1e-36);
  // Overflow beyond Number.MAX_VALUE (~1.797e308)
  assert.equal(dToNumE(10n ** 345n), Number.POSITIVE_INFINITY);
  assert.equal(dToNumE(-(10n ** 345n)), Number.NEGATIVE_INFINITY);
});

test("REG-DEC-08-dRatioPercent-single-rounding-esm-cjs", () => {
  const dRatioE = (esmDecimal as unknown as { dRatioPercent: (n: number, d: number) => number }).dRatioPercent;
  const dRatioC = (cjsDecimal as unknown as { dRatioPercent: (n: number, d: number) => number }).dRatioPercent;
  // Exact values independently verified via Python fractions.Fraction(num * 100, den)
  const cases: Array<[number, number, number]> = [
    [2953713157, 3453713157, 85.52282782990828],
    [52360564553, 152360564553, 34.366218520269335],
    [12019191, 132019191, 9.104124111774022],
    [33333, 10033333, 0.33222260239942203],
    [5236111, 135236111, 3.8718290264942623],
    [77000003, 427000003, 18.032787461127956],
    [154000006, 854000006, 18.032787461127956],
    [150459153, 850459153, 17.691520218137978],
    [0, 100_000_000, 0],
    [100, 0, 0],
    [100, -50, 0],
    [Number.NaN, 100, 0],
    [100, Number.POSITIVE_INFINITY, 0],
  ];
  for (const [n, d, exp] of cases) {
    assert.equal(dRatioE(n, d), exp, `ESM dRatioPercent(${n}, ${d})`);
    assert.equal(dRatioC(n, d), exp, `CJS dRatioPercent(${n}, ${d})`);
  }
  assert.ok(Object.is(dRatioE(0, 100), 0));
  // Verify loan-math.ts returns exact ratio across calculation modes
  const eqMax = esm.calculateEqualInstallments(500_000_000, 23, 360, true);
  assert.equal(eqMax.interestToPaymentRatioPercent, 85.52282782990828);
  const marriage = esm.calculateMarriageLoan("youth_350", "annual_11m");
  assert.equal(marriage.interestToPaymentRatioPercent, 18.032787461127956);
});

test("REG-DEC-09-roundToMultiple-fractional-negative-overflow-esm-cjs", () => {
  assert.equal(esm.roundToMultiple(1234, 100), 1200);
  assert.equal(esm.roundToMultiple(1250, 100), 1300);
  assert.equal(esm.roundToMultiple(-1250, 100), -1300);
  assert.equal(cjs.roundToMultiple(-1250, 100), -1300);
  assert.equal(esm.roundToMultiple(1.23, 0.1), 1.2);
  assert.equal(cjs.roundToMultiple(1.23, 0.1), 1.2);
  assert.equal(esm.roundToMultiple(1.005, 0.01), 1.01);
  assert.equal(esm.roundToMultiple(-1.005, 0.01), -1.01);
  assert.equal(esm.roundToMultiple(3.55, 0.1), 3.6);
  assert.ok(Object.is(esm.roundToMultiple(-0.01, 100), 0));
  assert.ok(Object.is(esm.roundToMultiple(-0, 100), 0));
  // Safe integer boundary and overflow
  assert.equal(esm.roundToMultiple(Number.MAX_SAFE_INTEGER, 1), Number.MAX_SAFE_INTEGER);
  assert.ok(Number.isNaN(esm.roundToMultiple(Number.MAX_SAFE_INTEGER, 4)));
  assert.ok(Number.isNaN(esm.roundToMultiple(-Number.MAX_SAFE_INTEGER, 4)));
  assert.ok(Number.isNaN(esm.roundToMultiple(1e20, 10)));
  // Sub-scale unit rounding to 0n returns NaN safely
  assert.ok(Number.isNaN(esm.roundToMultiple(1, 1e-37)));
  assert.ok(Number.isNaN(esm.roundToMultiple(Number.POSITIVE_INFINITY, 100)));
  assert.ok(Number.isNaN(esm.roundToMultiple(100, Number.POSITIVE_INFINITY)));
  assert.ok(Number.isNaN(esm.roundToMultiple(Number.NaN, 100)));
});

test("REG-DEC-10-early-settlement-exact-9-10-rational", () => {
  // Check exact 9/10 half-away-from-zero across small, midpoint, and large values
  const cases: Array<[number, number]> = [
    [0, 0],
    [1, 1],
    [4, 4],
    [5, 5],
    [6, 5],
    [15, 14],
    [25, 23],
    [99_999_999_995, 89_999_999_996],
    [1_000_000_000_000, 900_000_000_000],
  ];
  for (const [x, expected] of cases) {
    const got = esm.dRoundInt(esm.dDiv(esm.dMul(esm.dFromNumber(x), esm.dFromNumber(9)), esm.dFromNumber(10)));
    assert.equal(got, expected, `9/10 rounding failed for ${x}`);
  }
  // End-to-end early settlement check (commercial morabaha rebate == round_half_up(futureInterest * 9 / 10))
  const es = esm.calculateEarlySettlement(100_000_000, 18, 24, 6, { contractType: "morabaha" });
  assert.equal(es.errorCode, undefined);
  const futInt = es.earlySettlementBreakdown!.futureScheduledInterestOrFeeToman;
  const expectedRebate = Number((2n * BigInt(futInt) * 9n + 10n) / 20n);
  assert.equal(es.earlySettlementDiscountToman, expectedRebate);
  assert.equal(es.settlementPayableAmountToman, es.earlySettlementBreakdown!.remainingPrincipalToman + (futInt - expectedRebate));
});

// =========================================================================
// 2. loan-math.ts numerical & validation regressions (F1-F4, F6, F11, F12)
// =========================================================================
test("REG-F1-extreme-annuity-unrepresentable-rejected", () => {
  // Large principal, high rate, long term (balloon, early payoff, >25% final-payment distortion)
  const mustRejectEqual: Array<[number, number, number]> = [
    [100_000_000_000, 60.5, 360],  // last=4.58B vs nom=5.04B (-9.09%, exceeds 5% policy)
    [100_000_000_000, 61, 360],    // last=5.35B vs nom=5.08B (+5.30%)
    [100_000_000_000, 62, 360],    // last=5.78B vs nom=5.17B (+11.88%)
    [100_000_000_000, 63.5, 360],  // last=4.37B vs nom=5.29B (-17.45%)
    [100_000_000_000, 64, 360],    // last=6.54B vs nom=5.33B (+22.59%, +1.205B Toman)
    [100_000_000_000, 65, 360],    // last=6.62B vs nom=5.42B (+22.19%, +1.202B Toman)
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
    [1, 0, 12],                    // Pigeonhole: P < n at 0%
    [2, 0, 3],                     // Pigeonhole: P < n at 0%
    [10, 100, 360],                // nom=1, 359 zero-principal months, last=11
    [1_000, 4, 360],               // early payoff (29 empty tail months)
    [1_000, 18, 240],              // 239 zero-principal months, last=1015
    [10_000, 23, 360],             // 359 zero-principal months, last=10192
    [100_000, 23, 120],            // last=2375 vs nom=2135 (+11.24%, exceeds 5% policy)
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
  ] as const) {
    const ok = esm.calculateEqualInstallments(P, R, n, { includeSchedule: true, contractType: "morabaha" });
    assert.equal(ok.errorCode, undefined, `valid (${P}, ${R}, ${n}) must stay accepted`);
    assert.ok(ok.amortizationSchedule!.at(-1)!.remainingBalance === 0);
    assert.ok(ok.lastMonthPayment! > 0);
  }
  const sixty = esm.calculateEqualInstallments(100_000_000_000, 60, 360, { includeSchedule: true, contractType: "morabaha" });
  assert.ok((sixty.estimateMeta?.uncertainties?.length ?? 0) >= 1, "60% 360m (>0.1% adjustment) must disclose rounding delta");
});

test("REG-A11-ACTUAL-BALANCE-FEE-AND-NO-FEE-OVER-BALANCE", () => {
  for (const [P, R, n] of [[100, 4, 192], [100, 3.75, 180], [100, 4, 180], [121, 4, 192], [462, 4, 300], [50, 2, 72], [217, 4, 323], [263, 3.75, 324], [10, 4, 13]] as const) {
    const resE = esm.calculateQarzAlHasaneh(P, R, n, "annual_11m", true, { partialYearPolicy: "illustrative_prorated" });
    const resC = cjs.calculateQarzAlHasaneh(P, R, n, "annual_11m", true, { partialYearPolicy: "illustrative_prorated" });
    assert.deepEqual(resE, resC);
    const sched = resE.amortizationSchedule!;
    for (let i = 0; i < sched.length; i++) {
      const startBal = sched[i].remainingBalance + sched[i].principalPortion;
      if (startBal === 0) {
        assert.equal(sched[i].interestPortion, 0, `a11(${P}, ${R}, ${n}) charged fee at month ${sched[i].month} after balance hit 0`);
      } else {
        assert.ok(
          sched[i].interestPortion < startBal,
          `a11(${P}, ${R}, ${n}) month ${sched[i].month}: fee ${sched[i].interestPortion} >= startBal ${startBal}`
        );
      }
    }
    assert.equal(sched.reduce((s, r) => s + r.principalPortion, 0), P);
    assert.equal(sched.reduce((s, r) => s + r.interestPortion, 0), resE.totalInterestToman);
    assert.equal(sched.at(-1)!.remainingBalance, 0);
  }
  // Specifically verify IND-A01 repro P=100, R=4%, n=192 month 109 (bal=1 -> fee=0, not 2)
  const repro = esm.calculateQarzAlHasaneh(100, 4, 192, "annual_11m", true);
  const m109 = repro.amortizationSchedule![108];
  assert.equal(m109.remainingBalance + m109.principalPortion, 1);
  assert.equal(m109.interestPortion, 0);
  // Trailing zero-fee slots remain aligned with year indices
  const p10 = esm.calculateQarzAlHasaneh(10, 4, 13, "annual_11m", true, { partialYearPolicy: "illustrative_prorated" });
  assert.deepEqual(p10.estimateMeta?.annualFeeInstallments, [0, 0]);
  // Multiply-before-divide exact half-Toman regression (oracle rand-a11-272: 10/12 truncation avoided)
  const a272 = esm.calculateQarzAlHasaneh(4_395_059_488, 3, 358, "annual_11m", true, { partialYearPolicy: "illustrative_prorated" });
  assert.equal(a272.totalInterestToman, 2_031_441_999);
  assert.equal(a272.totalPaymentToman, 6_426_501_487);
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

test("REG-F3-annual11m-actual-posted-balance-fee", () => {
  const e = esm.calculateQarzAlHasaneh(125, 4, 72, "annual_11m", true);
  const c = cjs.calculateQarzAlHasaneh(125, 4, 72, "annual_11m", true);
  // Actual posted balance (basePrincipal=2): 125, 103, 81, 59, 37, 15 -> fees at 4%: 5, 4, 3, 2, 1, 1 (total 16)
  assert.deepEqual(e.estimateMeta?.annualFeeInstallments, [5, 4, 3, 2, 1, 1]);
  assert.equal(e.totalInterestToman, 16);
  assert.equal(e.totalPaymentToman, 141);
  assert.equal(c.totalInterestToman, 16);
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

test("REG-VAL-01-parseStrictNumber-number-safe-int-and-neg-zero", () => {
  // Number path must enforce Number.isSafeInteger & normalize -0 to +0 across ESM & CJS
  const unsafeNumbers = [
    Number.MAX_SAFE_INTEGER + 1,
    -(Number.MAX_SAFE_INTEGER + 1),
    Number.MAX_SAFE_INTEGER + 2,
    -(Number.MAX_SAFE_INTEGER + 2),
  ];
  for (const bad of unsafeNumbers) {
    assert.ok(Number.isNaN(esm.parseStrictNumber(bad, true)), `ESM expected NaN for ${bad}`);
    assert.ok(Number.isNaN(cjs.parseStrictNumber(bad, true)), `CJS expected NaN for ${bad}`);
    assert.ok(Object.is(esm.parseStrictNumber(bad, false), bad));
    assert.ok(Object.is(cjs.parseStrictNumber(bad, false), bad));
  }
  for (const safe of [Number.MAX_SAFE_INTEGER, Number.MIN_SAFE_INTEGER]) {
    assert.ok(Object.is(esm.parseStrictNumber(safe, true), safe));
    assert.ok(Object.is(cjs.parseStrictNumber(safe, true), safe));
    assert.ok(Object.is(esm.parseStrictNumber(safe, false), safe));
    assert.ok(Object.is(cjs.parseStrictNumber(safe, false), safe));
  }
  for (const zero of [0, -0]) {
    for (const intOnly of [true, false]) {
      assert.ok(Object.is(esm.parseStrictNumber(zero, intOnly), 0));
      assert.ok(Object.is(cjs.parseStrictNumber(zero, intOnly), 0));
    }
  }
  for (const dec of [18.5, -0.25]) {
    assert.ok(Object.is(esm.parseStrictNumber(dec, false), dec));
    assert.ok(Object.is(cjs.parseStrictNumber(dec, false), dec));
    assert.ok(Number.isNaN(esm.parseStrictNumber(dec, true)));
    assert.ok(Number.isNaN(cjs.parseStrictNumber(dec, true)));
  }
  for (const nonFinite of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
    for (const intOnly of [true, false]) {
      assert.ok(Number.isNaN(esm.parseStrictNumber(nonFinite, intOnly)));
      assert.ok(Number.isNaN(cjs.parseStrictNumber(nonFinite, intOnly)));
    }
  }
});

test("REG-VAL-02-parseStrictNumber-string-number-parity-and-bounded-api", () => {
  // Exact Object.is parity between numeric and string inputs across ESM & CJS
  const parityCases: Array<[number, string, boolean]> = [
    [0, "0", true],
    [0, "+0", true],
    [-0, "-0", true],
    [-0, "-0", false],
    [Number.MAX_SAFE_INTEGER, "9007199254740991", true],
    [Number.MIN_SAFE_INTEGER, "-9007199254740991", true],
    [Number.MAX_SAFE_INTEGER + 1, "9007199254740992", true],
    [-(Number.MAX_SAFE_INTEGER + 1), "-9007199254740992", true],
    [Number.MAX_SAFE_INTEGER + 2, "9007199254740994", true],
    [-(Number.MAX_SAFE_INTEGER + 2), "-9007199254740994", true],
    [Number.MAX_SAFE_INTEGER + 1, "9007199254740992", false],
    [18.5, "18.5", false],
    [18.5, "۱۸٫۵", false],
    [18.5, "18.5", true],
    [12_500, "١٢٬٥٠٠", true],
    [300_000_000, "۳۰۰٬۰۰۰٬۰۰۰", true],
    [Number.NaN, "NaN", false],
    [Number.POSITIVE_INFINITY, "Infinity", false],
    [Number.NEGATIVE_INFINITY, "-Infinity", true],
  ];
  for (const [numInput, strInput, intOnly] of parityCases) {
    const esmNum = esm.parseStrictNumber(numInput, intOnly);
    const esmStr = esm.parseStrictNumber(strInput, intOnly);
    const cjsNum = cjs.parseStrictNumber(numInput, intOnly);
    const cjsStr = cjs.parseStrictNumber(strInput, intOnly);
    assert.ok(Object.is(esmNum, esmStr), `ESM mismatch for ${numInput} vs "${strInput}" (intOnly=${intOnly}): ${esmNum} vs ${esmStr}`);
    assert.ok(Object.is(cjsNum, cjsStr), `CJS mismatch for ${numInput} vs "${strInput}" (intOnly=${intOnly}): ${cjsNum} vs ${cjsStr}`);
    assert.ok(Object.is(esmNum, cjsNum), `ESM/CJS mismatch for ${numInput} (intOnly=${intOnly})`);
  }
  // Odd integers immediately outside safe range are unrepresentable as JS number literals
  for (const oddUnsafe of ["9007199254740993", "-9007199254740993"]) {
    assert.ok(Number.isNaN(esm.parseStrictNumber(oddUnsafe, true)));
    assert.ok(Number.isNaN(cjs.parseStrictNumber(oddUnsafe, true)));
  }
  // calculateLoan() valid string/number parity and invalid rejection remain unchanged (ESM & CJS)
  const strRes = esm.calculateLoan({
    mode: "equal",
    contractType: "morabaha",
    principalToman: "100000000",
    annualRatePercent: "18.5",
    termMonths: "12",
    includeSchedule: true,
  });
  const numRes = esm.calculateLoan({
    mode: "equal",
    contractType: "morabaha",
    principalToman: 100_000_000,
    annualRatePercent: 18.5,
    termMonths: 12,
    includeSchedule: true,
  });
  const cjsNumRes = cjs.calculateLoan({
    mode: "equal",
    contractType: "morabaha",
    principalToman: 100_000_000,
    annualRatePercent: 18.5,
    termMonths: 12,
    includeSchedule: true,
  });
  assert.equal(strRes.ok, true);
  assert.equal(numRes.ok, true);
  assert.equal(cjsNumRes.ok, true);
  if (strRes.ok && numRes.ok && cjsNumRes.ok) {
    assert.deepEqual(strRes.calculation, numRes.calculation);
    assert.deepEqual(numRes.calculation, cjsNumRes.calculation);
  }
  for (const badInput of [
    { principalToman: Number.MAX_SAFE_INTEGER + 1, annualRatePercent: 18, termMonths: 12 },
    { principalToman: 100_000_000, annualRatePercent: Number.POSITIVE_INFINITY, termMonths: 12 },
    { principalToman: 100_000_000, annualRatePercent: Number.NaN, termMonths: 12 },
  ]) {
    assert.equal(esm.calculateLoan(badInput).ok, false);
    assert.equal(cjs.calculateLoan(badInput).ok, false);
  }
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
    [{ mode: "equal", principalToman: 1, annualRatePercent: 0, termMonths: 12 }, false, 422, "INTEGER_ROUNDING_UNREPRESENTABLE"],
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
// 6. Release-remediation direct-API & math regressions (LIM-06/07, IND-B01..B09, IND-A03..A04)
// =========================================================================
test("REG-LIM07-consistent-contract-defaults-at-4pct", () => {
  const apiEq = esm.calculateLoan({ mode: "equal", principalToman: 100_000_000, annualRatePercent: 4, termMonths: 36, lateDays: 30, overdueAmountToman: 10_000_000 });
  const directPenOmitted = esm.calculateOverduePenalty(10_000_000, 4, 30);
  const directPenQarz = esm.calculateOverduePenalty(10_000_000, 4, 30, undefined, 365, { contractType: "qarz_al_hasaneh" });
  const directPenMor = esm.calculateOverduePenalty(10_000_000, 4, 30, undefined, 365, { contractType: "morabaha" });
  const apiStep = esm.calculateLoan({ mode: "stepped", principalToman: 100_000_000, annualRatePercent: 4, termMonths: 36, lateDays: 30, overdueAmountToman: 10_000_000 });
  assert.ok(apiEq.ok && apiStep.ok);
  assert.equal(apiEq.calculation.contractType, "qarz_al_hasaneh");
  assert.equal(directPenOmitted.penaltyTier, "qarz_fixed_12");
  assert.equal(directPenOmitted.effectivePenaltyRatePercent, 12);
  assert.equal(directPenOmitted.penaltyToman, 98_630);
  assert.equal(directPenOmitted.penaltyToman, apiEq.calculation.overduePenalty?.penaltyToman);
  assert.equal(directPenOmitted.penaltyToman, directPenQarz.penaltyToman);
  assert.equal(directPenMor.penaltyToman, 82_192);
  assert.equal(apiStep.calculation.contractType, "morabaha");
  assert.equal(apiStep.calculation.overduePenalty?.penaltyToman, 82_192);
  assert.deepEqual(directPenOmitted, cjs.calculateOverduePenalty(10_000_000, 4, 30));
});

test("REG-IND-B01-commercial-annuity-blocks-qarz", () => {
  const rE = esm.calculateCommercialAnnuity(100_000_000, 23, 12, "qarz_al_hasaneh" as never);
  const rC = cjs.calculateCommercialAnnuity(100_000_000, 23, 12, "qarz_al_hasaneh" as never);
  assert.equal(rE.errorCode, "INVALID_CONTRACT_TYPE");
  assert.equal(rC.errorCode, "INVALID_CONTRACT_TYPE");
});

test("REG-LIM06-overdue-penalty-bounds", () => {
  assert.equal(esm.calculateOverduePenalty(10_000_000, 999, 30).errorCode, "INVALID_RATE");
  assert.equal(esm.calculateOverduePenalty(10_000_000, 18, 30, 999).errorCode, "INVALID_PENALTY_SPREAD");
  assert.equal(esm.calculateOverduePenalty(10_000_000, 25, 30, undefined, 365, { contractType: "qarz_al_hasaneh" }).errorCode, "QARZ_RATE_EXCEEDS_CBI_CAP");
  assert.equal(esm.calculateOverduePenalty(1e15, 23, 30).errorCode, "INVALID_OVERDUE_AMOUNT");
  assert.equal(esm.calculateOverduePenalty(Number.MAX_SAFE_INTEGER, 23, 59).errorCode, "INVALID_OVERDUE_AMOUNT");
  assert.equal(esm.calculateOverduePenalty(-1, 18, 30).errorCode, "INVALID_OVERDUE_AMOUNT");
  assert.equal(esm.calculateOverduePenalty(Number.POSITIVE_INFINITY, 18, 30).errorCode, "INVALID_OVERDUE_AMOUNT");
});

test("REG-IND-B02-B03-invalid-enums-rejected-directly", () => {
  assert.equal(esm.calculateMarriageLoan("bogus_tier" as never).errorCode, "INVALID_MARRIAGE_TIER");
  assert.equal(esm.calculateMarriageLoan("standard_300", "bogus_method" as never).errorCode, "INVALID_QARZ_METHOD");
  assert.equal(esm.calculateQarzAlHasaneh(100_000_000, 4, 24, "bogus_method" as never).errorCode, "INVALID_QARZ_METHOD");
  assert.equal(esm.calculateQarzAlHasaneh(100_000_000, 4, 18, "annual_11m", true, { partialYearPolicy: "bogus" as never }).errorCode, "INVALID_PARTIAL_YEAR_POLICY");
  assert.equal(esm.calculateEqualInstallments(100_000_000, 18, 12, { contractType: "bogus" as never }).errorCode, "INVALID_CONTRACT_TYPE");
  assert.equal(esm.calculateSteppedInstallments(100_000_000, 18, 12, 10, false, "bogus" as never).errorCode, "INVALID_CONTRACT_TYPE");
  assert.equal(esm.calculateEarlySettlement(100_000_000, 18, 12, 6, { contractType: "bogus" as never }).errorCode, "INVALID_CONTRACT_TYPE");
  assert.equal(esm.calculateOverduePenalty(10_000_000, 18, 30, undefined, 365, { contractType: "bogus" as never }).errorCode, "INVALID_CONTRACT_TYPE");
  assert.equal(esm.calculateOverduePenalty(10_000_000, 18, 30, undefined, 365, { penaltyBaseType: "bogus" as never }).errorCode, "INVALID_PENALTY_BASE_TYPE");
});

test("REG-IND-B04-safe-integer-and-direct-bounds", () => {
  assert.throws(() => esm.toRial(Number.MAX_SAFE_INTEGER), RangeError);
  assert.throws(() => esm.toRial(esm.MAX_SAFE_TOMAN_FOR_RIAL + 1), RangeError);
  assert.throws(() => esm.toRial(Number.NaN), RangeError);
  assert.equal(esm.toRial(esm.MAX_SAFE_TOMAN_FOR_RIAL), esm.MAX_SAFE_TOMAN_FOR_RIAL * 10);

  for (const badP of [0, -1, 100_000_000.6, 100_000_000_001, Number.MAX_SAFE_INTEGER, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.equal(esm.calculateEqualInstallments(badP, 18, 12, { contractType: "morabaha" }).errorCode, "INVALID_PRINCIPAL");
    assert.equal(esm.calculateQarzAlHasaneh(badP, 4, 12, "equal_monthly").errorCode, "INVALID_PRINCIPAL");
    assert.equal(esm.calculateSteppedInstallments(badP, 18, 12, 10, false, "morabaha").errorCode, "INVALID_PRINCIPAL");
    assert.equal(esm.calculateEarlySettlement(badP, 18, 12, 6, { contractType: "morabaha" }).errorCode, "INVALID_PRINCIPAL");
  }
  assert.equal(esm.calculateEqualInstallments(100_000_000, 18, 361, { contractType: "morabaha" }).errorCode, "INVALID_TERM");
  assert.equal(esm.calculateSteppedInstallments(100_000_000, 18, 361, 10, false, "morabaha").errorCode, "INVALID_TERM");
  assert.equal(esm.calculateQarzAlHasaneh(100_000_000, 4, 361, "equal_monthly").errorCode, "INVALID_TERM");
});

test("REG-IND-B05-B09-validation-and-jalali-hardening", () => {
  // 0% annual_11m partial year with restrict must fail closed
  const r0 = esm.calculateQarzAlHasaneh(100_000_000, 0, 13, "annual_11m", true, { partialYearPolicy: "restrict" });
  assert.equal(r0.errorCode, "ANNUAL_11M_PARTIAL_YEAR_UNVERIFIED");
  // calculateLoan([]) must return invalid object error
  const arrRes = esm.calculateLoan([] as never);
  assert.equal(arrRes.ok, false);
  if (!arrRes.ok) assert.match(arrRes.error, /آبجکت/);
  // Strict boolean enforcement
  const b1 = esm.calculateLoan({ mode: "equal", principalToman: 100_000_000, annualRatePercent: 18, termMonths: 12, includeSchedule: "false" });
  const b2 = esm.calculateLoan({ mode: "equal", principalToman: 100_000_000, annualRatePercent: 4, termMonths: 13, qarzMethod: "annual_11m", allowIllustrativePartialYear: "true" });
  assert.equal(b1.ok, false);
  if (!b1.ok) assert.equal(b1.errorCode, "INVALID_BOOLEAN");
  assert.equal(b2.ok, false);
  if (!b2.ok) assert.equal(b2.errorCode, "INVALID_BOOLEAN");
  // parseStrictNumber rejects newline/tab
  assert.ok(Number.isNaN(esm.parseStrictNumber("100\n", true)));
  assert.ok(Number.isNaN(esm.parseStrictNumber("100\r", true)));
  assert.ok(Number.isNaN(esm.parseStrictNumber("100\t", true)));
  // addJalaliMonths guards & classifyJalaliOverdueTier negative elapsed
  assert.throws(() => esm.addJalaliMonths({ year: 1405, month: 1, day: 1 }, 1.5), RangeError);
  assert.throws(() => esm.addJalaliMonths({ year: 1405, month: 1, day: 32 }, 1), RangeError);
  assert.throws(() => esm.classifyJalaliOverdueTier({ year: 1405, month: 6, day: 10 }, { year: 1405, month: 6, day: 1 }), RangeError);
});

test("REG-IND-A03-A04-zero-rate-pigeonhole-and-tiny-interest-disclosure", () => {
  assert.equal(esm.calculateEqualInstallments(1, 0, 2, { contractType: "morabaha" }).errorCode, "INTEGER_ROUNDING_UNREPRESENTABLE");
  assert.equal(esm.calculateSteppedInstallments(1, 0, 2, 10, true, "morabaha").errorCode, "INTEGER_ROUNDING_UNREPRESENTABLE");
  const even = esm.calculateEqualInstallments(10, 0, 6, { includeSchedule: true, contractType: "morabaha" });
  assert.equal(even.errorCode, undefined);
  assert.deepEqual(even.amortizationSchedule!.map((r) => r.payment), [2, 2, 2, 2, 1, 1]);
  assert.equal(even.amortizationSchedule!.at(-1)!.remainingBalance, 0);

  const tiny = esm.calculateEqualInstallments(50_000, 0.01, 36, { includeSchedule: true, contractType: "morabaha" });
  assert.equal(tiny.errorCode, undefined);
  assert.equal(tiny.totalInterestToman, 0);
  const ZERO_INTEREST_NOTE = "سود ماهانه در دقت عدد صحیح تومان به صفر گرد شده است";
  assert.ok(
    (tiny.estimateMeta?.uncertainties ?? []).some((u) => u.includes(ZERO_INTEREST_NOTE)),
    "Tiny positive rate rounding to 0 interest must emit the specific zero-interest disclosure (not merely any unrelated uncertainty)"
  );
  // Confirm 50_000 / 0.01% / 120m (9.59% final-payment adjustment) is rejected under 5% policy
  assert.equal(esm.calculateEqualInstallments(50_000, 0.01, 120, { contractType: "morabaha" }).errorCode, "INTEGER_ROUNDING_UNREPRESENTABLE");
});

test("REG-REV-A01-null-options-handled-safely-esm-cjs", () => {
  // Explicit null options match calculateEqualInstallments fallback-to-defaults convention (no TypeError)
  const qNullE = esm.calculateQarzAlHasaneh(100_000_000, 4, 24, "annual_11m", true, null as never);
  const qUndefE = esm.calculateQarzAlHasaneh(100_000_000, 4, 24, "annual_11m", true, undefined);
  const qDefE = esm.calculateQarzAlHasaneh(100_000_000, 4, 24, "annual_11m", true, {});
  const qNullC = cjs.calculateQarzAlHasaneh(100_000_000, 4, 24, "annual_11m", true, null as never);
  assert.equal(qNullE.errorCode, undefined);
  assert.deepEqual(qNullE, qUndefE);
  assert.deepEqual(qNullE, qDefE);
  assert.deepEqual(qNullE, qNullC);
  assert.equal(
    esm.calculateQarzAlHasaneh(100_000_000, 4, 18, "annual_11m", true, { partialYearPolicy: "bogus" as never }).errorCode,
    "INVALID_PARTIAL_YEAR_POLICY"
  );

  const esNullE = esm.calculateEarlySettlement(100_000_000, 18, 12, 6, null as never);
  const esUndefE = esm.calculateEarlySettlement(100_000_000, 18, 12, 6, undefined);
  const esDefE = esm.calculateEarlySettlement(100_000_000, 18, 12, 6, {});
  const esNullC = cjs.calculateEarlySettlement(100_000_000, 18, 12, 6, null as never);
  assert.equal(esNullE.errorCode, undefined);
  assert.deepEqual(esNullE, esUndefE);
  assert.deepEqual(esNullE, esDefE);
  assert.deepEqual(esNullE, esNullC);
  assert.equal(
    esm.calculateEarlySettlement(100_000_000, 18, 12, 6, { contractType: "morabaha" }).errorCode,
    undefined
  );
  assert.equal(
    esm.calculateEarlySettlement(100_000_000, 18, 12, 6, { contractType: "bogus" as never }).errorCode,
    "INVALID_CONTRACT_TYPE"
  );

  const opNullE = esm.calculateOverduePenalty(10_000_000, 18, 30, undefined, 365, null as never);
  const opUndefE = esm.calculateOverduePenalty(10_000_000, 18, 30, undefined, 365, undefined);
  const opDefE = esm.calculateOverduePenalty(10_000_000, 18, 30, undefined, 365, {});
  const opNullC = cjs.calculateOverduePenalty(10_000_000, 18, 30, undefined, 365, null as never);
  assert.equal(opNullE.errorCode, undefined);
  assert.deepEqual(opNullE, opUndefE);
  assert.deepEqual(opNullE, opDefE);
  assert.deepEqual(opNullE, opNullC);
  assert.equal(
    esm.calculateOverduePenalty(10_000_000, 18, 30, undefined, 365, { contractType: "morabaha" }).errorCode,
    undefined
  );
  assert.equal(
    esm.calculateOverduePenalty(10_000_000, 18, 30, undefined, 365, { penaltyBaseType: "bogus" as never }).errorCode,
    "INVALID_PENALTY_BASE_TYPE"
  );

  // Arrays passed as untyped options are also treated safely as empty defaults (matching non-object fallback)
  assert.deepEqual(esm.calculateQarzAlHasaneh(100_000_000, 4, 24, "annual_11m", true, [] as never), qDefE);
  assert.deepEqual(esm.calculateEarlySettlement(100_000_000, 18, 12, 6, [] as never), esDefE);
  assert.deepEqual(esm.calculateOverduePenalty(10_000_000, 18, 30, undefined, 365, [] as never), opDefE);
});

test("REG-F01-partial-year-restrict-scoped-to-annual-11m-esm-cjs", () => {
  const assertEqMonthly = (
    res: esm.LoanCalculationResult,
    expectedTerm: number,
    expectedZeroFee = false
  ) => {
    assert.equal(res.errorCode, undefined);
    assert.equal(res.contractType, "qarz_al_hasaneh");
    assert.equal(res.qarzMethod, "equal_monthly");
    assert.equal(res.termMonths, expectedTerm);
    assert.equal(res.totalPaymentToman, res.principalToman + res.totalInterestToman);
    if (expectedZeroFee) {
      assert.equal(res.totalInterestToman, 0);
    }
    const sched = res.amortizationSchedule;
    assert.ok(Array.isArray(sched), "Expected amortizationSchedule");
    assert.equal(sched.length, expectedTerm);
    assert.equal(sched.at(-1)!.remainingBalance, 0);
    assert.equal(sched.reduce((s, r) => s + r.principalPortion, 0), res.principalToman);
    assert.equal(sched.reduce((s, r) => s + r.interestPortion, 0), res.totalInterestToman);
    assert.equal(sched.reduce((s, r) => s + r.payment, 0), res.totalPaymentToman);
  };

  for (const [label, pkg] of [["esm", esm], ["cjs", cjs]] as const) {
    // Direct equal_monthly with restrict policy across boundary terms
    for (const term of [12, 13, 18, 24]) {
      const rEq = pkg.calculateQarzAlHasaneh(100_000_000, 4, term, "equal_monthly", true, {
        partialYearPolicy: "restrict",
      });
      assertEqMonthly(rEq, term);
    }
    const rZero = pkg.calculateQarzAlHasaneh(100_000_000, 0, 18, "equal_monthly", true, {
      partialYearPolicy: "restrict",
    });
    assertEqMonthly(rZero, 18, true);

    // Public calculateLoan() API (defaulting allowIllustrativePartialYear to restrict)
    const apiEq = pkg.calculateLoan({
      mode: "equal",
      contractType: "qarz_al_hasaneh",
      qarzMethod: "equal_monthly",
      principalToman: 100_000_000,
      annualRatePercent: 4,
      termMonths: 18,
      includeSchedule: true,
    });
    assert.equal(apiEq.ok, true, `${label}: equal_monthly 4% 18m must succeed`);
    assert.equal(apiEq.status, 200);
    if (apiEq.ok) assertEqMonthly(apiEq.calculation, 18);

    for (const [rate, zeroFee] of [[0, true], [2, false]] as const) {
      const apiDef = pkg.calculateLoan({
        mode: "equal",
        principalToman: 100_000_000,
        annualRatePercent: rate,
        termMonths: 18,
        includeSchedule: true,
      });
      assert.equal(apiDef.ok, true, `${label}: omitted contract/method ${rate}% 18m must succeed`);
      assert.equal(apiDef.status, 200);
      if (apiDef.ok) assertEqMonthly(apiDef.calculation, 18, zeroFee);
    }

    const apiEs = pkg.calculateLoan({
      mode: "early_settlement",
      contractType: "qarz_al_hasaneh",
      qarzMethod: "equal_monthly",
      principalToman: 100_000_000,
      annualRatePercent: 4,
      termMonths: 18,
      settledAtMonth: 6,
    });
    assert.equal(apiEs.ok, true, `${label}: early_settlement equal_monthly 4% 18m must succeed`);
    assert.equal(apiEs.status, 200);
    if (apiEs.ok) {
      assert.equal(apiEs.calculation.qarzMethod, "equal_monthly");
      assert.equal(apiEs.calculation.termMonths, 18);
      assert.ok((apiEs.calculation.settlementPayableAmountToman ?? 0) > 0);
      assert.equal(apiEs.calculation.earlySettlementBreakdown?.rebateKind, "qarz_future_fees_waiver");
    }

    // Negative controls: actual annual_11m partial years MUST stay blocked (including 0%)
    for (const rate of [4, 0]) {
      const blkDirect = pkg.calculateQarzAlHasaneh(100_000_000, rate, 18, "annual_11m", true, {
        partialYearPolicy: "restrict",
      });
      assert.equal(blkDirect.errorCode, "ANNUAL_11M_PARTIAL_YEAR_UNVERIFIED");
      assert.equal(blkDirect.qarzMethod, "annual_11m");

      const blkApi = pkg.calculateLoan({
        mode: "equal",
        contractType: "qarz_al_hasaneh",
        qarzMethod: "annual_11m",
        principalToman: 100_000_000,
        annualRatePercent: rate,
        termMonths: 18,
      });
      assert.equal(blkApi.ok, false);
      assert.equal(blkApi.status, 422);
      if (!blkApi.ok) assert.equal(blkApi.errorCode, "ANNUAL_11M_PARTIAL_YEAR_UNVERIFIED");
    }

    // Whole-year 12-month annual_11m remains allowed under restrict
    const full12 = pkg.calculateQarzAlHasaneh(100_000_000, 4, 12, "annual_11m", true, {
      partialYearPolicy: "restrict",
    });
    assert.equal(full12.errorCode, undefined);
    assert.equal(full12.qarzMethod, "annual_11m");
    assert.equal(full12.amortizationSchedule?.length, 12);
    assert.equal(full12.amortizationSchedule?.at(-1)?.remainingBalance, 0);
  }
});

// =========================================================================
// 7. Remaining documented non-blocking limitations (intentionally preserved)
// =========================================================================
recordLimitation("LIM-04-marriage-ignores-unused-fields", "mode:'marriage' ignores contractType/annualRatePercent/termMonths/principalToman", () => {
  const r = esm.calculateLoan({ mode: "marriage", contractType: "morabaha", annualRatePercent: 25, tier: "standard_300" });
  return r.ok ? { contractType: r.calculation.contractType, rate: r.calculation.annualRatePercent } : r;
});
recordLimitation("LIM-05-qarz-annual11m-0pct-full-year-coercion", "Preserved per baseline snapshot qarz-11m-0pct-36: 0% annual_11m on full multiples of 12 returns qarzMethod='equal_monthly' (partial years now restricted)", () => {
  const r = esm.calculateQarzAlHasaneh(300_000_000, 0, 120, "annual_11m", true);
  return { qarzMethod: r.qarzMethod, monthlyPayment: r.monthlyPayment };
});
recordLimitation("LIM-08-format-math-round-negative", "formatToman(-1000.5) uses JS Math.round (-1000) rather than half-away-from-zero (-1001)", () => esm.formatToman(-1000.5));
recordLimitation("LIM-03-stepped-commercial-only-default", "mode:'stepped' is commercial-only and explicitly defaults to 'morabaha' even at rate<=4%", () => {
  const r = esm.calculateLoan({ mode: "stepped", principalToman: 100_000_000, annualRatePercent: 4, termMonths: 36 });
  return r.ok ? r.calculation.contractType : r;
});

console.log(JSON.stringify({ seed: SEED, passed, failedCount: failed.length, failed, documentedLimitations }, null, 2));
process.exitCode = failed.length === 0 ? 0 : 1;
