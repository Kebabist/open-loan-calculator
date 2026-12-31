# Changelog

All notable changes to `open-loan-calculator` will be documented in this file.

## [Unreleased]

## [0.2.1] - 2026-12-31

### Fixed (Public Parser Input Parity — PR #8)
- Enforced `Number.isSafeInteger(value)` when `integerOnly` is `true` and normalized numeric `-0` to `+0` on the numeric input path of exported `parseStrictNumber()` (`src/core/validation.ts`), matching the existing string-input behavior across both ESM and CJS builds.
- Preserved valid safe integers, finite decimal inputs with `integerOnly = false`, Persian/Arabic digit parsing, and all `calculateLoan()` domain bounds (`overdueAmountToman` `1..100B`, `daysInYear` `365 | 366`, `lateDays` `0..3650`, `principalToman` `1..100B`, `termMonths` `1..360`, `settledAtMonth` `1..term - 1`); zero financial formulas, snapshots, or runtime dependencies changed.
- Added `REG-VAL-01-parseStrictNumber-number-safe-int-and-neg-zero` and `REG-VAL-02-parseStrictNumber-string-number-parity-and-bounded-api` in `tests/audit-edge-and-property.test.ts` covering `Number.MAX_SAFE_INTEGER`, `Number.MIN_SAFE_INTEGER`, `±(MAX_SAFE_INTEGER + 1)` / `±(MAX_SAFE_INTEGER + 2)`, odd unsafe integer strings, `±0` via `Object.is()`, finite decimals, `NaN`/`±Infinity`, Persian/Arabic digits, and `calculateLoan()` ESM/CJS parity.

## [0.2.0] - 2026-12-31

### Fixed (Qarz-al-Hasaneh Partial-Year Policy — PR #3 / F01)
- Scoped the `partialYearPolicy: "restrict"` guard in `calculateQarzAlHasaneh()` (`src/core/loan-math.ts`) exclusively to `qarzMethod === "annual_11m"` so non-multiple-of-12-month `equal_monthly` schedules (explicit or defaulted via `calculateLoan()` in `equal` and `early_settlement` modes, at `0%` or positive fee rates) are no longer rejected with `ANNUAL_11M_PARTIAL_YEAR_UNVERIFIED` (`HTTP 422`).
- Preserved `ANNUAL_11M_PARTIAL_YEAR_UNVERIFIED` for partial-year `annual_11m` schedules (including `0%`) under `partialYearPolicy: "restrict"`, and preserved whole-year (`12, 24, 36, 48, 60, 120` month) `annual_11m` behavior (`LIM-05` whole-year `0%` coercion unchanged).
- Added `REG-F01-partial-year-restrict-scoped-to-annual-11m-esm-cjs` to `tests/audit-edge-and-property.test.ts` covering both ESM and CJS outputs.

### Fixed (Decimal Precision Hardening — PR #2)
- Replaced two-step IEEE-754 `(totalInterest / totalPayment) * 100` display-ratio calculations across all five `loan-math.ts` sites with internal `BigInt` single-division `dRatioPercent()`, eliminating 1-ULP double-rounding drift on `12` baseline snapshots (`10` direct + `2` API; `5.551e-17` to `-1.421e-14`; zero monetary or schedule values changed). Returns `0` (not `NaN`) for non-finite inputs, `denominator <= 0`, or `numerator === 0`.
- Upgraded `roundToMultiple()` in `src/core/decimal.ts` to exact 36-decimal `BigInt` arithmetic with half-away-from-zero midpoint rounding, accurate fractional units (`0 < unit < 1`), `+0` normalization, and `NaN` on invalid inputs (`unit <= 0`, non-finite, sub-scale units rounding to `0n`) or finite / safe-integer overflow. **(Observable behavior change vs `0.1.1`: e.g. `roundToMultiple(-1250, 100)` is now `-1300`, `roundToMultiple(1.23, 0.1)` is now `1.2`, and unsafe integral overflow returns `NaN`.)**
- Unified decimal-string scaling around a single half-away-from-zero helper in `src/core/decimal.ts` (`dFromString` internal helper for strict caller decimal strings + shared `dToNumber` replacing duplicate closure in `calculateOverduePenalty`), keeping `src/core/index.ts` public exports unchanged.
- Expressed the commercial early-settlement `90%` unearned-profit rebate floor as exact rational `9 / 10` (`dDiv(dMul(x, 9), 10)`) instead of `dFromNumber(0.9)` (behaviorally identical across the verified domain).
- Extended `tests/audit-edge-and-property.test.ts` with `REG-DEC-05`..`REG-DEC-10` and added independent Python `fractions.Fraction` ratio checks to `tests/audit-oracle.py`.

### Changed (Documentation & Release Finalization — PR #4, PR #5)
- Documented per-function rounding semantics (`half-away-from-zero` vs `Math.round()` in `toRial()`/`formatToman()`), `roundToMultiple()` changes, and `annual_11m`-only `partialYearPolicy: "restrict"` behavior (with side-by-side `equal_monthly` vs `annual_11m` Quick Start example) in `README.md` and `README.fa.md`.
- Bumped `package.json` and `package-lock.json` to `0.2.0` (PR #5) and updated release-summary notices in `README.md` and `README.fa.md` for `v0.2.0`.

## [0.1.1] - 2026-12-30

### Changed (npm Registry Metadata & Documentation)
- Added full API reference, exported utility/constant index, and complete 27-code runtime error table to `README.md` (with matching pointer in `README.fa.md`).
- Replaced relative links (`./examples/nextjs-app`, `./README.fa.md`, `./README.md`, `./LICENSE`, `./NOTICE`) with absolute GitHub URLs so all links work cleanly on `npmjs.com` where repository-only directories are excluded.
- Added `npm version`, `npm downloads`, and GitHub Actions `CI` badges to `README.md` and `README.fa.md`.
- Added `"author": "Kebabist"`, `"publishConfig": { "access": "public" }`, and explicit `"README.fa.md"` entry in `package.json`.

## [0.1.0] - 2026-12-30

### Added
- Standalone zero-dependency core package (`open-loan-calculator`) with 36-decimal `BigInt` arithmetic (`decimal.ts`), Solar Hijri calendar utilities (`jalali.ts`), and contract-separated CBI loan engine (`loan-math.ts`).
- Strict input parser and validated `calculateLoan()` dispatcher (`validation.ts`) matching canonical API parsing rules and returning `403 MODE_DISABLED_COMPLIANCE` when disabled `score_transfer` is requested at runtime.
- Zero-dependency Persian/Latin numeric and currency formatters (`format.ts`) and host integration adapter types (`adapter.ts`).
- Optional React UI subpath (`open-loan-calculator/react`) with `"use client"` support, RTL/LTR direction toggle, `fa-IR` / `en-US` label sets, keyboard tab navigation, `aria-live` status updates, collapsible schedules, and `onApply` / `adapter` callbacks.
- Optional standalone stylesheet (`open-loan-calculator/styles.css`) using `--olc-*` CSS custom properties with no Tailwind requirement.
- Dual ESM + CommonJS + TypeScript `.d.ts` build and Next.js App Router example (`examples/nextjs-app/`).
- Differential parity test suite verifying exact equality against canonical reference snapshots and randomized seeded loans.
- Declared `playwright`, `axe-core`, and `esbuild` (`^0.28.2`) as `devDependencies`, added standalone `tests/browser/verify-a11y.mjs`, added cross-platform `scripts/run-oracle.mjs` launcher for `npm run test:oracle` (`REV-D01`), added `npm` scripts (`typecheck:cjs`, `test:edge`, `test:oracle`, `test:browser`, `test:a11y`), added `.github/workflows/ci.yml`, and added `examples/nextjs-app/README.md`.

### Fixed (Financial & Direct-API Validation)
- Enforced runtime validation across all directly exported calculation functions (`calculateQarzAlHasaneh`, `calculateCommercialAnnuity`, `calculateEqualInstallments`, `calculateSteppedInstallments`, `calculateEarlySettlement`, `calculateMarriageLoan`, `calculateOverduePenalty`) reusing shared bounds/enum constants (`INVALID_CONTRACT_TYPE`, `INVALID_QARZ_METHOD`, `INVALID_MARRIAGE_TIER`, `INVALID_PARTIAL_YEAR_POLICY`, `INVALID_PENALTY_BASE_TYPE`, `QARZ_RATE_EXCEEDS_CBI_CAP`, `MONETARY_OVERFLOW`).
- Blocked `"qarz_al_hasaneh"` bypass in `calculateCommercialAnnuity` and rejected upper-bound rate/spread/amount overflows in `calculateOverduePenalty`.
- Unified default contract inference (`rate <= 4%` → `qarz_al_hasaneh`) across `calculateEqualInstallments`, `calculateEarlySettlement`, and `calculateOverduePenalty` (without custom spread), resolving the `LIM-07` 16.7% discrepancy.
- Hardened `toRial()` (`MAX_SAFE_TOMAN_FOR_RIAL`), `calculateLoan([])`, strict boolean validation (`INVALID_BOOLEAN`), newline/tab rejection in `parseStrictNumber`, `addJalaliMonths` integer/day guards, and `classifyJalaliOverdueTier` negative-elapsed `RangeError`.
- Handled explicit `null` / non-object options safely in `calculateQarzAlHasaneh`, `calculateEarlySettlement`, and `calculateOverduePenalty`, matching `calculateEqualInstallments` defaults (`REV-A01`).
- Changed `annual_11m` annual fee base to actual posted `remainingBalance`, guaranteeing `0 <= fee < remainingBalance` for all positive balances at `<= 4%` and preventing phantom-base overcharges on tiny principals.
- Moved `annual_11m` `partialYearPolicy: "restrict"` check ahead of the `0%` shortcut so non-multiples of 12 are consistently restricted.
- Tightened level-payment final-installment distortion guard from `25%` to dimensionally pure `5%` (`INTEGER_ROUNDING_UNREPRESENTABLE`), added Pigeonhole `principal < termMonths` rejection and even-floor distribution at `0%`, and added rounding disclosures (`>0.1%` adjustment or positive rate rounding to `0` posted interest).

### Changed (Accessibility, Reproducibility & Documentation)
- Changed `.olc-root` from bare `<div>` to semantic `<section>` landmark (`aria-prohibited-attr` cleared in `axe-core`).
- Switched `tests/browser/verify-ui.mjs` and `tests/browser/verify-a11y.mjs` to `esbuild`'s programmatic JS API so browser and accessibility checks run cleanly on Linux, macOS, and Windows regardless of `postinstall` state.
- Strengthened the zero-interest rounding disclosure assertion in `tests/audit-edge-and-property.test.ts` to match the specific disclosure message (`REV-T01`).
- Qualified regulatory claims in `README.md`, `README.fa.md`, `src/core/loan-math.ts`, `src/core/validation.ts`, and `src/react/labels.ts` (plus matching text-only updates in `tests/baseline/reference-snapshots.json`) to distinguish primary-verified `05/206775` from circulars pending original official primary-source retrieval (`88/233294`, `01/280373`, `00/256068`, `136314/05`, and official `cbi.ir` 1405 marriage-loan provenance) (`REV-R01`).
