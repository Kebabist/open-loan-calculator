import type { ChangeEvent } from "react";
import { toAsciiDigits, toPersianDigits } from "../core/format.js";

function cleanDigits(input: string | number | null | undefined): string {
  return toAsciiDigits(input).replace(/\D/g, "");
}

function restoreCaret(input: HTMLInputElement, nextIndex: number) {
  requestAnimationFrame(() => {
    if (typeof document !== "undefined" && document.activeElement === input) {
      try {
        input.setSelectionRange(nextIndex, nextIndex);
      } catch {
        // Ignore non-selectable input states
      }
    }
  });
}

function indexAfterDigitCount(formatted: string, targetDigits: number): number {
  if (targetDigits <= 0) return 0;
  let count = 0;
  for (let i = 0; i < formatted.length; i++) {
    if (/[\u06F0-\u06F9\u0660-\u06690-9]/.test(formatted[i])) {
      count += 1;
      if (count >= targetDigits) return i + 1;
    }
  }
  return formatted.length;
}

/**
 * Formats an integer digit string with thousands separators (٬ for fa-IR, , for en-US).
 */
export function formatGroupedDigits(
  asciiDigits: string,
  locale: "fa-IR" | "en-US" = "fa-IR"
): string {
  const clean = cleanDigits(asciiDigits);
  if (!clean) return "";
  if (locale === "en-US") {
    return clean.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }
  const grouped = clean.replace(/\B(?=(\d{3})+(?!\d))/g, "٬");
  return toPersianDigits(grouped);
}

/**
 * Controlled grouped numeric input handler with caret preservation.
 */
export function handleGroupedDigitsChange(
  e: ChangeEvent<HTMLInputElement>,
  setAsciiValue: (nextAscii: string) => void,
  options?: { maxDigits?: number; locale?: "fa-IR" | "en-US" }
): string {
  const el = e.currentTarget;
  const raw = el.value;
  const selStart = el.selectionStart ?? raw.length;
  const digitsBefore = cleanDigits(raw.slice(0, selStart)).length;

  let nextAscii = cleanDigits(raw);
  if (options?.maxDigits !== undefined && nextAscii.length > options.maxDigits) {
    nextAscii = nextAscii.slice(0, options.maxDigits);
  }

  setAsciiValue(nextAscii);
  const formatted = formatGroupedDigits(nextAscii, options?.locale ?? "fa-IR");
  restoreCaret(el, indexAfterDigitCount(formatted, Math.min(digitsBefore, nextAscii.length)));
  return nextAscii;
}

/** Convenience aliases preserving canonical helper names. */
export const formatPersianGroupedDigits = (asciiDigits: string) =>
  formatGroupedDigits(asciiDigits, "fa-IR");

export const handlePersianGroupedDigitsChange = (
  e: ChangeEvent<HTMLInputElement>,
  setAsciiValue: (nextAscii: string) => void,
  options?: { maxDigits?: number }
) => handleGroupedDigitsChange(e, setAsciiValue, { ...options, locale: "fa-IR" });
