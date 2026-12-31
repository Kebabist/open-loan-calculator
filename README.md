<div align="center">

# open-loan-calculator

**Zero-dependency, 36-decimal fixed-point (`BigInt`) Iranian banking loan calculator.**  
Solar Hijri (Jalali) calendar rules · Strict Persian/Arabic-Indic digit validation · Optional standalone React UI

<p>
  <a href="https://www.npmjs.com/package/open-loan-calculator"><img src="https://img.shields.io/npm/v/open-loan-calculator?style=flat-square" alt="npm version" /></a>
  <a href="https://www.npmjs.com/package/open-loan-calculator"><img src="https://img.shields.io/npm/dm/open-loan-calculator?style=flat-square" alt="npm downloads" /></a>
  <a href="https://github.com/Kebabist/open-loan-calculator/actions/workflows/ci.yml"><img src="https://github.com/Kebabist/open-loan-calculator/actions/workflows/ci.yml/badge.svg" alt="CI status" /></a>
  <a href="https://github.com/Kebabist/open-loan-calculator/blob/main/LICENSE"><img src="https://img.shields.io/badge/license-MIT-0f172a?style=flat-square" alt="License: MIT" /></a>
  <img src="https://img.shields.io/badge/dependencies-0%20runtime-047857?style=flat-square" alt="Zero Runtime Dependencies" />
  <img src="https://img.shields.io/badge/precision-36--decimal%20BigInt-1d4ed8?style=flat-square" alt="36-decimal BigInt precision" />
  <img src="https://img.shields.io/badge/TypeScript-ESM%20%2B%20CJS%20%2B%20DTS-3178c6?style=flat-square" alt="TypeScript ESM + CJS + DTS" />
  <img src="https://img.shields.io/badge/node-%3E%3D18-339933?style=flat-square" alt="Node >=18" />
  <img src="https://img.shields.io/badge/i18n-RTL%20fa--IR%20%7C%20LTR%20en--US-b45309?style=flat-square" alt="RTL fa-IR and LTR en-US" />
</p>

<p>
  <b>English</b> · <a href="https://github.com/Kebabist/open-loan-calculator/blob/main/README.fa.md">فارسی</a>
</p>

<p>
  <a href="#features">Features</a> ·
  <a href="#installation">Install</a> ·
  <a href="#quick-start--core-engine">Core API</a> ·
  <a href="#api-reference">API Reference</a> ·
  <a href="#error-codes">Error Codes</a> ·
  <a href="#quick-start--react--nextjs-app-router">React &amp; Next.js</a> ·
  <a href="#financial-assumptions-rounding--defaults">Assumptions</a> ·
  <a href="#compliance-note">Compliance</a> ·
  <a href="#development--verification">Development</a>
</p>

</div>

> **Disclaimer:** Outputs are mathematical, contract-separated estimates based on uniform monthly periods. This library does not provide financial or legal advice and does not guarantee bank loan approval or final contract terms. Only CBI Circular `05/206775` (overdue penalties) has been verified directly against an official primary PDF in this repository's audit; other referenced circulars carry explicit source qualifications below. Final bank schedules may differ due to grace periods, actual 365/366-day accrual, borrower life insurance, credit-scoring fees, stamp/promissory fees, or core-banking rounding.

---

## Why `open-loan-calculator`?

- **Zero runtime dependencies** in the core entrypoint (`open-loan-calculator`) — no React, Next.js, or DOM imports.
- **Exact fixed-point math** (`decimal.ts`) using 36-decimal `BigInt` scaling — eliminates IEEE-754 drift up to **100 billion Toman** and **360 months**.
- **Built-in Solar Hijri (Jalali) engine** (`jalali.ts`) — 33-year leap-year cycle verified across years `1350..1450`.
- **Strict numeric input validation** (`calculateLoan`, `parseStrictNumber`) — accepts ASCII, Persian (`۰-۹`), and Arabic-Indic (`٠-٩`) digits while rejecting hex, octal, binary, scientific strings, and malformed grouping.
- **Optional React UI & standalone CSS** (`open-loan-calculator/react`, `open-loan-calculator/styles.css`) — no Tailwind required, RTL Persian default + LTR English toggle, accessible keyboard tabbing, `aria-live` updates, collapsible schedules, and `--olc-*` CSS theme tokens.
- **Dual distribution** — ships ESM, CommonJS, and TypeScript `.d.ts` declarations (`node >= 18`).

---

## Features

| Mode / Helper | Model Basis & Regulatory Source Status | Key Behavior |
| --- | --- | --- |
| `equal` | Commercial annuity (`morabaha`, `installment_sale`, `joaleh`; `23%` cap attributed to `01/280373` — secondary corroboration) & Qarz-al-Hasaneh (`equal_monthly` or traditional `annual_11m`, commonly cited as `88/233294` — original PDF pending) | Exact Toman reconciliation; `annual_11m` fee accrues strictly on actual posted `remainingBalance`; partial-year policy control |
| `stepped` | Graduated Payment Mortgage (GPM) | Annual step-up (`0–50%`) with negative-amortization guard (commercial contracts only; defaults to `morabaha`) |
| `early_settlement` | Commercial `≥ 90%` unearned-profit rebate floor (cover letter corroborated via secondary archive for `00/256068`; official annex PDF pending); Qarz-al-Hasaneh `100%` future-fee waiver | Optional Jalali date verification (`paymentDateJalali` / `nextDueDateJalali`) |
| `marriage` | Commonly cited 1405 budget tiers (`standard_300`, `youth_350`, `couple_600`, `couple_700`, `veteran_600`, `veteran_700`; 5-page CBI-branded PDF inspected via secondary media host, official `cbi.ir` provenance pending) | Couple tiers modeled as **2 independent contracts**; veteran tiers as **1 contract**; eligibility rules (marriage age/window) are out of scope |
| `calculateOverduePenalty` | **Verified primary PDF:** CBI Circular `05/206775` (1405/08/11, 12 pp) | Qarz-al-Hasaneh fixed `12%`; commercial tiered `+6/+8/+10/+12 pp` over `2 / 6 / 18` Jalali calendar months (returns `null` + lower/upper bounds beyond 2 months where Art. 9 accrual remains ambiguous) |

---

## Installation

```bash
# Core calculation engine only (zero runtime dependencies)
npm install open-loan-calculator

# Optional React UI peer dependencies
npm install react react-dom lucide-react
```

> **Published vs. `main` note:** The currently published npm `latest` release is **`0.1.1`** (matching [GitHub Release `v0.1.1`](https://github.com/Kebabist/open-loan-calculator/releases/tag/v0.1.1), commit `67314b9`), which **predates** two subsequent changes already merged on `main`: **PR #2** (decimal precision hardening and updated `roundToMultiple()` behavior) and **PR #3** (F01 scoping `partialYearPolicy: "restrict"` to `annual_11m`). Installing `open-loan-calculator@latest` or `open-loan-calculator@0.1.1` from npm does **not** include those changes yet; they are slated for a later release (recommended candidate: `0.2.0`). Updating this README on GitHub does not alter the README inside the already-published `0.1.1` tarball.

---

## Quick Start — Core Engine

```ts
import {
  calculateEqualInstallments,
  calculateQarzAlHasaneh,
  calculateMarriageLoan,
  calculateEarlySettlement,
  calculateOverduePenalty,
  calculateLoan,
} from "open-loan-calculator";

// 1. Commercial Morabaha (100M Toman, 23%, 12 months)
const morabaha = calculateEqualInstallments(100_000_000, 23, 12, {
  includeSchedule: true,
  contractType: "morabaha",
});
console.log(morabaha.monthlyPayment); // 9407632

// 2. Marriage Loan (Couple 600M = 2 independent 300M contracts)
const marriage = calculateMarriageLoan("couple_600", "annual_11m");
console.log(marriage.monthlyPayment); // 5454546 (110 principal months)
console.log(marriage.firstMonthPayment); // 24000000 (Year 1 combined fee)

// 3. Validated unified call (accepts Persian digits, returns structured status)
const res = calculateLoan({
  mode: "equal",
  principalToman: "۳۰۰٬۰۰۰٬۰۰۰",
  annualRatePercent: "۱۸",
  termMonths: "۳۶",
  includeSchedule: true,
});

// 4. Early settlement with Jalali date verification
const settlement = calculateEarlySettlement(100_000_000, 23, 12, 6, {
  contractType: "morabaha",
  paymentDateJalali: "1405/05/15",
  nextDueDateJalali: "1405/06/15",
});

// 5. Overdue penalty (CBI Circular 05/206775)
const penalty = calculateOverduePenalty(10_000_000, 4, 30, undefined, 365, {
  contractType: "qarz_al_hasaneh",
});

// 6. Qarz-al-Hasaneh partial-year policy (18 months, non-multiple of 12; `main` post-0.1.1)
const qarzMonthly = calculateQarzAlHasaneh(100_000_000, 4, 18, "equal_monthly", true, {
  partialYearPolicy: "restrict",
});
console.log(qarzMonthly.monthlyPayment); // 5733140 (allowed; totalInterestToman: 3196522)

const qarz11m = calculateQarzAlHasaneh(100_000_000, 4, 18, "annual_11m", true, {
  partialYearPolicy: "restrict",
});
console.log(qarz11m.errorCode); // "ANNUAL_11M_PARTIAL_YEAR_UNVERIFIED"
```

---

## Quick Start — React & Next.js App Router

```tsx
"use client";

import { LoanCalculator } from "open-loan-calculator/react";
import "open-loan-calculator/styles.css";

export function MyCalculator() {
  return (
    <LoanCalculator
      initialAmount={300_000_000}
      initialRate={18}
      initialMonths={36}
      dir="rtl"
      locale="fa-IR"
      onApply={(amount, rate, term, contractType) => {
        console.log({ amount, rate, term, contractType });
      }}
    />
  );
}
```

### Customization, Localization & Theming

| Option | Details |
| --- | --- |
| **Localization / LTR** | Pass `dir="ltr"`, `locale="en-US"`, `currencyLabel="Toman"`, and optional `labels` overrides (`faIRLabels` and `enUSLabels` are exported). |
| **Host integration** | Pass `onApply`, `onChange`, or `adapter={{ onApply, onCalculate, onPenaltyCalculate }}`. |
| **Presets & bounds** | Customize `minAmount`, `maxAmount`, `amountStep`, `amountPresets`, `ratePresets`, and `termPresets` without bypassing statutory validation rules. |
| **CSS theme tokens** | Override `--olc-*` custom properties (e.g., `--olc-navy-950`, `--olc-gold-500`, `--olc-emerald-700`, `--olc-font-sans`). |

See [`examples/nextjs-app`](https://github.com/Kebabist/open-loan-calculator/tree/main/examples/nextjs-app) for a complete Next.js App Router integration example.

---

## API Reference

All core exports are available from `open-loan-calculator` (both ESM and CommonJS with full TypeScript declarations). Options objects tolerate `undefined` and `null` safely at runtime (falling back to documented defaults rather than throwing `TypeError`).

### Calculation & Validation Functions

| Function | Purpose |
| --- | --- |
| `calculateLoan(input)` | Validated single-call dispatcher accepting Persian/Arabic-Indic/ASCII numeric strings; returns `{ ok: true, status: 200, calculation }` or `{ ok: false, status: 403 \| 422, error, errorCode }` |
| `calculateEqualInstallments(principal, rate, months, includeScheduleOrOptions?)` | Reducing-balance annuity (or Qarz-al-Hasaneh when `contractType: "qarz_al_hasaneh"` or omitted at `rate <= 4%`) |
| `calculateQarzAlHasaneh(principal, feeRate, months, qarzMethod?, includeSchedule?, options?)` | Qarz-al-Hasaneh (`<= 4%` cap) with `"equal_monthly"` or `"annual_11m"` schedule and `partialYearPolicy` |
| `calculateCommercialAnnuity(principal, rate, months, contractType?, includeSchedule?)` | Commercial non-participatory annuity (`morabaha`, `installment_sale`, `joaleh`; rejects `qarz_al_hasaneh`) |
| `calculateSteppedInstallments(principal, rate, months, annualStepPercent, includeSchedule?, contractType?)` | Graduated Payment Mortgage (`0–50%` annual step, commercial only) with negative-amortization guard |
| `calculateEarlySettlement(principal, rate, months, settledAtMonth, options?)` | Commercial `>= 90%` unearned-profit rebate floor or Qarz `100%` future-fee waiver with optional Jalali date checks |
| `calculateMarriageLoan(tier?, qarzMethod?)` | Marriage-loan presets (`standard_300`, `youth_350`, `couple_600`, `couple_700`, `veteran_600`, `veteran_700`) |
| `calculateOverduePenalty(amount, rate, lateDays, spread?, daysInYear?, options?)` | Simple daily overdue penalty under CBI Circular `05/206775` (returns `penaltyToman: null` with bounds past 2 Jalali months) |
| `parseStrictNumber(raw, requireInt?)` / `normalizeDigits(raw)` | Strict Persian/Arabic-Indic/ASCII digit parser rejecting hex/octal/binary/scientific/newlines and malformed grouping |

### Utility & Constant Exports

- **Fixed-point decimal (`BigInt`):** `DECIMAL_PRECISION`, `DECIMAL_PRECISION_NUM`, `DECIMAL_SCALE`, `MAX_SAFE_TOMAN_FOR_RIAL`, `dFromNumber`, `dAdd`, `dSub`, `dMul`, `dDiv`, `dPow`, `dPowNegative`, `dRoundInt`, `roundToMultiple`, `toRial`.
- **Solar Hijri (Jalali) calendar:** `JALALI_MIN_YEAR`, `JALALI_MAX_YEAR`, `isJalaliLeapYear`, `getJalaliMonthLength`, `parseJalaliDate`, `formatJalaliDate`, `jalaliToDayNumber`, `diffJalaliDays`, `addJalaliMonths`, `classifyJalaliOverdueTier`.
- **Formatters:** `toPersianDigits`, `toAsciiDigits`, `formatPersianNumber`, `formatPersianPercent`, `formatPersianText`, `formatToman`, `formatMillionToman`, `formatNumber`, `formatCurrency`.
- **Shared bounds & enums:** `MAX_PRINCIPAL_TOMAN`, `MAX_TERM_MONTHS`, `MAX_ANNUAL_RATE_PERCENT`, `MAX_QARZ_RATE_PERCENT`, `MAX_STEP_PERCENT`, `MAX_LATE_DAYS`, `MAX_PENALTY_SPREAD_PERCENT`, `VALID_LOAN_MODES`, `VALID_CONTRACT_TYPES`, `VALID_COMMERCIAL_CONTRACTS`, `VALID_QARZ_METHODS`, `VALID_PARTIAL_YEAR_POLICIES`, `VALID_PENALTY_BASE_TYPES`, `VALID_MARRIAGE_TIERS`, `EXCLUDED_BANK_CHARGES`, `BANK_VARIANCE_NOTE`.

---

## Error Codes

Direct calculation functions return `errorCode` (and `errorMessage`) on invalid or unrepresentable inputs; `calculateLoan()` wraps them in `{ ok: false, status: 403 | 422, error, errorCode }`.

| Category | Error Codes |
| --- | --- |
| **Input & numeric bounds** | `INVALID_PRINCIPAL`, `INVALID_TERM`, `INVALID_RATE`, `INVALID_STEP_RATE`, `INVALID_SETTLED_MONTH`, `INVALID_OVERDUE_AMOUNT`, `OVERDUE_AMOUNT_REQUIRED`, `CONFLICTING_OVERDUE_AMOUNT_PARAMS`, `INVALID_PENALTY_SPREAD`, `INVALID_LATE_DAYS`, `INVALID_DAYS_IN_YEAR`, `INVALID_BOOLEAN`, `MONETARY_OVERFLOW` |
| **Enum & contract rules** | `INVALID_CONTRACT_TYPE`, `INVALID_QARZ_METHOD`, `INVALID_MARRIAGE_TIER`, `INVALID_PARTIAL_YEAR_POLICY`, `INVALID_PENALTY_BASE_TYPE`, `UNSUPPORTED_STEPPED_CONTRACT`, `QARZ_RATE_EXCEEDS_CBI_CAP` |
| **Schedule & date rules** | `INTEGER_ROUNDING_UNREPRESENTABLE`, `NEGATIVE_AMORTIZATION_PROHIBITED`, `ANNUAL_11M_PARTIAL_YEAR_UNVERIFIED`, `INVALID_JALALI_DATE`, `PENALTY_DATES_REQUIRED`, `LATE_DAYS_DATE_MISMATCH` |
| **Compliance containment** | `MODE_DISABLED_COMPLIANCE` (`HTTP 403`) |

---

## Subpath Exports

| Import Path | Contents | Runtime Deps |
| --- | --- | --- |
| `open-loan-calculator` | Financial engine, Jalali helpers, 36-decimal math, `calculateLoan`, formatters, adapter types | None |
| `open-loan-calculator/react` | `LoanCalculator`, `ResultPanel`, `presets`, `labels`, `persian-input` | Optional peers (`react`, `react-dom`, `lucide-react`) |
| `open-loan-calculator/styles.css` | Standalone CSS (`--olc-*` tokens, RTL/LTR logical properties, reduced motion) | None |

---

## Financial Assumptions, Rounding & Defaults

- **Fixed-point rounding & reconciliation:** Intermediate math uses 36-decimal `BigInt` scaling (`DECIMAL_SCALE = 10^36`). Rounding rules differ by function:
  - `dRoundInt()`, `dMul()`, `dDiv()`, and internal `scaleDecimalParts()` / `dRatioPercent()` use **half-away-from-zero** rounding (symmetric for negatives; half-up for positives).
  - **`roundToMultiple(amount, unit)`** (*updated on `main` after `0.1.1`*) uses exact 36-decimal `BigInt` arithmetic with **half-away-from-zero** midpoint rounding (including fractional `0 < unit < 1`) and `+0` normalization (e.g., `roundToMultiple(-1250, 100) === -1300`, `roundToMultiple(1.23, 0.1) === 1.2`, `roundToMultiple(-0.01, 100) === 0`). It returns **`NaN`** for invalid inputs (`unit <= 0`, non-finite inputs, sub-scale units rounding to `0n`) or when the result overflows finite / safe-integer bounds (e.g., `roundToMultiple(Number.MAX_SAFE_INTEGER, 4)` or `roundToMultiple(1e20, 10)`).
  - **Display ratio (`interestToPaymentRatioPercent`):** Computed on `main` via internal single-division `BigInt` `dRatioPercent()` (not exported from root `index.ts`), eliminating 1-ULP double-rounding drift across `12` baseline snapshots (`0` monetary or schedule values changed). Returns `0` (not `NaN`) for non-finite inputs, `denominator <= 0`, or `numerator === 0`.
  - **Commercial early-settlement rebate (`90%`):** Uses exact rational `9 / 10` (`dDiv(dMul(x, 9), 10)`) rather than `dFromNumber(0.9)` on `main` (behaviorally identical across the verified domain).
  - **`toRial()` & `formatToman()`:** Both still use JavaScript `Math.round()` (ties toward `+∞`; documented limitation `LIM-08` for `formatToman(-1000.5)`). `toRial()` multiplies rounded Toman by `10` and throws `RangeError` on non-finite input or if `|rounded| > MAX_SAFE_TOMAN_FOR_RIAL`.
  - Final schedule installments reconcile so `sum(principalPortion) === principalToman`, `sum(interestPortion) === totalInterestToman`, and `remainingBalance === 0`.
- **Qarz-al-Hasaneh `partialYearPolicy` (*fixed on `main` after `0.1.1` — PR #3 / F01*):** Supported values are `"restrict"` and `"illustrative_prorated"` (in `calculateLoan()`, `allowIllustrativePartialYear === true` selects `"illustrative_prorated"`; `false` or omitted selects `"restrict"`). Under `"restrict"`, **only** `qarzMethod: "annual_11m"` on non-multiple-of-12 terms (including `0%`) fails with `ANNUAL_11M_PARTIAL_YEAR_UNVERIFIED` (`HTTP 422` in `calculateLoan()`). `qarzMethod: "equal_monthly"` (explicit or defaulted, in `equal` and `early_settlement` modes, at `0%` or `> 0%`) is permitted for any term `1..360`. Whole-year `annual_11m` multiples (`12, 24, 36, 48, 60, 120`) remain allowed (with pre-existing `LIM-05`: whole-year `0%` `annual_11m` returns `qarzMethod: "equal_monthly"`).
- **Level-payment distortion guard (`5%`):** Positive-rate `equal` and `stepped` schedules reject with `INTEGER_ROUNDING_UNREPRESENTABLE` on any zero-principal stall, early payoff, or final-installment deviation exceeding `5%` of the scheduled installment (and emit an uncertainty disclosure when deviation exceeds `0.1%`, or when positive rates round to zero posted interest). At `0%`, `principalToman < termMonths` is rejected via the Pigeonhole Principle, and even-floor distribution prevents premature payoff when rounding causes zero trailing installments.
- **`annual_11m` fee base:** Annual upfront fees accrue strictly on the actual posted `remainingBalance` at block start (zero balance or `< 13` Toman at `4%` yields `0`), ensuring `0 ≤ fee < remainingBalance` for all positive balances at `≤ 4%`. Because the original `88/233294` PDF has not been verified from an official primary endpoint, this represents a conservative ledger-consistent modeling choice.
- **Consistent contract defaults & direct-API runtime guards:** When `contractType` is omitted, `calculateEqualInstallments`, `calculateEarlySettlement`, and `calculateOverduePenalty` (without custom spread) consistently infer `qarz_al_hasaneh` for `rate ≤ 4%` and `morabaha` for `rate > 4%`. `stepped` mode is commercial-only and always defaults to `morabaha`. Every exported financial function independently validates enums, principal (`1..100B`), term (`1..360`), rates (`0..100`, Qarz `≤ 4`), spreads (`0..100`), and safe-integer monetary bounds at runtime.
- **Direct `calculateOverduePenalty` note:** `calculateLoan` requires integer `overdueAmountToman`, while direct `calculateOverduePenalty()` accepts finite non-negative numbers `≤ 100B` and rounds to integer Toman before calculation.
- **Commercial ceiling note:** The `23%` non-participatory ceiling is commonly attributed to CBI Circular `01/280373` (`280373/01`); primary original text verification remains pending.

### Validation Bounds (Enforced in both `calculateLoan` and Direct Exports)

| Parameter | Allowed Range / Rule |
| --- | --- |
| `principalToman` | Safe integer `1` to `100,000,000,000` Toman (`100B`) |
| `termMonths` | Integer `1` to `360` months (`2..360` for `early_settlement`) |
| `annualRatePercent` | `0` to `100%` (`qarz_al_hasaneh` capped at `<= 4%`) |
| `annualStepPercent` | `0` to `50%` (non-participatory commercial contracts only) |
| `settledAtMonth` | Integer `1` to `termMonths - 1` |
| `lateDays` / `daysInYear` | `0` to `3,650` days; `365` or `366` days/year only |
| `penaltySpreadPercent` | Optional custom spread `0` to `100%` |
| `includeSchedule` / `allowIllustrativePartialYear` | Strict boolean (`true` / `false`) in `calculateLoan` |

### Regulatory Source Verification Status

| Instrument | Status | Scope / Qualification |
| --- | --- | --- |
| `05/206775` (overdue penalty) | **Verified primary PDF** (12 pp) | Confirms Art. 9 base, 9-5 Qarz `12%`, Art. 10 Note 2 cap, `+6/+8/+10/+12 pp`; Art. 9 accrual past 2 Jalali months remains ambiguous (`penaltyToman: null` with bounds) |
| `88/233294` (`annual_11m` Qarz) | Secondary / referenced only | Original PDF unretrieved (`qavanin.ir` gated); later `02/172748` references it. Treat schedule details as illustrative |
| `01/280373` (`23%` ceiling) | Secondary corroboration | Original PDF unretrieved (`qavanin.ir` gated); exact contract-category exceptions unverified |
| `00/256068` (`≥90%` rebate) | Secondary archive (cover letter) | Official CBI PDF and formula annex unverified; exact day-count/annex edge cases unqualified |
| `136314/05` (`score_transfer` ban) | Official index metadata only | Full Article 15 wording unretrieved; conservative `403` containment retained |
| 1405 marriage-loan directive | Secondary media-hosted PDF (5 pp) | Matches `300M/350M/600M/700M`, `120m`, max `4%`; official `cbi.ir` provenance pending |

### Marriage Loan Presets (1405 Budget Tiers · `4%` · `120` months · default `annual_11m`)

| Tier Key | Principal | Contract Structure |
| --- | --- | --- |
| `standard_300` | `300M` Toman | `1 × 300M` |
| `youth_350` | `350M` Toman | `1 × 350M` |
| `couple_600` | `600M` Toman | `2 × 300M` independent contracts |
| `couple_700` | `700M` Toman | `2 × 350M` independent contracts |
| `veteran_600` | `600M` Toman | `1 × 600M` contract |
| `veteran_700` | `700M` Toman | `1 × 700M` contract |

*(Default `annual_11m` models `110` principal months + `10` annual fee months; `equal_monthly` is also supported.)*

---

## Server-Dependent Integration Notes

`calculateLoan()` is a pure, synchronous calculation and validation helper. It intentionally excludes HTTP-layer concerns:

- No `NextResponse`/Express wrappers, rate limiting, CORS, authentication, CSRF checks, body-size limits, or security headers.
- Query-string transport parsing (such as returning `400` for missing URL parameters or validating boolean strings like `"yes"`) belongs in your API route adapter rather than the typed library input.
- Map `{ ok: false, status, error, errorCode }` (`403` / `422`) to HTTP responses inside your endpoint and enforce appropriate transport controls in production.

---

## Compliance Note

Per reported Central Bank of Iran Circular `136314/05` (1405/06/07; official index located, full Article 15 attachment pending primary inspection) restricting informal loan-point advertising and trading, the `score_transfer` calculation mode and its associated solver are **conservatively excluded** from this package's public types, exports, presets, UI, and documentation. Passing `mode: "score_transfer"` at runtime to `calculateLoan()` returns:

```json
{ "ok": false, "status": 403, "errorCode": "MODE_DISABLED_COMPLIANCE" }
```

---

## Development & Verification

Requires **Node.js `>=18`** (CI runs Node `22`), **Python `3.10+`** (for the independent oracle), and Chromium via Playwright (for browser & accessibility tests).

```bash
npm ci
npx playwright install chromium
npm run build
npm run typecheck
npm run typecheck:cjs
npm test
npm run test:edge
npm run test:oracle
npm run test:browser
npm run test:a11y
npm pack --dry-run
```

## Changelog, Contributing & Security

- **Changelog:** [CHANGELOG.md](https://github.com/Kebabist/open-loan-calculator/blob/main/CHANGELOG.md)
- **Releases:** [GitHub Releases](https://github.com/Kebabist/open-loan-calculator/releases)
- **Contributing:** [CONTRIBUTING.md](https://github.com/Kebabist/open-loan-calculator/blob/main/CONTRIBUTING.md)
- **Security Policy:** [SECURITY.md](https://github.com/Kebabist/open-loan-calculator/blob/main/SECURITY.md)

Repository: https://github.com/Kebabist/open-loan-calculator

## License

[MIT](https://github.com/Kebabist/open-loan-calculator/blob/main/LICENSE) — optional peer dependencies (`react`, `react-dom`, `lucide-react`) remain under their own licenses; see [NOTICE](https://github.com/Kebabist/open-loan-calculator/blob/main/NOTICE).
