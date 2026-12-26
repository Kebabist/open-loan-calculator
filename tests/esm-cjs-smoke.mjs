import assert from "node:assert/strict";
import * as calc from "../dist/esm/core/index.js";

// Pure Node ESM smoke test (no React, no DOM, no tsx)
const eq = calc.calculateEqualInstallments(100_000_000, 23, 12, { includeSchedule: true, contractType: "morabaha" });
assert.equal(eq.monthlyPayment, 9_407_632);
assert.equal(eq.amortizationSchedule?.length, 12);
assert.equal(eq.amortizationSchedule?.at(-1)?.remainingBalance, 0);

const m = calc.calculateMarriageLoan("couple_600", "annual_11m");
assert.equal(m.monthlyPayment, 5_454_546);
assert.equal(m.estimateMeta?.contractCount, 2);

const blocked = calc.calculateLoan({ mode: "score_transfer", principalToman: 100_000_000, annualRatePercent: 4, termMonths: 12 });
assert.equal(blocked.ok, false);
assert.equal(blocked.status, 403);
assert.equal(blocked.errorCode, "MODE_DISABLED_COMPLIANCE");

assert.equal("calculateScoreTransferLoan" in calc, false);
console.log("PASS esm-smoke (zero React, pure Node ESM)");
