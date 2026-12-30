/**
 * Pure Solar Hijri (Jalali) Calendar Helpers for Iranian Banking Rules
 *
 * Uses the standard 33-year Iranian leap-year cycle (matches V8 ICU Persian
 * calendar with zero mismatches across 1350..1450 Solar Hijri).
 * Zero external dependencies and zero timezone ambiguity.
 */

export interface JalaliDate {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
}

export type JalaliOverdueTier =
  | "current_delay_2m"
  | "overdue_2_6m"
  | "past_due_6_18m"
  | "doubtful_18m_plus";

export const JALALI_MIN_YEAR = 1350;
export const JALALI_MAX_YEAR = 1450;

const LEAP_REMAINDERS = new Set([1, 5, 9, 13, 17, 22, 26, 30]);
const JALALI_DATE_RE = /^(\d{4})([/-])(\d{1,2})\2(\d{1,2})$/;

function toAsciiDigitsLocal(input: string): string {
  return input
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}

export function isJalaliLeapYear(year: number): boolean {
  const rem = ((year % 33) + 33) % 33;
  return LEAP_REMAINDERS.has(rem);
}

export function getJalaliMonthLength(year: number, month: number): number {
  if (!Number.isInteger(year)) {
    throw new Error(`Invalid Jalali year: ${year}`);
  }
  if (!Number.isInteger(month)) {
    throw new Error(`Invalid Jalali month: ${month}`);
  }
  if (month >= 1 && month <= 6) return 31;
  if (month >= 7 && month <= 11) return 30;
  if (month === 12) return isJalaliLeapYear(year) ? 30 : 29;
  throw new Error(`Invalid Jalali month: ${month}`);
}

/**
 * Strictly parses a Solar Hijri date string (YYYY/MM/DD or YYYY-MM-DD),
 * accepting Persian, Arabic-Indic, or ASCII digits.
 */
export function parseJalaliDate(input: string | undefined | null): JalaliDate | null {
  if (typeof input !== "string") return null;
  const trimmed = toAsciiDigitsLocal(input).trim();
  const match = JALALI_DATE_RE.exec(trimmed);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[3]);
  const day = Number(match[4]);

  if (!Number.isInteger(year) || year < JALALI_MIN_YEAR || year > JALALI_MAX_YEAR) return null;
  if (!Number.isInteger(month) || month < 1 || month > 12) return null;
  const maxDay = getJalaliMonthLength(year, month);
  if (!Number.isInteger(day) || day < 1 || day > maxDay) return null;

  return { year, month, day };
}

export function formatJalaliDate(d: JalaliDate): string {
  const mm = String(d.month).padStart(2, "0");
  const dd = String(d.day).padStart(2, "0");
  return `${d.year}/${mm}/${dd}`;
}

export function jalaliToDayNumber(d: JalaliDate): number {
  let days = d.day;
  if (d.year >= JALALI_MIN_YEAR) {
    for (let y = JALALI_MIN_YEAR; y < d.year; y++) {
      days += isJalaliLeapYear(y) ? 366 : 365;
    }
  } else {
    for (let y = d.year; y < JALALI_MIN_YEAR; y++) {
      days -= isJalaliLeapYear(y) ? 366 : 365;
    }
  }
  for (let m = 1; m < d.month; m++) {
    days += getJalaliMonthLength(d.year, m);
  }
  return days;
}

export function diffJalaliDays(start: JalaliDate, end: JalaliDate): number {
  return jalaliToDayNumber(end) - jalaliToDayNumber(start);
}

/**
 * Adds integer calendar months to a Solar Hijri date with end-of-month clamping
 * (e.g., 1404/06/31 + 6m => 1404/12/29).
 */
export function addJalaliMonths(d: JalaliDate, monthsToAdd: number): JalaliDate {
  if (!Number.isInteger(monthsToAdd)) {
    throw new RangeError(`monthsToAdd must be an integer, received ${monthsToAdd}`);
  }
  if (!Number.isInteger(d.year) || !Number.isInteger(d.month) || !Number.isInteger(d.day)) {
    throw new RangeError("JalaliDate components must be integers");
  }
  const maxInputDay = getJalaliMonthLength(d.year, d.month);
  if (d.day < 1 || d.day > maxInputDay) {
    throw new RangeError(`Invalid Jalali day ${d.day} for ${d.year}/${d.month}`);
  }
  const totalMonths = d.year * 12 + (d.month - 1) + monthsToAdd;
  const year = Math.floor(totalMonths / 12);
  const month = (((totalMonths % 12) + 12) % 12) + 1;
  const maxDay = getJalaliMonthLength(year, month);
  const day = Math.min(d.day, maxDay);
  return { year, month, day };
}

/**
 * Classifies overdue delay under the CBI Asset Classification Directive
 * (2 / 6 / 18 Solar Hijri calendar months) and returns exact bucket days
 * whose sum equals elapsedDays.
 */
export function classifyJalaliOverdueTier(
  dueDate: JalaliDate,
  assessmentDate: JalaliDate
): {
  tier: JalaliOverdueTier;
  elapsedDays: number;
  bucketDays: [number, number, number, number];
  spansLeapYear: boolean;
} {
  const dueN = jalaliToDayNumber(dueDate);
  const assessN = jalaliToDayNumber(assessmentDate);
  const elapsedDays = assessN - dueN;
  if (elapsedDays < 0) {
    throw new RangeError(
      `assessmentDate (${formatJalaliDate(assessmentDate)}) must not precede dueDate (${formatJalaliDate(dueDate)})`
    );
  }

  const b1End = jalaliToDayNumber(addJalaliMonths(dueDate, 2));
  const b2End = jalaliToDayNumber(addJalaliMonths(dueDate, 6));
  const b3End = jalaliToDayNumber(addJalaliMonths(dueDate, 18));

  let tier: JalaliOverdueTier = "current_delay_2m";
  if (assessN > b3End) tier = "doubtful_18m_plus";
  else if (assessN > b2End) tier = "past_due_6_18m";
  else if (assessN > b1End) tier = "overdue_2_6m";

  const b1Days = Math.max(0, Math.min(assessN, b1End) - dueN);
  const b2Days = Math.max(0, Math.min(assessN, b2End) - Math.max(dueN, b1End));
  const b3Days = Math.max(0, Math.min(assessN, b3End) - Math.max(dueN, b2End));
  const b4Days = Math.max(0, assessN - Math.max(dueN, b3End));

  let spansLeapYear = false;
  for (let y = dueDate.year; y <= assessmentDate.year; y++) {
    if (isJalaliLeapYear(y)) {
      const leapDayN = jalaliToDayNumber({ year: y, month: 12, day: 30 });
      if (leapDayN >= dueN && leapDayN <= assessN) {
        spansLeapYear = true;
        break;
      }
    }
  }

  return {
    tier,
    elapsedDays,
    bucketDays: [b1Days, b2Days, b3Days, b4Days],
    spansLeapYear,
  };
}
