# open-loan-calculator

Zero-dependency, 36-decimal fixed-point (`BigInt`) Iranian banking loan calculator with Solar Hijri (Jalali) calendar rules, strict Persian/Arabic-Indic digit validation, and an optional standalone React UI (`open-loan-calculator/react` + `open-loan-calculator/styles.css`).

> **Important:** Outputs are mathematical contract-separated estimates based on uniform monthly periods and published Central Bank of Iran (CBI) circulars. This library does not provide financial or legal advice and does not guarantee bank loan approval or final contract terms. Final bank contract schedules may differ due to grace periods, actual 365/366-day accrual, borrower life insurance, credit-scoring fees, stamp/promissory fees, or core-banking rounding.

## Features

- **Zero runtime dependencies** in the core entrypoint (`open-loan-calculator`). No React, Next.js, or DOM imports.
- **36-decimal `BigInt` fixed-point arithmetic** (`decimal.ts`) — eliminates IEEE-754 drift up to 100 billion Toman and 360 months.
- **Solar Hijri (Jalali) calendar engine** (`jalali.ts`) — 33-year leap-year cycle verified across years `1350..1450`.
- **Contract-separated CBI modes:**
  - `equal` — Commercial annuity (`morabaha`, `installment_sale`, `joaleh`) and Qarz-al-Hasaneh (`equal_monthly` or traditional `annual_11m`, with strict partial-year policy control).
  - `stepped` — Graduated Payment Mortgage (GPM) with CBI negative-amortization guard.
  - `early_settlement` — Commercial `>= 90%` unearned profit rebate floor (CBI Circular `00/256068`) with optional Jalali date eligibility checks, and Qarz-al-Hasaneh `100%` future-fee waiver.
  - `marriage` — Marriage loan tiers (`standard_300`, `youth_350`, `couple_600`, `couple_700`, `veteran_600`, `veteran_700`), modeling couple tiers as 2 independent contracts.
  - `calculateOverduePenalty` — CBI Circular `05/206775` (1405/08/11): Qarz-al-Hasaneh fixed `12%`, commercial tiered `+6/+8/+10/+12 pp` using `2 / 6 / 18` Solar Hijri calendar months (returns `null` + lower/upper bounds beyond 2 months where Art. 9 accrual remains ambiguous).
- **Strict input validation & parser** (`calculateLoan`, `parseStrictNumber`) accepting ASCII, Persian (`۰-۹`), and Arabic-Indic (`٠-٩`) digits while rejecting hex, octal, binary, scientific strings, and malformed grouping.
- **Optional React UI & standalone CSS** (`open-loan-calculator/react`, `open-loan-calculator/styles.css`) — no Tailwind required, RTL Persian default + LTR English toggle, accessible keyboard tabbing, `aria-live` updates, collapsible annual/stepped/monthly schedules, and `--olc-*` CSS theme tokens.
- **Dual ESM + CommonJS + TypeScript declarations** (`>=18` Node engines).

## Financial Assumptions, Rounding & Canonical Iranian Defaults

- **Fixed-point rounding & reconciliation:** Intermediate math uses 36-decimal `BigInt` scaling (`DECIMAL_SCALE = 10^36`). Monetary Toman outputs round half-up to integers (`dRoundInt`), and final schedule installments reconcile so `sum(principalPortion) === principalToman`, `sum(interestPortion) === totalInterestToman`, and `remainingBalance === 0`. `toRial()` converts Toman outputs by `×10`.
- **Canonical validation bounds (`calculateLoan`):**
  - Principal (`principalToman`): integer `1` to `100,000,000,000` Toman (`100B`).
  - Term (`termMonths`): integer `1` to `360` months.
  - Rate (`annualRatePercent`): `0` to `100%`; `qarz_al_hasaneh` is capped at `<= 4%`.
  - Stepped annual increase (`annualStepPercent`): `0` to `50%` (non-participatory commercial contracts only).
  - Early settlement (`settledAtMonth`): integer `1` to `termMonths - 1` (models the conservative `90%` unearned-profit rebate floor for eligible commercial installments and `100%` future-fee waiver for Qarz-al-Hasaneh).
  - Overdue penalty (`lateDays` / `daysInYear`): `0` to `3,650` days; `365` or `366` days/year only.
- **Canonical Iranian statutory defaults:**
  - Marriage loan presets (1405 budget tiers, `4%`, `120` months, default `annual_11m` = `110` principal months + `10` annual fee months): `standard_300` (`300M` Toman), `youth_350` (`350M`), `couple_600` (`2 × 300M` independent contracts), `couple_700` (`2 × 350M` independent contracts), `veteran_600` (`1 × 600M` contract), and `veteran_700` (`1 × 700M` contract).
  - Commercial non-participatory annuity ceiling note: up to CBI `23%` (Circular `280373/01`).
  - All defaults can be overridden in the React UI (`minAmount`, `maxAmount`, `amountPresets`, `ratePresets`, `termPresets`) without disabling statutory validation rules.

## Server-Dependent Integration Notes

`calculateLoan()` is a pure, synchronous calculation and validation helper. It intentionally excludes HTTP-layer concerns:

- No `NextResponse`/Express wrappers, rate limiting, CORS, authentication, CSRF checks, body-size limits, or security headers.
- Query-string transport parsing (such as returning `400` for missing URL parameters or validating boolean strings like `"yes"`) belongs in your API route adapter rather than the typed library input.
- Map `{ ok: false, status, error, errorCode }` (`403` / `422`) to HTTP responses inside your endpoint and enforce appropriate transport controls in production.

## Compliance Note (`score_transfer` Excluded)

Per Central Bank of Iran Circular `136314/05` (1405/06/07) restricting informal loan-point advertising and trading, the score-transfer calculation mode and its associated solver are **intentionally excluded** from this package's public types, exports, presets, UI, and documentation. Passing `mode: "score_transfer"` at runtime to `calculateLoan()` returns `{ ok: false, status: 403, errorCode: "MODE_DISABLED_COMPLIANCE" }` without exposing any score-transfer calculations.

## Installation

```bash
# Core calculation engine only (zero dependencies)
npm install open-loan-calculator

# Optional React UI peer dependencies
npm install react react-dom lucide-react
```

## Quick Start — Core Engine (Zero React)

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

// 3. Validated unified call (accepts Persian digits and returns structured status)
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

### Customization & Adapter Hooks

- **Localization / LTR:** pass `dir="ltr"`, `locale="en-US"`, `currencyLabel="Toman"`, and optional `labels` overrides (`faIRLabels` and `enUSLabels` are exported).
- **Host integration:** pass `onApply`, `onChange`, or `adapter={{ onApply, onCalculate, onPenaltyCalculate }}`.
- **Presets & bounds:** customize `minAmount`, `maxAmount`, `amountStep`, `amountPresets`, `ratePresets`, and `termPresets` without bypassing statutory contract checks (such as Qarz-al-Hasaneh `<= 4%` cap or negative-amortization rejection).
- **Theming:** override `--olc-*` CSS custom properties (e.g., `--olc-navy-950`, `--olc-gold-500`, `--olc-emerald-700`, `--olc-font-sans`).

## Subpath Exports

| Import Path | Contents | Runtime Deps |
| --- | --- | --- |
| `open-loan-calculator` | Financial engine, Jalali helpers, 36-decimal math, `calculateLoan`, formatters, adapter types | None |
| `open-loan-calculator/react` | `LoanCalculator`, `ResultPanel`, `presets`, `labels`, `persian-input` | Optional peers (`react`, `react-dom`, `lucide-react`) |
| `open-loan-calculator/styles.css` | Standalone CSS (`--olc-*` tokens, RTL/LTR logical properties, reduced motion) | None |

## Development & Verification

```bash
npm install
npm run build
npm run typecheck
npm test
npm pack --dry-run
```

Repository: https://github.com/Kebabist/open-loan-calculator-clean

See [examples/nextjs-app](./examples/nextjs-app) for a Next.js App Router integration example.

## License

[MIT](./LICENSE). Optional peer dependencies (`react`, `react-dom`, `lucide-react`) remain under their own licenses; see [NOTICE](./NOTICE).
