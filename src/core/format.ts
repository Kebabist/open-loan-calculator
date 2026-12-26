/**
 * Zero-dependency Persian/Latin digit and currency formatting utilities.
 */

const PERSIAN_DIGITS = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"] as const;
const DEFAULT_PERSIAN_NUMBER_FORMATTER = new Intl.NumberFormat("fa-IR-u-nu-arabext", {
  numberingSystem: "arabext",
});

/**
 * Convert Western (0-9) and Arabic-Indic (٠-٩) digits to Persian digits (۰-۹).
 */
export function toPersianDigits(value: number | string | null | undefined): string {
  if (value === null || value === undefined) return "";
  return String(value).replace(/[0-9\u0660-\u0669]/g, (ch) => {
    const code = ch.charCodeAt(0);
    const idx = code >= 0x0660 ? code - 0x0660 : code - 48;
    return PERSIAN_DIGITS[idx] ?? ch;
  });
}

/**
 * Convert Persian (۰-۹) and Arabic-Indic (٠-٩) digits to canonical ASCII digits (0-9).
 */
export function toAsciiDigits(value: number | string | null | undefined): string {
  if (value === null || value === undefined) return "";
  return String(value).replace(/[\u06F0-\u06F9\u0660-\u0669]/g, (ch) => {
    const code = ch.charCodeAt(0);
    const idx = code >= 0x06f0 ? code - 0x06f0 : code - 0x0660;
    return String(idx);
  });
}

/**
 * Format a numeric value deterministically using Persian digits and separators
 * (fa-IR-u-nu-arabext), independent of OS/browser locale defaults.
 */
export function formatPersianNumber(
  value: number,
  options?: Intl.NumberFormatOptions
): string {
  if (!Number.isFinite(value)) return "۰";
  const safeValue = Object.is(value, -0) ? 0 : value;
  const formatter = options
    ? new Intl.NumberFormat("fa-IR-u-nu-arabext", {
        numberingSystem: "arabext",
        ...options,
      })
    : DEFAULT_PERSIAN_NUMBER_FORMATTER;
  return toPersianDigits(formatter.format(safeValue));
}

/**
 * Format a percentage using Persian digits and Persian percent sign (٪).
 */
export function formatPersianPercent(value: number, maximumFractionDigits = 2): string {
  return `${formatPersianNumber(value, { maximumFractionDigits })}٪`;
}

/**
 * Convert mixed user-facing messages (e.g. from shared validators/calculators)
 * to Persian digits and Persian thousands separators at the presentation boundary.
 */
export function formatPersianText(value: number | string | null | undefined): string {
  if (value === null || value === undefined) return "";
  return toPersianDigits(value)
    .replace(/(?<=[\u06F0-\u06F9]),(?=[\u06F0-\u06F9])/g, "٬")
    .replace(/(?<=[\u06F0-\u06F9])\.(?=[\u06F0-\u06F9])/g, "٫")
    .replace(/(?<=[\u06F0-\u06F9])%/g, "٪");
}

/**
 * Format currency with Persian thousands separators in Toman with Persian digits.
 */
export function formatToman(amount: number): string {
  if (!Number.isFinite(amount)) return "۰ تومان";
  return `${formatPersianNumber(Math.round(amount))} تومان`;
}

/**
 * Format currency in Million Toman with Persian digits.
 */
export function formatMillionToman(amount: number): string {
  if (!Number.isFinite(amount)) return "۰ تومان";
  const millions = amount / 1_000_000;
  if (millions >= 1) {
    return `${formatPersianNumber(millions, { maximumFractionDigits: 1 })} میلیون تومان`;
  }
  return formatToman(amount);
}

/**
 * Locale-aware numeric formatter for UI integration (Persian default, Latin/en-US optional).
 */
export function formatNumber(
  value: number,
  locale: "fa-IR" | "en-US" = "fa-IR",
  options?: Intl.NumberFormatOptions
): string {
  if (locale === "fa-IR") return formatPersianNumber(value, options);
  if (!Number.isFinite(value)) return "0";
  const safeValue = Object.is(value, -0) ? 0 : value;
  return new Intl.NumberFormat("en-US", options).format(safeValue);
}

/**
 * Locale-aware currency formatter.
 */
export function formatCurrency(
  amount: number,
  currencyLabel = "تومان",
  locale: "fa-IR" | "en-US" = "fa-IR"
): string {
  const num = formatNumber(Math.round(Number.isFinite(amount) ? amount : 0), locale);
  return `${num} ${currencyLabel}`;
}
