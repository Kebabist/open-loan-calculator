const assert = require("node:assert/strict");
const calc = require("../dist/cjs/core/index.js");

// Pure Node CJS smoke test (no React, no DOM, no tsx)
const eq = calc.calculateEqualInstallments(100_000_000, 23, 12, { includeSchedule: true, contractType: "morabaha" });
assert.equal(eq.monthlyPayment, 9_407_632);
assert.equal(eq.amortizationSchedule.length, 12);
assert.equal(eq.amortizationSchedule[11].remainingBalance, 0);

const m = calc.calculateMarriageLoan("standard_300", "annual_11m");
assert.equal(m.monthlyPayment, 2_727_273);
assert.equal(m.firstMonthPayment, 12_000_000);

const blocked = calc.calculateLoan({ mode: "score_transfer", principalToman: 100_000_000, annualRatePercent: 4, termMonths: 12 });
assert.equal(blocked.ok, false);
assert.equal(blocked.status, 403);
assert.equal(blocked.errorCode, "MODE_DISABLED_COMPLIANCE");

assert.equal("calculateScoreTransferLoan" in calc, false);
console.log("PASS cjs-smoke (zero React, pure Node CJS)");
