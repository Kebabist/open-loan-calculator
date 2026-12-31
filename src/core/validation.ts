/**
 * Strict input parsing, normalization, validation, and unified calculateLoan() dispatcher.
 * Mirrors the exact contract and validation order of the canonical Hamyar calculator API
 * while remaining completely free of HTTP, Next.js, or rate-limiter dependencies.
 */

import { toAsciiDigits } from "./format.js";
import {
  calculateEarlySettlement,
  calculateEqualInstallments,
  calculateMarriageLoan,
  calculateOverduePenalty,
  calculateSteppedInstallments,
  MAX_ANNUAL_RATE_PERCENT,
  MAX_LATE_DAYS,
  MAX_PRINCIPAL_TOMAN,
  MAX_QARZ_RATE_PERCENT,
  MAX_STEP_PERCENT,
  MAX_TERM_MONTHS,
  VALID_CONTRACT_TYPES,
  VALID_LOAN_MODES,
  VALID_MARRIAGE_TIERS,
  VALID_PENALTY_BASE_TYPES,
  VALID_QARZ_METHODS,
  type ContractType,
  type LoanCalculationResult,
  type LoanMode,
  type MarriageTier,
  type OverduePenaltyResult,
  type PenaltyBaseType,
  type QarzMethod,
} from "./loan-math.js";

const VALID_MODES: readonly LoanMode[] = VALID_LOAN_MODES;
const VALID_CONTRACTS: readonly ContractType[] = VALID_CONTRACT_TYPES;

const OVERDUE_AMOUNT_ALIASES = [
  "overdueAmountToman",
  "overdueAmount",
  "overdueBaseToman",
] as const;

const PLAIN_INT_RE = /^[+-]?\d+$/;
const GROUPED_INT_RE = /^[+-]?\d{1,3}(?:,\d{3})+$/;
const PLAIN_DECIMAL_RE = /^[+-]?\d+(?:\.\d+)?$/;
const GROUPED_DECIMAL_RE = /^[+-]?\d{1,3}(?:,\d{3})+(?:\.\d+)?$/;

export interface CalculatorInput {
  mode?: LoanMode | string;
  contractType?: ContractType;
  qarzMethod?: QarzMethod;
  principalToman?: unknown;
  annualRatePercent?: unknown;
  termMonths?: unknown;
  annualStepPercent?: unknown;
  settledAtMonth?: unknown;
  tier?: MarriageTier;
  includeSchedule?: unknown;
  allowIllustrativePartialYear?: unknown;
  lateDays?: unknown;
  daysInYear?: unknown;
  overdueAmountToman?: unknown;
  overdueAmount?: unknown;
  overdueBaseToman?: unknown;
  penaltyBaseType?: PenaltyBaseType;
  dueDateJalali?: string;
  assessmentDateJalali?: string;
  paymentDateJalali?: string;
  nextDueDateJalali?: string;
}

export interface LoanCalculationWithPenalty extends LoanCalculationResult {
  overduePenalty?: OverduePenaltyResult;
}

export type CalculateLoanResponse =
  | {
      ok: true;
      status: 200;
      calculation: LoanCalculationWithPenalty;
    }
  | {
      ok: false;
      status: 403 | 422;
      error: string;
      errorCode?: string;
    };

/**
 * Normalizes Persian (۰-۹) and Arabic-Indic (٠-٩) digits into ASCII 0-9.
 */
export function normalizeDigits(input: string | number | null | undefined): string {
  return toAsciiDigits(input);
}

/**
 * Strict numeric parser matching canonical API rules:
 * - Accepts ASCII, Persian, and Arabic-Indic digits and Arabic separators (٬ / ٫)
 * - Rejects hex (0x), binary (0b), octal (0o), scientific strings (1e7), malformed grouping
 * - Enforces `Number.isSafeInteger` when `integerOnly` is `true` for both strings and numbers
 * - Normalizes `-0` to `0` for both strings and numbers
 */
export function parseStrictNumber(value: unknown, integerOnly = false): number {
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return NaN;
    if (integerOnly && !Number.isSafeInteger(value)) return NaN;
    return value === 0 ? 0 : value;
  }
  if (typeof value === "string") {
    if (value.includes("\n") || value.includes("\r") || value.includes("\t")) return NaN;
    const normalized = normalizeDigits(value)
      .trim()
      .replace(/\u066C/g, ",")
      .replace(/\u066B/g, ".");
    if (normalized === "") return NaN;

    if (integerOnly) {
      if (!PLAIN_INT_RE.test(normalized) && !GROUPED_INT_RE.test(normalized)) return NaN;
    } else {
      if (!PLAIN_DECIMAL_RE.test(normalized) && !GROUPED_DECIMAL_RE.test(normalized)) return NaN;
    }

    const parsed = Number(normalized.replace(/,/g, ""));
    if (!Number.isFinite(parsed)) return NaN;
    if (integerOnly && !Number.isSafeInteger(parsed)) return NaN;
    return parsed === 0 ? 0 : parsed;
  }
  return NaN;
}

function resolveOverdueAmountValues(
  values: unknown[]
): { value?: number } | { error: string; errorCode: string; status: 422 } {
  if (values.length === 0) return { value: undefined };

  const parsedValues: number[] = [];
  for (const raw of values) {
    const oa = parseStrictNumber(raw, true);
    if (!Number.isInteger(oa) || oa < 1 || oa > MAX_PRINCIPAL_TOMAN) {
      return {
        error: "مبلغ پایه جریمه (overdueAmountToman) باید عدد صحیح بین ۱ تا ۱۰۰ میلیارد تومان باشد.",
        errorCode: "INVALID_OVERDUE_AMOUNT",
        status: 422,
      };
    }
    parsedValues.push(oa);
  }

  const first = parsedValues[0];
  if (parsedValues.some((v) => v !== first)) {
    return {
      error:
        "مقادیر متعارض برای مبلغ پایه جریمه ارسال شده است (overdueAmountToman / overdueAmount / overdueBaseToman باید مقدار یکسان داشته باشند).",
      errorCode: "CONFLICTING_OVERDUE_AMOUNT_PARAMS",
      status: 422,
    };
  }

  return { value: first };
}

function isDisabledComplianceMode(raw: unknown): boolean {
  return typeof raw === "string" && raw.trim().toLowerCase() === "score_transfer";
}

const COMPLIANCE_DISABLED_RESPONSE = {
  ok: false as const,
  error:
    "بخش محاسبه و مظنه خرید امتیاز تسهیلات به دلیل گزارش محدودیت مقرراتی تبلیغات خرید و فروش امتیاز وام (بخشنامه ۱۳۶۳۱۴/۰۵ مورخ ۱۴۰۵/۰۶/۰۷ بانک مرکزی؛ نمایه رسمی مشاهده شده و متن کامل ماده ۱۵ در انتظار بازبینی مستقیم است) به‌صورت محافظه‌کارانه و تا زمان بررسی حقوقی غیرفعال است. محاسبه تسهیلات قرض‌الحسنه عادی در حالت equal فعال است.",
  errorCode: "MODE_DISABLED_COMPLIANCE",
  status: 403 as const,
};

/**
 * Validated single-call entry point replicating canonical server-side calculation rules.
 */
export function calculateLoan(params: CalculatorInput): CalculateLoanResponse {
  if (!params || typeof params !== "object" || Array.isArray(params)) {
    return {
      ok: false,
      error: "ورودی محاسبه باید یک آبجکت معتبر باشد.",
      status: 422,
    };
  }

  // CBI Circular 136314/05 (1405/06/07) compliance containment (case/whitespace hardened)
  if (isDisabledComplianceMode(params.mode)) {
    return COMPLIANCE_DISABLED_RESPONSE;
  }

  const normalizedMode =
    params.mode === undefined
      ? "equal"
      : typeof params.mode === "string"
      ? params.mode.trim()
      : "";
  const mode = normalizedMode as LoanMode;
  if (!VALID_MODES.includes(mode)) {
    return {
      ok: false,
      error: `حالت محاسبه نامعتبر است. حالات مجاز: ${VALID_MODES.join(", ")}`,
      status: 422,
    };
  }

  if (params.contractType !== undefined && !VALID_CONTRACTS.includes(params.contractType)) {
    return {
      ok: false,
      error: `نوع عقد بانکی (contractType) نامعتبر است. مقادیر مجاز: ${VALID_CONTRACTS.join(", ")}`,
      status: 422,
    };
  }

  if (params.qarzMethod !== undefined && !VALID_QARZ_METHODS.includes(params.qarzMethod)) {
    return {
      ok: false,
      error: `روش تقسیط قرض‌الحسنه (qarzMethod) نامعتبر است. مقادیر مجاز: ${VALID_QARZ_METHODS.join(", ")}`,
      status: 422,
    };
  }

  if (
    params.penaltyBaseType !== undefined &&
    !VALID_PENALTY_BASE_TYPES.includes(params.penaltyBaseType)
  ) {
    return {
      ok: false,
      error: `نوع مبنای جریمه (penaltyBaseType) نامعتبر است. مقادیر مجاز: ${VALID_PENALTY_BASE_TYPES.join(", ")}`,
      status: 422,
    };
  }

  let validatedDaysInYear: 365 | 366 = 365;
  if (params.daysInYear !== undefined) {
    const dy = parseStrictNumber(params.daysInYear, true);
    if (dy !== 365 && dy !== 366) {
      return {
        ok: false,
        error: "مقدار روزهای سال (daysInYear) باید فقط ۳۶۵ یا ۳۶۶ باشد.",
        status: 422,
      };
    }
    validatedDaysInYear = dy;
  }

  let validatedLateDays = 0;
  if (params.lateDays !== undefined) {
    const ld = parseStrictNumber(params.lateDays, true);
    if (!Number.isInteger(ld) || ld < 0 || ld > MAX_LATE_DAYS) {
      return {
        ok: false,
        error: "تعداد روز تاخیر (lateDays) باید عدد صحیح بین ۰ تا ۳۶۵۰ روز باشد.",
        status: 422,
      };
    }
    validatedLateDays = ld;
  }

  const suppliedOverdueValues: unknown[] = [];
  for (const key of OVERDUE_AMOUNT_ALIASES) {
    if (Object.prototype.hasOwnProperty.call(params, key) && params[key] !== undefined) {
      suppliedOverdueValues.push(params[key]);
    }
  }
  const overdueResolution = resolveOverdueAmountValues(suppliedOverdueValues);
  if ("error" in overdueResolution) {
    return {
      ok: false,
      error: overdueResolution.error,
      errorCode: overdueResolution.errorCode,
      status: overdueResolution.status,
    };
  }
  const validatedOverdueAmount = overdueResolution.value;

  const hasPenaltyDates =
    params.dueDateJalali !== undefined || params.assessmentDateJalali !== undefined;
  if (
    params.allowIllustrativePartialYear !== undefined &&
    typeof params.allowIllustrativePartialYear !== "boolean"
  ) {
    return {
      ok: false,
      error: "مقدار allowIllustrativePartialYear باید مقدار بولی (true یا false) باشد.",
      errorCode: "INVALID_BOOLEAN",
      status: 422,
    };
  }
  if (params.includeSchedule !== undefined && typeof params.includeSchedule !== "boolean") {
    return {
      ok: false,
      error: "مقدار includeSchedule باید مقدار بولی (true یا false) باشد.",
      errorCode: "INVALID_BOOLEAN",
      status: 422,
    };
  }
  const partialYearPolicy =
    params.allowIllustrativePartialYear === true ? "illustrative_prorated" : "restrict";

  let calculationResult: LoanCalculationWithPenalty;

  if (mode === "marriage") {
    const tier = params.tier === undefined ? "standard_300" : params.tier;
    if (!VALID_MARRIAGE_TIERS.includes(tier)) {
      return {
        ok: false,
        error: `نوع سهمیه وام ازدواج نامعتبر است. مقادیر معتبر: ${VALID_MARRIAGE_TIERS.join(", ")}`,
        status: 422,
      };
    }
    calculationResult = calculateMarriageLoan(tier, params.qarzMethod || "annual_11m");
  } else {
    const principal = parseStrictNumber(params.principalToman, true);
    const rate = parseStrictNumber(params.annualRatePercent, false);
    const term = parseStrictNumber(params.termMonths, true);

    if (!Number.isInteger(principal) || principal < 1) {
      return {
        ok: false,
        error: "مبلغ اصل وام (principalToman) باید عدد صحیح معتبر و حداقل ۱ تومان باشد.",
        status: 422,
      };
    }

    if (principal > MAX_PRINCIPAL_TOMAN) {
      return {
        ok: false,
        error: "مبلغ اصل وام نمی‌تواند بیشتر از ۱۰۰ میلیارد تومان باشد.",
        status: 422,
      };
    }

    if (!Number.isInteger(term) || term < 1 || term > MAX_TERM_MONTHS) {
      return {
        ok: false,
        error: "تعداد ماه‌های بازپرداخت (termMonths) باید عدد صحیح بین ۱ تا ۳۶۰ ماه باشد.",
        status: 422,
      };
    }

    if (!Number.isFinite(rate) || rate < 0 || rate > MAX_ANNUAL_RATE_PERCENT) {
      return {
        ok: false,
        error: "نرخ سود سالانه (annualRatePercent) باید بین ۰ تا ۱۰۰ درصد باشد.",
        status: 422,
      };
    }

    if (params.contractType === "qarz_al_hasaneh" && rate > MAX_QARZ_RATE_PERCENT) {
      return {
        ok: false,
        error: "سقف کارمزد قانونی تسهیلات قرض‌الحسنه طبق مصوبات بانک مرکزی حداکثر ۴ درصد سالانه است.",
        status: 422,
      };
    }

    const includeSchedule = params.includeSchedule === true;

    switch (mode) {
      case "equal": {
        calculationResult = calculateEqualInstallments(principal, rate, term, {
          includeSchedule,
          contractType: params.contractType,
          qarzMethod: params.qarzMethod,
          partialYearPolicy,
        });
        break;
      }
      case "stepped": {
        const stepPercent =
          params.annualStepPercent !== undefined
            ? parseStrictNumber(params.annualStepPercent)
            : 10;
        if (!Number.isFinite(stepPercent) || stepPercent < 0 || stepPercent > MAX_STEP_PERCENT) {
          return {
            ok: false,
            error: "نرخ پلکان سالانه (annualStepPercent) باید بین ۰ تا ۵۰ درصد باشد.",
            status: 422,
          };
        }
        if (params.contractType === "qarz_al_hasaneh") {
          return {
            ok: false,
            error: "تقسیط پلکانی تجاری مختص عقود مبادله‌ای است و بر تسهیلات قرض‌الحسنه اعمال نمی‌شود.",
            status: 422,
          };
        }
        calculationResult = calculateSteppedInstallments(
          principal,
          rate,
          term,
          stepPercent,
          includeSchedule,
          (params.contractType as Exclude<ContractType, "qarz_al_hasaneh">) || "morabaha"
        );
        break;
      }
      case "early_settlement": {
        const settledMonth =
          params.settledAtMonth !== undefined
            ? parseStrictNumber(params.settledAtMonth, true)
            : 12;
        if (!Number.isInteger(settledMonth) || settledMonth < 1 || settledMonth >= term) {
          return {
            ok: false,
            error:
              "ماه تسویه پیش از موعد (settledAtMonth) باید عدد صحیح بین ۱ و کمتر از تعداد کل ماه‌ها باشد.",
            status: 422,
          };
        }
        calculationResult = calculateEarlySettlement(principal, rate, term, settledMonth, {
          contractType: params.contractType,
          qarzMethod: params.qarzMethod,
          partialYearPolicy,
          paymentDateJalali: params.paymentDateJalali,
          nextDueDateJalali: params.nextDueDateJalali,
        });
        break;
      }
      default:
        return {
          ok: false,
          error: "حالت محاسبه پشتیبانی نمی‌شود.",
          status: 422,
        };
    }
  }

  if (calculationResult.errorCode) {
    return {
      ok: false,
      error: calculationResult.errorMessage || calculationResult.errorCode,
      errorCode: calculationResult.errorCode,
      status: 422,
    };
  }

  if (validatedLateDays > 0 || hasPenaltyDates) {
    if (
      validatedOverdueAmount === undefined &&
      params.penaltyBaseType === "overdue_balance_principal_and_profit"
    ) {
      return {
        ok: false,
        error:
          "برای محاسبه بر مبنای کل مانده بدهی (اصل و سود/فواید مترتبه) ارسال صریح overdueAmountToman (یا نام مستعار overdueAmount / overdueBaseToman) الزامی است و مبلغ یک قسط جایگزین آن نمی‌شود.",
        errorCode: "OVERDUE_AMOUNT_REQUIRED",
        status: 422,
      };
    }
    const baseAmount = validatedOverdueAmount ?? calculationResult.monthlyPayment;
    const baseType: PenaltyBaseType =
      params.penaltyBaseType ??
      (validatedOverdueAmount !== undefined
        ? "overdue_balance_principal_and_profit"
        : "overdue_installment");

    const penalty = calculateOverduePenalty(
      baseAmount,
      calculationResult.annualRatePercent,
      validatedLateDays,
      undefined,
      validatedDaysInYear,
      {
        contractType: calculationResult.contractType,
        penaltyBaseType: baseType,
        dueDateJalali: params.dueDateJalali,
        assessmentDateJalali: params.assessmentDateJalali,
      }
    );

    if (penalty.errorCode) {
      return {
        ok: false,
        error: penalty.errorMessage || penalty.errorCode,
        errorCode: penalty.errorCode,
        status: 422,
      };
    }
    calculationResult.overduePenalty = penalty;
  }

  return { ok: true, status: 200, calculation: calculationResult };
}
