import type { ContractType, LoanMode, MarriageTier } from "../core/loan-math.js";

/**
 * Returns contract-accurate Persian cost terminology:
 * Qarz-al-Hasaneh charges a service fee (کارمزد), whereas exchange contracts charge profit (سود).
 */
export function getLoanCostLabel(
  contractType?: ContractType,
  locale: "fa-IR" | "en-US" = "fa-IR"
): string {
  if (locale === "en-US") {
    return contractType === "qarz_al_hasaneh" ? "fee" : "profit";
  }
  return contractType === "qarz_al_hasaneh" ? "کارمزد" : "سود";
}

export const CALCULATOR_TABS: readonly { key: LoanMode; label: string }[] = [
  { key: "equal", label: "اقساط معمولی" },
  { key: "stepped", label: "اقساط پلکانی" },
  { key: "early_settlement", label: "تسویه زودتر" },
  { key: "marriage", label: "وام ازدواج" },
];

export const AMOUNT_PRESETS = [
  50_000_000,
  100_000_000,
  200_000_000,
  300_000_000,
  500_000_000,
  700_000_000,
] as const;

export const RATE_PRESETS = [
  { r: 4, label: "قرض‌الحسنه ۴٪" },
  { r: 18, label: "بانکی ۱۸٪" },
  { r: 21, label: "صنوف ۲۱٪" },
  { r: 23, label: "مرابحه ۲۳٪" },
] as const;

export const RATE_PRESETS_EN = [
  { r: 4, label: "Qarz 4%" },
  { r: 18, label: "Bank 18%" },
  { r: 21, label: "Guild 21%" },
  { r: 23, label: "Morabaha 23%" },
] as const;

export const TERM_PRESETS = [12, 24, 36, 48, 60] as const;

export const MARRIAGE_TIERS: readonly { key: MarriageTier; title: string; desc: string }[] = [
  { key: "standard_300", title: "۳۰۰ میلیون تومان", desc: "هر یک از زوجین (۱ قرارداد)" },
  { key: "youth_350", title: "۳۵۰ میلیون تومان", desc: "زوج زیر ۲۵ یا زوجه ۲۳" },
  { key: "couple_600", title: "۶۰۰ میلیون تومان", desc: "مجموع ۲ قرارداد عادی" },
  { key: "couple_700", title: "۷۰۰ میلیون تومان", desc: "مجموع ۲ قرارداد جوان" },
  { key: "veteran_600", title: "۶۰۰ میلیون (ایثارگر)", desc: "۱ قرارداد — ۲ برابر پایه" },
  { key: "veteran_700", title: "۷۰۰ میلیون (ایثارگر)", desc: "۱ قرارداد — ۲ برابر جوان" },
];
