<div align="center">

# open-loan-calculator

**Zero-dependency, 36-decimal fixed-point (`BigInt`) Iranian banking loan calculator.**  
Solar Hijri (Jalali) calendar rules · Strict Persian/Arabic-Indic digit validation · Optional standalone React UI

<p>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-0f172a?style=flat-square" alt="License: MIT" /></a>
  <img src="https://img.shields.io/badge/dependencies-0%20runtime-047857?style=flat-square" alt="Zero Runtime Dependencies" />
  <img src="https://img.shields.io/badge/precision-36--decimal%20BigInt-1d4ed8?style=flat-square" alt="36-decimal BigInt precision" />
  <img src="https://img.shields.io/badge/TypeScript-ESM%20%2B%20CJS%20%2B%20DTS-3178c6?style=flat-square" alt="TypeScript ESM + CJS + DTS" />
  <img src="https://img.shields.io/badge/node-%3E%3D18-339933?style=flat-square" alt="Node >=18" />
  <img src="https://img.shields.io/badge/i18n-RTL%20fa--IR%20%7C%20LTR%20en--US-b45309?style=flat-square" alt="RTL fa-IR and LTR en-US" />
</p>

<p>
  <b>English</b> · <a href="./README.fa.md">فارسی</a>
</p>

<p>
  <a href="#features">Features</a> ·
  <a href="#installation">Install</a> ·
  <a href="#quick-start--core-engine">Core API</a> ·
  <a href="#quick-start--react--nextjs-app-router">React &amp; Next.js</a> ·
  <a href="#financial-assumptions-rounding--defaults">Assumptions</a> ·
  <a href="#compliance-note">Compliance</a> ·
  <a href="#development--verification">Development</a>
</p>

</div>

> **Disclaimer:** Outputs are mathematical, contract-separated estimates based on uniform monthly periods and published Central Bank of Iran (CBI) circulars. This library does not provide financial or legal advice and does not guarantee bank loan approval or final contract terms. Final bank schedules may differ due to grace periods, actual 365/366-day accrual, borrower life insurance, credit-scoring fees, stamp/promissory fees, or core-banking rounding.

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

| Mode / Helper | Contract Rules & Regulatory Basis | Key Behavior |
| --- | --- | --- |
| `equal` | Commercial annuity (`morabaha`, `installment_sale`, `joaleh`) & Qarz-al-Hasaneh (`equal_monthly` or traditional `annual_11m`) | Exact Toman schedule reconciliation; strict partial-year policy control for `annual_11m` |
| `stepped` | Graduated Payment Mortgage (GPM) | Annual step-up (`0–50%`) with CBI negative-amortization guard (commercial contracts only) |
| `early_settlement` | Commercial `≥ 90%` unearned-profit rebate floor (CBI Circular `00/256068`); Qarz-al-Hasaneh `100%` future-fee waiver | Optional Jalali date verification (`paymentDateJalali` / `nextDueDateJalali`) |
| `marriage` | 1405 budget tiers (`standard_300`, `youth_350`, `couple_600`, `couple_700`, `veteran_600`, `veteran_700`) | Couple tiers modeled as **2 independent contracts**; veteran tiers as **1 contract** |
| `calculateOverduePenalty` | CBI Circular `05/206775` (1405/08/11) | Qarz-al-Hasaneh fixed `12%`; commercial tiered `+6/+8/+10/+12 pp` over `2 / 6 / 18` Jalali calendar months (returns `null` + lower/upper bounds beyond 2 months where Art. 9 accrual remains ambiguous) |

---

## Installation

```bash
# Core calculation engine only (zero runtime dependencies)
npm install open-loan-calculator

# Optional React UI peer dependencies
npm install react react-dom lucide-react
```

---

## Quick Start — Core Engine

```ts
import {
  calculateEqualInstallments,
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

See [`examples/nextjs-app`](./examples/nextjs-app) for a complete Next.js App Router integration example.

---

## Subpath Exports

| Import Path | Contents | Runtime Deps |
| --- | --- | --- |
| `open-loan-calculator` | Financial engine, Jalali helpers, 36-decimal math, `calculateLoan`, formatters, adapter types | None |
| `open-loan-calculator/react` | `LoanCalculator`, `ResultPanel`, `presets`, `labels`, `persian-input` | Optional peers (`react`, `react-dom`, `lucide-react`) |
| `open-loan-calculator/styles.css` | Standalone CSS (`--olc-*` tokens, RTL/LTR logical properties, reduced motion) | None |

---

## Financial Assumptions, Rounding & Defaults

- **Fixed-point rounding & reconciliation:** Intermediate math uses 36-decimal `BigInt` scaling (`DECIMAL_SCALE = 10^36`). Monetary Toman outputs round half-up to integers (`dRoundInt`), and final schedule installments reconcile so `sum(principalPortion) === principalToman`, `sum(interestPortion) === totalInterestToman`, and `remainingBalance === 0`. `toRial()` converts Toman outputs by `×10`.
- **Commercial ceiling note:** Non-participatory annuity ceiling references CBI `23%` (Circular `280373/01`).

### Validation Bounds (`calculateLoan`)

| Parameter | Allowed Range / Rule |
| --- | --- |
| `principalToman` | Integer `1` to `100,000,000,000` Toman (`100B`) |
| `termMonths` | Integer `1` to `360` months |
| `annualRatePercent` | `0` to `100%` (`qarz_al_hasaneh` capped at `<= 4%`) |
| `annualStepPercent` | `0` to `50%` (non-participatory commercial contracts only) |
| `settledAtMonth` | Integer `1` to `termMonths - 1` |
| `lateDays` / `daysInYear` | `0` to `3,650` days; `365` or `366` days/year only |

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

Per Central Bank of Iran Circular `136314/05` (1405/06/07) restricting informal loan-point advertising and trading, the `score_transfer` calculation mode and its associated solver are **intentionally excluded** from this package's public types, exports, presets, UI, and documentation. Passing `mode: "score_transfer"` at runtime to `calculateLoan()` returns:

```json
{ "ok": false, "status": 403, "errorCode": "MODE_DISABLED_COMPLIANCE" }
```

---

## Development & Verification

```bash
npm install
npm run build
npm run typecheck
npm test
npm pack --dry-run
```

Repository: https://github.com/Kebabist/open-loan-calculator

## License

[MIT](./LICENSE) — optional peer dependencies (`react`, `react-dom`, `lucide-react`) remain under their own licenses; see [NOTICE](./NOTICE).
