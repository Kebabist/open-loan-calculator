# Contributing

Thank you for your interest in contributing to `open-loan-calculator`.

## Guidelines

1. **Preserve financial accuracy:** All calculation code must use `decimal.ts` (36-decimal `BigInt`) rather than raw floating-point arithmetic for monetary rounding.
2. **Keep core zero-dependency:** Never add React, Next.js, DOM globals, or runtime npm dependencies inside `src/core/`.
3. **Honor compliance exclusions:** Do not reintroduce `score_transfer` calculations, pricing, or presets into public exports or UI.
4. **Verify regulatory changes:** Any update to CBI statutory caps, marriage loan tiers, early-settlement floors, or overdue penalty spreads must cite the specific published circular and include boundary regression tests.
5. **Test both ESM and CJS:** Run `npm run build`, `npm run typecheck`, the differential parity suite, and smoke tests before submitting a PR.
