# Changelog

All notable changes to `open-loan-calculator` will be documented in this file.

## [0.1.0] - 2026-12-26

### Added
- Standalone zero-dependency core package (`open-loan-calculator`) with 36-decimal `BigInt` arithmetic (`decimal.ts`), Solar Hijri calendar utilities (`jalali.ts`), and contract-separated CBI loan engine (`loan-math.ts`).
- Strict input parser and validated `calculateLoan()` dispatcher (`validation.ts`) matching canonical API parsing rules and returning `403 MODE_DISABLED_COMPLIANCE` when disabled `score_transfer` is requested at runtime.
- Zero-dependency Persian/Latin numeric and currency formatters (`format.ts`) and host integration adapter types (`adapter.ts`).
- Optional React UI subpath (`open-loan-calculator/react`) with `"use client"` support, RTL/LTR direction toggle, `fa-IR` / `en-US` label sets, keyboard tab navigation, `aria-live` status updates, collapsible schedules, and `onApply` / `adapter` callbacks.
- Optional standalone stylesheet (`open-loan-calculator/styles.css`) using `--olc-*` CSS custom properties with no Tailwind requirement.
- Dual ESM + CommonJS + TypeScript `.d.ts` build and Next.js App Router example (`examples/nextjs-app/`).
- Differential parity test suite verifying exact equality against canonical reference snapshots and randomized seeded loans.
