/**
 * Central Bank of Iran (CBI) Contract-Separated Financial & Loan Calculation Engine
 *
 * Uses 36-decimal BigInt fixed-point arithmetic (decimal.ts) and explicitly separates
 * Iranian banking contract rules:
 * 1. Qarz-al-Hasaneh (قرض‌الحسنه):
 *    - "annual_11m": Traditional 11-month principal + annual upfront fee schedule
 *      (commonly attributed to CBI 88/233294; original circular text pending primary verification).
 *      Fee accrues conservatively on the actual posted remaining principal at block start.
 *    - "equal_monthly": Equal monthly declining-balance schedule (Bank Resalat & equal-installment plans)
 * 2. Commercial Non-Participatory Contracts (مرابحه، فروش اقساطی، جعاله):
 *    - Equal monthly reducing-balance annuity (23% ceiling commonly attributed to 01/280373;
 *      secondary corroboration only, original circular text pending primary verification)
 * 3. Stepped Installments (اقساط پلکانی - GPM):
 *    - Present-value stepped schedule with negative-amortization guard (commercial contracts only)
 * 4. Early Settlement (تسویه پیش از موعد):
 *    - Commercial: >= 90% rebate of implicit unearned profit (cover letter corroborated via secondary
 *      archive for CBI Circular 00/256068, 1400/09/04; official formula annex PDF pending verification)
 *    - Qarz-al-Hasaneh: 100% waiver of future uncollected fees
 * 5. Overdue Penalty (وجه التزام تأخیر تأدیه):
 *    - Verified primary PDF: CBI Circular 05/206775 (1405/08/11, approved by هیأت عالی بانک مرکزی):
 *      Qarz-al-Hasaneh fixed 12%; non-participatory tiered +6/+8/+10/+12 pp (simple daily, non-compounded)
 */

import {
  dAdd,
  dDiv,
  dFromNumber,
  dMul,
  dPow,
  dPowNegative,
  dRoundInt,
  dSub,
  DECIMAL_SCALE,
  MAX_SAFE_TOMAN_FOR_RIAL,
  toRial,
} from "./decimal.js";
import {
  addJalaliMonths,
  classifyJalaliOverdueTier,
  diffJalaliDays,
  formatJalaliDate,
  jalaliToDayNumber,
  parseJalaliDate,
} from "./jalali.js";

export type LoanMode = "equal" | "stepped" | "early_settlement" | "marriage";
export type ContractType = "qarz_al_hasaneh" | "morabaha" | "installment_sale" | "joaleh";
export type QarzMethod = "annual_11m" | "equal_monthly";
export type PartialYearPolicy = "restrict" | "illustrative_prorated";
/**
 * Schedule-pattern status identifiers retained for public API compatibility.
 * `"verified_full_year"` and `"verified_equal_monthly"` denote modeled schedule-pattern
 * conformance (full 12-month multiples / equal-monthly math), NOT primary-text legal
 * certification of Circular 88/233294.
 */
export type ScheduleVerificationStatus =
  | "verified_full_year"
  | "verified_equal_monthly"
  | "illustrative_partial_year"
  | "restricted_unverified";
export type PenaltyBaseType =
  | "overdue_balance_principal_and_profit"
  | "overdue_installment"
  | "principal_only";
export type PenaltyClassificationBasis =
  | "qarz_flat_rate"
  | "custom_spread"
  | "jalali_calendar_months"
  | "within_2_jalali_months_guaranteed"
  | "dates_required";
export type PenaltyCalculationStatus =
  | "verified_within_scope"
  | "qualified_estimate_unresolved_art9"
  | "restricted_dates_required"
  | "invalid_input";
export type EarlySettlementEligibilityStatus =
  | "month_index_only_requires_date_verification"
  | "date_verified_eligible"
  | "date_verified_partially_eligible_next_installment_lt_1m"
  | "date_verified_not_eligible_less_than_1m"
  | "qarz_future_fees_waived"
  | "qarz_future_fees_waived_current_period_unverified";

export interface AmortizationRow {
  month: number;
  payment: number;
  principalPortion: number;
  interestPortion: number;
  remainingBalance: number;
}

export type MarriageTier =
  | "standard_300"
  | "youth_350"
  | "couple_600"
  | "couple_700"
  | "veteran_600"
  | "veteran_700";

export type OverduePenaltyTier =
  | "qarz_fixed_12"
  | "current_delay_2m"
  | "overdue_2_6m"
  | "past_due_6_18m"
  | "doubtful_18m_plus"
  | "custom_spread";

export interface EstimateMetadata {
  isEstimate: true;
  contractType: ContractType;
  qarzMethod?: QarzMethod;
  contractCount?: number;
  scheduleVerificationStatus?: ScheduleVerificationStatus;
  isBankSpecificSchedule?: boolean;
  calculationBasis: string;
  regularMonthlyPayment: number;
  firstYearFeeInstallment?: number;
  annualFeeInstallments?: number[];
  nominalAprPercent?: number;
  effectiveAnnualRatePercent?: number;
  monthlyPaymentRial: number;
  totalPaymentRial: number;
  excludedCharges: string[];
  bankVarianceNote: string;
  uncertainties?: string[];
}

export interface EarlySettlementBreakdown {
  originalScheduledTotalToman: number;
  remainingPrincipalToman: number;
  futureScheduledInterestOrFeeToman: number;
  rebateOrWaiverToman: number;
  rebateKind: "commercial_90pct_unearned_profit" | "qarz_future_fees_waiver";
  retainedFutureInterestOrFeeToman: number;
  alreadyCollectedCurrentPeriodFeeToman?: number;
  payableAmountToman: number;
  eligibilityStatus: EarlySettlementEligibilityStatus;
  eligibilityConditions: string[];
  excludedItems: string[];
  unverifiedBankAdjustments: string[];
}

export interface LoanCalculationResult {
  mode: LoanMode;
  contractType?: ContractType;
  qarzMethod?: QarzMethod;
  principalToman: number;
  annualRatePercent: number;
  termMonths: number;
  monthlyPayment: number;
  firstMonthPayment?: number;
  lastMonthPayment?: number;
  totalInterestToman: number;
  totalPaymentToman: number;
  interestToPaymentRatioPercent: number;
  earlySettlementDiscountToman?: number;
  settlementPayableAmountToman?: number;
  earlySettlementBreakdown?: EarlySettlementBreakdown;
  amortizationSchedule?: AmortizationRow[];
  estimateMeta?: EstimateMetadata;
  errorCode?: string;
  errorMessage?: string;
}

export interface OverduePenaltyResult {
  overdueInstallmentToman: number;
  overdueBaseAmountToman?: number;
  penaltyBaseType?: PenaltyBaseType;
  baseDisclosure?: string;
  classificationBasis?: PenaltyClassificationBasis;
  dueDateJalali?: string;
  assessmentDateJalali?: string;
  contractRatePercent: number;
  penaltySpreadPercent: number;
  effectivePenaltyRatePercent: number;
  forgivenessCapRatePercent?: number;
  lateDays: number;
  daysInYear: 365 | 366;
  penaltyToman: number | null;
  retroactiveUpperBoundToman?: number;
  progressivePenaltyToman?: number;
  penaltyTier: OverduePenaltyTier;
  totalDueWithPenaltyToman: number | null;
  isDefinitiveLegalAmount?: boolean;
  penaltyCalculationStatus?: PenaltyCalculationStatus;
  regulatoryBasis: string;
  uncertaintyNote?: string;
  errorCode?: string;
  errorMessage?: string;
}

export interface OverduePenaltyOptions {
  contractType?: ContractType;
  penaltyBaseType?: PenaltyBaseType;
  dueDateJalali?: string;
  assessmentDateJalali?: string;
}

export interface QarzOptions {
  partialYearPolicy?: PartialYearPolicy;
}

export const EXCLUDED_BANK_CHARGES: string[] = [
  "بیمه عمر مانده بدهکار (محاسبه بر اساس سن و مدت تسهیلات)",
  "هزینه اعتبارسنجی بانکی (مرآت / رتبه‌بندی اعتباری ایران)",
  "هزینه صدور سفته الکترونیک، حق تمبر یا کارمزد ثبت چک صیادی",
  "تعدیل روزشمار فاصله تاریخ پرداخت تسهیلات تا سررسید قسط اول (۳۶۵/۳۶۶ روزه)",
  "رندکردن ریالی اقساط در نرم‌افزار متمرکز بانک عامل",
];

export const BANK_VARIANCE_NOTE =
  "این خروجی یک برآورد ریاضی استاندارد بر اساس دوره‌های ماهانه همگن است. مبلغ نهایی درج‌شده در قرارداد بانک ممکن است به دلیل دوره تنفس تا قسط اول، محاسبه روزشمار واقعی سال ۳۶۵/۳۶۶ روزه، حق بیمه مانده بدهکار، هزینه اعتبارسنجی و کارمزد سفته الکترونیک متفاوت باشد.";

export const MAX_PRINCIPAL_TOMAN = 100_000_000_000;
export const MAX_TERM_MONTHS = 360;
export const MAX_ANNUAL_RATE_PERCENT = 100;
export const MAX_QARZ_RATE_PERCENT = 4;
export const MAX_STEP_PERCENT = 50;
export const MAX_LATE_DAYS = 3650;
export const MAX_PENALTY_SPREAD_PERCENT = 100;

export const VALID_LOAN_MODES = ["equal", "stepped", "early_settlement", "marriage"] as const;
export const VALID_CONTRACT_TYPES = [
  "qarz_al_hasaneh",
  "morabaha",
  "installment_sale",
  "joaleh",
] as const;
export const VALID_COMMERCIAL_CONTRACTS = [
  "morabaha",
  "installment_sale",
  "joaleh",
] as const;
export const VALID_QARZ_METHODS = ["annual_11m", "equal_monthly"] as const;
export const VALID_PARTIAL_YEAR_POLICIES = ["restrict", "illustrative_prorated"] as const;
export const VALID_PENALTY_BASE_TYPES = [
  "overdue_balance_principal_and_profit",
  "overdue_installment",
  "principal_only",
] as const;
export const VALID_MARRIAGE_TIERS = [
  "standard_300",
  "youth_350",
  "couple_600",
  "couple_700",
  "veteran_600",
  "veteran_700",
] as const;

function isOneOf<T extends string>(allowed: readonly T[], value: unknown): value is T {
  return typeof value === "string" && (allowed as readonly string[]).includes(value);
}

function isSafeMonetary(value: number): boolean {
  return Number.isSafeInteger(value) && Math.abs(value) <= MAX_SAFE_TOMAN_FOR_RIAL;
}

function isValidPrincipalInt(principalToman: unknown): principalToman is number {
  return (
    typeof principalToman === "number" &&
    Number.isSafeInteger(principalToman) &&
    principalToman >= 1 &&
    principalToman <= MAX_PRINCIPAL_TOMAN
  );
}

function isValidTermInt(termMonths: unknown, minTerm = 1): termMonths is number {
  return (
    typeof termMonths === "number" &&
    Number.isInteger(termMonths) &&
    termMonths >= minTerm &&
    termMonths <= MAX_TERM_MONTHS
  );
}

function isValidRate(rate: unknown, maxRate = MAX_ANNUAL_RATE_PERCENT): rate is number {
  return typeof rate === "number" && Number.isFinite(rate) && rate >= 0 && rate <= maxRate;
}

function buildZeroResult(
  mode: LoanMode,
  principalToman: number,
  annualRatePercent: number,
  termMonths: number,
  contractType: ContractType,
  errorCode?: string,
  errorMessage?: string
): LoanCalculationResult {
  const safePrincipal = Number.isFinite(principalToman) ? principalToman : 0;
  const safeRate = Number.isFinite(annualRatePercent) ? annualRatePercent : 0;
  const safeTerm = Number.isFinite(termMonths) ? termMonths : 0;
  return {
    mode,
    contractType,
    principalToman: safePrincipal,
    annualRatePercent: safeRate,
    termMonths: safeTerm,
    monthlyPayment: 0,
    firstMonthPayment: 0,
    lastMonthPayment: 0,
    totalInterestToman: 0,
    totalPaymentToman: 0,
    interestToPaymentRatioPercent: 0,
    earlySettlementDiscountToman: 0,
    settlementPayableAmountToman: 0,
    amortizationSchedule: [],
    errorCode,
    errorMessage,
    estimateMeta: {
      isEstimate: true,
      contractType,
      calculationBasis: "ورودی نامعتبر یا صفر",
      regularMonthlyPayment: 0,
      monthlyPaymentRial: 0,
      totalPaymentRial: 0,
      excludedCharges: EXCLUDED_BANK_CHARGES,
      bankVarianceNote: BANK_VARIANCE_NOTE,
    },
  };
}

function resolveDefaultContractType(annualRatePercent: number, explicit?: ContractType): ContractType {
  if (explicit !== undefined) return explicit;
  return annualRatePercent <= MAX_QARZ_RATE_PERCENT ? "qarz_al_hasaneh" : "morabaha";
}

/**
 * Shared exact decimal annuity engine used by Commercial contracts (Morabaha, Installment Sale, Joaleh)
 * and equal-monthly Qarz-al-Hasaneh contracts.
 * Guarantees exact Toman reconciliation:
 * - sum(schedule.principalPortion) === principalToman
 * - sum(schedule.interestPortion) === totalInterestToman
 * - sum(schedule.payment) === totalPaymentToman
 * - schedule[termMonths - 1].remainingBalance === 0
 */
function runExactAnnuity(
  principalToman: number,
  annualRatePercent: number,
  termMonths: number,
  contractType: ContractType,
  includeSchedule: boolean,
  qarzMethod?: QarzMethod
): LoanCalculationResult {
  if (!isOneOf(VALID_CONTRACT_TYPES, contractType)) {
    return buildZeroResult(
      "equal",
      principalToman,
      annualRatePercent,
      termMonths,
      "morabaha",
      "INVALID_CONTRACT_TYPE",
      `نوع عقد بانکی (contractType) نامعتبر است. مقادیر مجاز: ${VALID_CONTRACT_TYPES.join(", ")}`
    );
  }
  if (qarzMethod !== undefined && !isOneOf(VALID_QARZ_METHODS, qarzMethod)) {
    return buildZeroResult(
      "equal",
      principalToman,
      annualRatePercent,
      termMonths,
      contractType,
      "INVALID_QARZ_METHOD",
      `روش تقسیط قرض‌الحسنه (qarzMethod) نامعتبر است. مقادیر مجاز: ${VALID_QARZ_METHODS.join(", ")}`
    );
  }
  if (!isValidPrincipalInt(principalToman) || !isValidTermInt(termMonths)) {
    const badPrincipal = !isValidPrincipalInt(principalToman);
    return buildZeroResult(
      "equal",
      principalToman,
      annualRatePercent,
      termMonths,
      contractType,
      badPrincipal ? "INVALID_PRINCIPAL" : "INVALID_TERM",
      badPrincipal
        ? `مبلغ اصل وام باید عدد صحیح معتبر بین ۱ تا ${MAX_PRINCIPAL_TOMAN.toLocaleString("en-US")} تومان باشد.`
        : `تعداد ماه‌های بازپرداخت باید عدد صحیح بین ۱ تا ${MAX_TERM_MONTHS} ماه باشد.`
    );
  }
  if (!isValidRate(annualRatePercent)) {
    return buildZeroResult(
      "equal",
      principalToman,
      annualRatePercent,
      termMonths,
      contractType,
      "INVALID_RATE",
      "نرخ سود یا کارمزد باید عددی بین ۰ تا ۱۰۰ درصد باشد."
    );
  }
  if (contractType === "qarz_al_hasaneh" && annualRatePercent > MAX_QARZ_RATE_PERCENT) {
    return buildZeroResult(
      "equal",
      principalToman,
      annualRatePercent,
      termMonths,
      contractType,
      "QARZ_RATE_EXCEEDS_CBI_CAP",
      "سقف کارمزد قانونی تسهیلات قرض‌الحسنه طبق مصوبات بانک مرکزی حداکثر ۴ درصد سالانه است."
    );
  }

  const principalInt = principalToman;
  const ZERO = BigInt(0);
  const pDec = dFromNumber(principalInt);
  const annualRateDec = dFromNumber(annualRatePercent);
  const twelveHundredDec = dFromNumber(1200);
  const rDec = annualRatePercent === 0 ? ZERO : dDiv(annualRateDec, twelveHundredDec);
  const onePlusR = dAdd(DECIMAL_SCALE, rDec);
  const factor = rDec === ZERO ? DECIMAL_SCALE : dPow(onePlusR, termMonths);

  // 0% zero-rate schedule (also safely handles positive rates that underflow to 0 at 36-decimal monthly scale)
  if (annualRatePercent === 0 || rDec === ZERO || factor === DECIMAL_SCALE) {
    if (termMonths > 1 && principalInt < termMonths) {
      const blocked = buildZeroResult(
        "equal",
        principalInt,
        annualRatePercent,
        termMonths,
        contractType,
        "INTEGER_ROUNDING_UNREPRESENTABLE",
        "در نرخ صفر درصد، امکان توزیع مبلغ اصل کمتر از تعداد اقساط به‌صورت عدد صحیح مثبت تومان وجود ندارد."
      );
      blocked.qarzMethod = qarzMethod;
      return blocked;
    }
    const rateUnderflowed = annualRatePercent > 0;
    const roundedBase = Math.round(principalInt / termMonths);
    const useEvenFloorDistribution =
      termMonths > 1 && roundedBase * (termMonths - 1) >= principalInt;
    const floorBase = Math.floor(principalInt / termMonths);
    const remainder = principalInt - floorBase * termMonths;
    const basePayment = useEvenFloorDistribution ? floorBase : roundedBase;
    let balance = principalInt;
    let totalPayment = 0;
    let lastPayment = 0;
    const schedule: AmortizationRow[] = [];

    for (let m = 1; m <= termMonths; m++) {
      const isLast = m === termMonths;
      const principalForMonth = useEvenFloorDistribution
        ? floorBase + (m <= remainder ? 1 : 0)
        : isLast
        ? balance
        : Math.min(balance, basePayment);
      balance -= principalForMonth;
      totalPayment += principalForMonth;
      if (isLast) lastPayment = principalForMonth;
      if (includeSchedule) {
        schedule.push({
          month: m,
          payment: principalForMonth,
          principalPortion: principalForMonth,
          interestPortion: 0,
          remainingBalance: balance,
        });
      }
    }

    const monthlyDisplay =
      termMonths === 1
        ? principalInt
        : useEvenFloorDistribution
        ? floorBase + (remainder > 0 ? 1 : 0)
        : basePayment;
    return {
      mode: "equal",
      contractType,
      qarzMethod,
      principalToman: principalInt,
      annualRatePercent,
      termMonths,
      monthlyPayment: monthlyDisplay,
      firstMonthPayment: monthlyDisplay,
      lastMonthPayment: lastPayment,
      totalInterestToman: 0,
      totalPaymentToman: totalPayment,
      interestToPaymentRatioPercent: 0,
      amortizationSchedule: schedule,
      estimateMeta: {
        isEstimate: true,
        contractType,
        qarzMethod,
        calculationBasis: "بازپرداخت بدون سود/کارمزد (نرخ صفر درصد)",
        regularMonthlyPayment: monthlyDisplay,
        monthlyPaymentRial: toRial(monthlyDisplay),
        totalPaymentRial: toRial(totalPayment),
        excludedCharges: EXCLUDED_BANK_CHARGES,
        bankVarianceNote: BANK_VARIANCE_NOTE,
        uncertainties: rateUnderflowed
          ? [
              "نرخ مثبت بسیار کوچک کمتر از دقت ۳۶ رقم اعشار ماهانه است و در این محاسبه معادل صفر لحاظ شده است.",
            ]
          : undefined,
      },
    };
  }

  // Exact 36-decimal fixed-point monthly annuity (multiply before dividing to avoid repeating 1/300 truncation drift)
  const exactPmtDec = dDiv(dMul(dMul(pDec, rDec), factor), dSub(factor, DECIMAL_SCALE));
  const nominalMonthlyPayment = dRoundInt(exactPmtDec);
  const month1InterestDec = dDiv(dMul(pDec, annualRateDec), twelveHundredDec);
  const month1InterestInitial = dRoundInt(month1InterestDec);

  if (termMonths > 1 && exactPmtDec > month1InterestDec && nominalMonthlyPayment <= month1InterestInitial) {
    const blocked = buildZeroResult(
      "equal",
      principalInt,
      annualRatePercent,
      termMonths,
      contractType,
      "INTEGER_ROUNDING_UNREPRESENTABLE",
      "این ترکیب مبلغ، نرخ سود و مدت بازپرداخت تحت گردکردن عدد صحیح تومان قابل مدل‌سازی به‌صورت اقساط مساوی نیست (قسط اسمی کمتر یا مساوی سود ماه اول شده و تمام اصل بدهی به قسط پایانی منتقل می‌شود). نرخ، مدت بازپرداخت یا مبلغ را اصلاح کنید."
    );
    blocked.qarzMethod = qarzMethod;
    return blocked;
  }

  let balance = principalInt;
  let totalPayment = 0;
  let totalInterest = 0;
  let lastPayment = 0;
  let earlyPayoff = false;
  let zeroPrincipalStall = false;
  const schedule: AmortizationRow[] = [];

  for (let m = 1; m <= termMonths; m++) {
    const isLast = m === termMonths;
    const interestForMonth = dRoundInt(dDiv(dMul(dFromNumber(balance), annualRateDec), twelveHundredDec));
    let principalForMonth: number;
    let paymentForMonth: number;

    if (isLast) {
      principalForMonth = balance;
      paymentForMonth = principalForMonth + interestForMonth;
    } else {
      principalForMonth = Math.min(balance, Math.max(0, nominalMonthlyPayment - interestForMonth));
      if (balance > 0 && principalForMonth === 0) {
        zeroPrincipalStall = true;
      }
      paymentForMonth = principalForMonth + interestForMonth;
    }

    balance -= principalForMonth;
    if (!isLast && balance === 0) {
      earlyPayoff = true;
    }
    totalPayment += paymentForMonth;
    totalInterest += interestForMonth;
    if (isLast) lastPayment = paymentForMonth;

    if (includeSchedule) {
      schedule.push({
        month: m,
        payment: paymentForMonth,
        principalPortion: principalForMonth,
        interestPortion: interestForMonth,
        remainingBalance: balance,
      });
    }
  }

  if (
    termMonths > 1 &&
    (zeroPrincipalStall ||
      earlyPayoff ||
      (nominalMonthlyPayment > 0 && Math.abs(lastPayment - nominalMonthlyPayment) * 20 > nominalMonthlyPayment))
  ) {
    const blocked = buildZeroResult(
      "equal",
      principalInt,
      annualRatePercent,
      termMonths,
      contractType,
      "INTEGER_ROUNDING_UNREPRESENTABLE",
      "به دلیل انباشت خطای گردکردن عدد صحیح تومان در این ترکیب مبلغ، نرخ سود و مدت بازپرداخت، اقساط مساوی به توقف استهلاک، تسویه زودهنگام یا انحراف بیش از ۵٪ در قسط پایانی منجر می‌شود. نرخ، مدت بازپرداخت یا مبلغ را اصلاح کنید."
    );
    blocked.qarzMethod = qarzMethod;
    return blocked;
  }

  const displayedMonthly = termMonths === 1 ? totalPayment : nominalMonthlyPayment;
  if (!isSafeMonetary(totalPayment) || !isSafeMonetary(totalInterest) || !isSafeMonetary(displayedMonthly)) {
    const blocked = buildZeroResult(
      "equal",
      principalInt,
      annualRatePercent,
      termMonths,
      contractType,
      "MONETARY_OVERFLOW",
      "نتیجه محاسبه از محدوده عدد صحیح امن ریالی فراتر می‌رود."
    );
    blocked.qarzMethod = qarzMethod;
    return blocked;
  }

  const uncertainties: string[] = [];
  if (annualRatePercent > 0 && totalInterest === 0) {
    uncertainties.push(
      "به دلیل کوچک بودن مبلغ یا نرخ سود، سود ماهانه در دقت عدد صحیح تومان به صفر گرد شده است (اصل بدهی دقیقاً تسویه می‌شود)."
    );
  }
  if (
    termMonths > 1 &&
    nominalMonthlyPayment > 0 &&
    Math.abs(lastPayment - nominalMonthlyPayment) * 1000 > nominalMonthlyPayment
  ) {
    uncertainties.push(
      `به دلیل گردکردن عدد صحیح تومان در طول دوره، قسط پایانی ${Math.abs(lastPayment - nominalMonthlyPayment).toLocaleString("en-US")} تومان با قسط اسمی تفاوت دارد.`
    );
  }

  const basisLabel =
    contractType === "qarz_al_hasaneh"
      ? "قرض‌الحسنه با اقساط مساوی ماهانه و کارمزد بر مانده بدهی (الگوی رایج اقساط مساوی؛ تطبیق با ضوابط رسمی هر بانک بر عهده کاربر است)"
      : "عقد غیرمشارکتی (مرابحه / فروش اقساطی) با سود بر مانده بدهی (مبنا: نرخ سقف ۲۳٪ منسوب به بخشنامه ۲۸۰۳۷۳/۰۱)";

  return {
    mode: "equal",
    contractType,
    qarzMethod,
    principalToman: principalInt,
    annualRatePercent,
    termMonths,
    monthlyPayment: displayedMonthly,
    firstMonthPayment: termMonths === 1 ? totalPayment : schedule[0]?.payment ?? displayedMonthly,
    lastMonthPayment: lastPayment,
    totalInterestToman: totalInterest,
    totalPaymentToman: totalPayment,
    interestToPaymentRatioPercent: totalPayment > 0 ? (totalInterest / totalPayment) * 100 : 0,
    amortizationSchedule: schedule,
    estimateMeta: {
      isEstimate: true,
      contractType,
      qarzMethod,
      scheduleVerificationStatus:
        contractType === "qarz_al_hasaneh" ? "verified_equal_monthly" : undefined,
      isBankSpecificSchedule: contractType === "qarz_al_hasaneh" ? false : undefined,
      calculationBasis: basisLabel,
      regularMonthlyPayment: displayedMonthly,
      monthlyPaymentRial: toRial(displayedMonthly),
      totalPaymentRial: toRial(totalPayment),
      excludedCharges: EXCLUDED_BANK_CHARGES,
      bankVarianceNote: BANK_VARIANCE_NOTE,
      ...(uncertainties.length > 0 ? { uncertainties } : {}),
    },
  };
}

/**
 * 1A. Qarz-al-Hasaneh Calculation (قرض‌الحسنه)
 * Strictly enforces <= 4% CBI ceiling and distinguishes:
 * - "annual_11m": CBI traditional 11-month principal + annual fee in month 1, 13, 25...
 *   Schedule pattern modeled for full-year multiples (commonly attributed to CBI Circular
 *   88/233294, 1388/11/06; original circular text pending primary verification). Partial trailing
 *   years are restricted when options.partialYearPolicy === "restrict".
 * - "equal_monthly": Equal monthly declining-balance schedule
 */
export function calculateQarzAlHasaneh(
  principalToman: number,
  annualFeePercent: number,
  termMonths: number,
  qarzMethod: QarzMethod = "equal_monthly",
  includeSchedule = false,
  options: QarzOptions = {}
): LoanCalculationResult {
  const safeOptions: QarzOptions =
    options && typeof options === "object" && !Array.isArray(options) ? options : {};
  if (!isOneOf(VALID_QARZ_METHODS, qarzMethod)) {
    return buildZeroResult(
      "equal",
      principalToman,
      annualFeePercent,
      termMonths,
      "qarz_al_hasaneh",
      "INVALID_QARZ_METHOD",
      `روش تقسیط قرض‌الحسنه (qarzMethod) نامعتبر است. مقادیر مجاز: ${VALID_QARZ_METHODS.join(", ")}`
    );
  }
  if (
    safeOptions.partialYearPolicy !== undefined &&
    !isOneOf(VALID_PARTIAL_YEAR_POLICIES, safeOptions.partialYearPolicy)
  ) {
    return buildZeroResult(
      "equal",
      principalToman,
      annualFeePercent,
      termMonths,
      "qarz_al_hasaneh",
      "INVALID_PARTIAL_YEAR_POLICY",
      `سیاست دوره غیرمضرب ۱۲ ماه (partialYearPolicy) نامعتبر است. مقادیر مجاز: ${VALID_PARTIAL_YEAR_POLICIES.join(", ")}`
    );
  }
  if (!isValidPrincipalInt(principalToman) || !isValidTermInt(termMonths)) {
    const badPrincipal = !isValidPrincipalInt(principalToman);
    return buildZeroResult(
      "equal",
      principalToman,
      annualFeePercent,
      termMonths,
      "qarz_al_hasaneh",
      badPrincipal ? "INVALID_PRINCIPAL" : "INVALID_TERM",
      badPrincipal
        ? `مبلغ اصل وام باید عدد صحیح معتبر بین ۱ تا ${MAX_PRINCIPAL_TOMAN.toLocaleString("en-US")} تومان باشد.`
        : `تعداد ماه‌های بازپرداخت باید عدد صحیح بین ۱ تا ${MAX_TERM_MONTHS} ماه باشد.`
    );
  }
  if (!isValidRate(annualFeePercent, MAX_QARZ_RATE_PERCENT)) {
    return buildZeroResult(
      "equal",
      principalToman,
      annualFeePercent,
      termMonths,
      "qarz_al_hasaneh",
      "QARZ_RATE_EXCEEDS_CBI_CAP",
      "سقف کارمزد قانونی تسهیلات قرض‌الحسنه طبق مصوبات بانک مرکزی حداکثر ۴ درصد سالانه است."
    );
  }

  const isPartialYear = termMonths % 12 !== 0;
  if (isPartialYear && safeOptions.partialYearPolicy === "restrict") {
    const blocked = buildZeroResult(
      "equal",
      principalToman,
      annualFeePercent,
      termMonths,
      "qarz_al_hasaneh",
      "ANNUAL_11M_PARTIAL_YEAR_UNVERIFIED",
      "روش ۱۱ ماهه (منسوب به بخشنامه ۸۸/۲۳۳۲۹۴؛ متن اصلی در بازبینی مستقل هنوز دریافت نشده) فقط برای مضرب‌های کامل ۱۲ ماه (۱۲، ۲۴، ۳۶، ۴۸، ۶۰، ۱۲۰ ماه) ارائه شده است. برای دوره غیرمضرب ۱۲، الگوی رسمی بانک‌ها تأیید نشده است؛ از مضرب ۱۲ ماه یا روش اقساط مساوی ماهانه استفاده کنید."
    );
    blocked.qarzMethod = "annual_11m";
    if (blocked.estimateMeta) {
      blocked.estimateMeta.qarzMethod = "annual_11m";
      blocked.estimateMeta.scheduleVerificationStatus = "restricted_unverified";
      blocked.estimateMeta.isBankSpecificSchedule = false;
    }
    return blocked;
  }

  if (qarzMethod === "equal_monthly" || annualFeePercent === 0) {
    return runExactAnnuity(
      principalToman,
      annualFeePercent,
      termMonths,
      "qarz_al_hasaneh",
      includeSchedule,
      annualFeePercent === 0 ? "equal_monthly" : qarzMethod
    );
  }

  // Traditional CBI 11-Month Annual-Fee-First ("annual_11m")
  const principalInt = principalToman;

  // Single-month loan fallback: 1 installment with principal + 1 month pro-rated fee
  if (termMonths === 1) {
    const oneMonthFee = dRoundInt(
      dDiv(dMul(dFromNumber(principalInt), dFromNumber(annualFeePercent)), dFromNumber(1200))
    );
    const total = principalInt + oneMonthFee;
    const schedule: AmortizationRow[] = includeSchedule
      ? [{ month: 1, payment: total, principalPortion: principalInt, interestPortion: oneMonthFee, remainingBalance: 0 }]
      : [];
    return {
      mode: "equal",
      contractType: "qarz_al_hasaneh",
      qarzMethod: "annual_11m",
      principalToman: principalInt,
      annualRatePercent: annualFeePercent,
      termMonths,
      monthlyPayment: total,
      firstMonthPayment: total,
      lastMonthPayment: total,
      totalInterestToman: oneMonthFee,
      totalPaymentToman: total,
      interestToPaymentRatioPercent: total > 0 ? (oneMonthFee / total) * 100 : 0,
      amortizationSchedule: schedule,
      estimateMeta: {
        isEstimate: true,
        contractType: "qarz_al_hasaneh",
        qarzMethod: "annual_11m",
        scheduleVerificationStatus: "illustrative_partial_year",
        isBankSpecificSchedule: false,
        calculationBasis: "برآورد نمونه تناسبی قرض‌الحسنه تک‌ماهه (غیرقراردادی)",
        regularMonthlyPayment: total,
        firstYearFeeInstallment: oneMonthFee,
        annualFeeInstallments: [oneMonthFee],
        monthlyPaymentRial: toRial(total),
        totalPaymentRial: toRial(total),
        excludedCharges: EXCLUDED_BANK_CHARGES,
        bankVarianceNote: BANK_VARIANCE_NOTE,
        uncertainties: [
          "برای مدت‌های غیرمضرب ۱۲ ماه در روش ۱۱ ماهه، کارمزد دوره پایانی صرفاً به‌صورت نمونه نسبی محاسبه شده و بیانگر جدول رسمی هیچ بانک خاصی نیست.",
        ],
      },
    };
  }

  // Partition months into annual (12m) blocks + optional partial final block (< 12m).
  // Within each block of length L >= 2, month 1 collects the period fee and (L - 1) months pay principal.
  const blocks: { startMonth: number; length: number; isPartial: boolean }[] = [];
  let cursor = 1;
  while (cursor <= termMonths) {
    const remaining = termMonths - cursor + 1;
    const blockLen = Math.min(12, remaining);
    blocks.push({ startMonth: cursor, length: blockLen, isPartial: blockLen < 12 });
    cursor += blockLen;
  }

  // If the final partial block has length 1 (e.g., termMonths = 13), it cannot split fee & principal into separate months,
  // so combine fee with principal on that final month or count principal months carefully.
  const feeMonthSet = new Set<number>();
  let principalCount = 0;
  for (const b of blocks) {
    feeMonthSet.add(b.startMonth);
    if (b.length >= 2) {
      principalCount += b.length - 1;
    } else {
      // Single trailing month (e.g. month 13 in 13m term): pays remaining principal + pro-rated fee
      principalCount += 1;
    }
  }

  const basePrincipalInstallment = Math.round(principalInt / principalCount);
  let remainingBalance = principalInt;
  let totalFee = 0;
  let totalPayment = 0;
  let firstYearFee = 0;
  let lastPayment = 0;
  const annualFeeInstallments: number[] = [];
  const schedule: AmortizationRow[] = [];

  // Map startMonth -> block length and exact unrounded remaining principal at block start
  const blockLenByStart = new Map<number, number>();
  for (const b of blocks) {
    blockLenByStart.set(b.startMonth, b.length);
  }

  let principalMonthsPaid = 0;
  for (let m = 1; m <= termMonths; m++) {
    const isFeeStart = feeMonthSet.has(m);
    const blockLen = blockLenByStart.get(m);

    let interestForMonth = 0;
    let principalForMonth = 0;

    if (isFeeStart && blockLen !== undefined) {
      // Conservative ledger-consistent rule: annual fee accrues strictly on the actual posted
      // remaining balance at block start (never on zero or phantom already-repaid principal).
      // For rate <= 4% and remainingBalance >= 1, round(B * rate * blockLen / 12) < B mathematically.
      if (remainingBalance <= 0) {
        interestForMonth = 0;
      } else {
        // Multiply before dividing by 1200 to avoid repeating-decimal truncation of blockLen / 12 (e.g., 10 / 12)
        interestForMonth = dRoundInt(
          dDiv(
            dMul(
              dMul(dFromNumber(remainingBalance), dFromNumber(annualFeePercent)),
              dFromNumber(blockLen)
            ),
            dFromNumber(1200)
          )
        );
      }
      annualFeeInstallments.push(interestForMonth);
      if (m === 1) firstYearFee = interestForMonth;

      if (blockLen === 1) {
        principalForMonth = remainingBalance;
      }
    } else {
      principalMonthsPaid++;
      const isLastPrincipal = principalMonthsPaid === principalCount;
      principalForMonth = isLastPrincipal ? remainingBalance : Math.min(remainingBalance, basePrincipalInstallment);
    }

    remainingBalance -= principalForMonth;
    const paymentForMonth = principalForMonth + interestForMonth;
    totalFee += interestForMonth;
    totalPayment += paymentForMonth;
    if (m === termMonths) lastPayment = paymentForMonth;

    if (includeSchedule) {
      schedule.push({
        month: m,
        payment: paymentForMonth,
        principalPortion: principalForMonth,
        interestPortion: interestForMonth,
        remainingBalance,
      });
    }
  }

  const totalCheckOk = isSafeMonetary(totalPayment) && isSafeMonetary(totalFee) && isSafeMonetary(basePrincipalInstallment);
  if (!totalCheckOk) {
    const blocked = buildZeroResult(
      "equal",
      principalInt,
      annualFeePercent,
      termMonths,
      "qarz_al_hasaneh",
      "MONETARY_OVERFLOW",
      "نتیجه محاسبه از محدوده عدد صحیح امن ریالی فراتر می‌رود."
    );
    blocked.qarzMethod = "annual_11m";
    return blocked;
  }

  const uncertainties: string[] = [
    "مبنای کارمزد سالانه در این پیاده‌سازی، مانده واقعی ثبت‌شده اصل بدهی در ابتدای هر سال است (محافظه‌کارانه؛ متن اصلی بخشنامه ۸۸/۲۳۳۲۹۴ جهت تطبیق جزئیات هنوز دریافت نشده است).",
  ];
  if (isPartialYear) {
    uncertainties.push(
      "برآورد نمونه غیرقراردادی: برای مدت‌های غیرمضرب ۱۲ ماه در روش ۱۱ ماهه، کارمزد دوره پایانی به‌صورت نسبی محاسبه شده و ممکن است در برخی بانک‌ها به‌صورت کامل یا متفاوت وصول شود."
    );
  }

  return {
    mode: "equal",
    contractType: "qarz_al_hasaneh",
    qarzMethod: "annual_11m",
    principalToman: principalInt,
    annualRatePercent: annualFeePercent,
    termMonths,
    monthlyPayment: basePrincipalInstallment,
    firstMonthPayment: firstYearFee,
    lastMonthPayment: lastPayment,
    totalInterestToman: totalFee,
    totalPaymentToman: totalPayment,
    interestToPaymentRatioPercent: totalPayment > 0 ? (totalFee / totalPayment) * 100 : 0,
    amortizationSchedule: schedule,
    estimateMeta: {
      isEstimate: true,
      contractType: "qarz_al_hasaneh",
      qarzMethod: "annual_11m",
      scheduleVerificationStatus: isPartialYear ? "illustrative_partial_year" : "verified_full_year",
      isBankSpecificSchedule: !isPartialYear,
      calculationBasis: isPartialYear
        ? "برآورد نمونه تناسبی قرض‌الحسنه ۱۱ ماهه (دوره غیرمضرب ۱۲ — غیرقراردادی)"
        : "قرض‌الحسنه الگوی سنتی ۱۱ ماهه (۱۱ قسط اصل + ۱ قسط کارمزد سالانه بر مانده واقعی؛ منسوب به بخشنامه ۸۸/۲۳۳۲۹۴)",
      regularMonthlyPayment: basePrincipalInstallment,
      firstYearFeeInstallment: firstYearFee,
      annualFeeInstallments,
      monthlyPaymentRial: toRial(basePrincipalInstallment),
      totalPaymentRial: toRial(totalPayment),
      excludedCharges: EXCLUDED_BANK_CHARGES,
      bankVarianceNote: BANK_VARIANCE_NOTE,
      uncertainties: uncertainties.length > 0 ? uncertainties : undefined,
    },
  };
}

/**
 * 1B. Commercial Non-Participatory Annuity (مرابحه، فروش اقساطی، جعاله)
 */
export function calculateCommercialAnnuity(
  principalToman: number,
  annualRatePercent: number,
  termMonths: number,
  contractType: Exclude<ContractType, "qarz_al_hasaneh"> = "morabaha",
  includeSchedule = false
): LoanCalculationResult {
  if (!isOneOf(VALID_COMMERCIAL_CONTRACTS, contractType)) {
    return buildZeroResult(
      "equal",
      principalToman,
      annualRatePercent,
      termMonths,
      "morabaha",
      "INVALID_CONTRACT_TYPE",
      `نوع عقد تجاری (contractType) نامعتبر است. مقادیر مجاز: ${VALID_COMMERCIAL_CONTRACTS.join(", ")}`
    );
  }
  return runExactAnnuity(principalToman, annualRatePercent, termMonths, contractType, includeSchedule);
}

/**
 * 1. Equal / Standard Installment Dispatcher (Backward-compatible signature + explicit options)
 */
export interface EqualInstallmentOptions {
  includeSchedule?: boolean;
  contractType?: ContractType;
  qarzMethod?: QarzMethod;
  partialYearPolicy?: PartialYearPolicy;
}

export function calculateEqualInstallments(
  principalToman: number,
  annualRatePercent: number,
  termMonths: number,
  includeScheduleOrOptions: boolean | EqualInstallmentOptions = false
): LoanCalculationResult {
  const opts: EqualInstallmentOptions =
    typeof includeScheduleOrOptions === "boolean"
      ? { includeSchedule: includeScheduleOrOptions }
      : includeScheduleOrOptions && typeof includeScheduleOrOptions === "object"
      ? includeScheduleOrOptions
      : {};

  if (opts.contractType !== undefined && !isOneOf(VALID_CONTRACT_TYPES, opts.contractType)) {
    return buildZeroResult(
      "equal",
      principalToman,
      annualRatePercent,
      termMonths,
      "morabaha",
      "INVALID_CONTRACT_TYPE",
      `نوع عقد بانکی (contractType) نامعتبر است. مقادیر مجاز: ${VALID_CONTRACT_TYPES.join(", ")}`
    );
  }
  if (opts.qarzMethod !== undefined && !isOneOf(VALID_QARZ_METHODS, opts.qarzMethod)) {
    return buildZeroResult(
      "equal",
      principalToman,
      annualRatePercent,
      termMonths,
      opts.contractType ?? "morabaha",
      "INVALID_QARZ_METHOD",
      `روش تقسیط قرض‌الحسنه (qarzMethod) نامعتبر است. مقادیر مجاز: ${VALID_QARZ_METHODS.join(", ")}`
    );
  }
  if (
    opts.partialYearPolicy !== undefined &&
    !isOneOf(VALID_PARTIAL_YEAR_POLICIES, opts.partialYearPolicy)
  ) {
    return buildZeroResult(
      "equal",
      principalToman,
      annualRatePercent,
      termMonths,
      opts.contractType ?? "morabaha",
      "INVALID_PARTIAL_YEAR_POLICY",
      `سیاست دوره غیرمضرب ۱۲ ماه (partialYearPolicy) نامعتبر است. مقادیر مجاز: ${VALID_PARTIAL_YEAR_POLICIES.join(", ")}`
    );
  }

  const includeSchedule = opts.includeSchedule === true;
  const contractType = resolveDefaultContractType(annualRatePercent, opts.contractType);

  if (contractType === "qarz_al_hasaneh") {
    return calculateQarzAlHasaneh(
      principalToman,
      annualRatePercent,
      termMonths,
      opts.qarzMethod ?? "equal_monthly",
      includeSchedule,
      { partialYearPolicy: opts.partialYearPolicy }
    );
  }

  return calculateCommercialAnnuity(
    principalToman,
    annualRatePercent,
    termMonths,
    contractType,
    includeSchedule
  );
}

/**
 * 2. Stepped Installments (اقساط پلکانی - GPM)
 * Installment increases by annualStepPercent every 12 months.
 * Enforces CBI/Fiqh prohibition on negative amortization (compound interest / سود مرکب).
 */
export function calculateSteppedInstallments(
  principalToman: number,
  annualRatePercent: number,
  termMonths: number,
  annualStepPercent = 10,
  includeSchedule = false,
  contractType: Exclude<ContractType, "qarz_al_hasaneh"> = "morabaha"
): LoanCalculationResult {
  if ((contractType as string) === "qarz_al_hasaneh") {
    return buildZeroResult(
      "stepped",
      principalToman,
      annualRatePercent,
      termMonths,
      contractType,
      "UNSUPPORTED_STEPPED_CONTRACT",
      "تقسیط پلکانی تجاری مختص عقود مبادله‌ای است و بر تسهیلات قرض‌الحسنه اعمال نمی‌شود."
    );
  }
  if (!isOneOf(VALID_COMMERCIAL_CONTRACTS, contractType)) {
    return buildZeroResult(
      "stepped",
      principalToman,
      annualRatePercent,
      termMonths,
      "morabaha",
      "INVALID_CONTRACT_TYPE",
      `نوع عقد تجاری (contractType) نامعتبر است. مقادیر مجاز: ${VALID_COMMERCIAL_CONTRACTS.join(", ")}`
    );
  }
  if (!isValidPrincipalInt(principalToman) || !isValidTermInt(termMonths)) {
    const badPrincipal = !isValidPrincipalInt(principalToman);
    return buildZeroResult(
      "stepped",
      principalToman,
      annualRatePercent,
      termMonths,
      contractType,
      badPrincipal ? "INVALID_PRINCIPAL" : "INVALID_TERM",
      badPrincipal
        ? `مبلغ اصل وام باید عدد صحیح معتبر بین ۱ تا ${MAX_PRINCIPAL_TOMAN.toLocaleString("en-US")} تومان باشد.`
        : `تعداد ماه‌های بازپرداخت باید عدد صحیح بین ۱ تا ${MAX_TERM_MONTHS} ماه باشد.`
    );
  }
  if (!isValidRate(annualRatePercent)) {
    return buildZeroResult(
      "stepped",
      principalToman,
      annualRatePercent,
      termMonths,
      contractType,
      "INVALID_RATE",
      "نرخ سود سالانه نامعتبر است."
    );
  }
  if (!Number.isFinite(annualStepPercent) || annualStepPercent < 0 || annualStepPercent > MAX_STEP_PERCENT) {
    return buildZeroResult(
      "stepped",
      principalToman,
      annualRatePercent,
      termMonths,
      contractType,
      "INVALID_STEP_RATE",
      "درصد افزایش پلکانی سالانه باید بین ۰ تا ۵۰ درصد باشد."
    );
  }

  const principalInt = principalToman;
  if (annualRatePercent === 0 && termMonths > 1 && principalInt < termMonths) {
    return buildZeroResult(
      "stepped",
      principalInt,
      annualRatePercent,
      termMonths,
      contractType,
      "INTEGER_ROUNDING_UNREPRESENTABLE",
      "در نرخ صفر درصد، امکان توزیع مبلغ اصل کمتر از تعداد اقساط به‌صورت عدد صحیح مثبت تومان وجود ندارد."
    );
  }
  const pDec = dFromNumber(principalInt);
  const annualRateDec = dFromNumber(annualRatePercent);
  const twelveHundredDec = dFromNumber(1200);
  const rDec = dDiv(annualRateDec, twelveHundredDec);
  const onePlusR = dAdd(DECIMAL_SCALE, rDec);
  const stepRatio = dAdd(DECIMAL_SCALE, dDiv(dFromNumber(annualStepPercent), dFromNumber(100)));

  const ZERO = BigInt(0);
  let sumDiscountFactors = ZERO;
  for (let m = 1; m <= termMonths; m++) {
    const yearIndex = Math.floor((m - 1) / 12);
    const weight = dPow(stepRatio, yearIndex);
    const discount = annualRatePercent === 0 ? DECIMAL_SCALE : dPowNegative(onePlusR, m);
    sumDiscountFactors = dAdd(sumDiscountFactors, dMul(weight, discount));
  }

  if (sumDiscountFactors <= ZERO) {
    return buildZeroResult("stepped", principalInt, annualRatePercent, termMonths, contractType);
  }

  const firstMonthPaymentDec = dDiv(pDec, sumDiscountFactors);
  const firstMonthPayment = dRoundInt(firstMonthPaymentDec);
  const month1InterestDec = dDiv(dMul(pDec, annualRateDec), twelveHundredDec);
  const month1Interest = dRoundInt(month1InterestDec);

  // CBI Negative Amortization Guard: initial installment must strictly exceed month-1 profit to amortize principal
  if (annualRatePercent > 0 && (firstMonthPaymentDec <= month1InterestDec || firstMonthPayment <= month1Interest)) {
    return buildZeroResult(
      "stepped",
      principalInt,
      annualRatePercent,
      termMonths,
      contractType,
      "NEGATIVE_AMORTIZATION_PROHIBITED",
      `طبق ضوابط بانک مرکزی و منع سود مرکب، قسط سال اول (${firstMonthPayment.toLocaleString("en-US")} تومان) نباید کمتر از سود ماه اول (${month1Interest.toLocaleString("en-US")} تومان) باشد. مدت بازپرداخت یا نرخ پلکان را کاهش دهید.`
    );
  }

  let balance = principalInt;
  let totalPayment = 0;
  let totalInterest = 0;
  let lastMonthPayment = firstMonthPayment;
  let lastScheduledPayment = firstMonthPayment;
  let earlyPayoff = false;
  let zeroPrincipalStall = false;
  const schedule: AmortizationRow[] = [];

  for (let m = 1; m <= termMonths; m++) {
    const isLast = m === termMonths;
    const yearIndex = Math.floor((m - 1) / 12);
    const scheduledPayment = dRoundInt(dMul(firstMonthPaymentDec, dPow(stepRatio, yearIndex)));
    if (isLast) lastScheduledPayment = scheduledPayment;
    const interestForMonth = dRoundInt(dDiv(dMul(dFromNumber(balance), annualRateDec), twelveHundredDec));

    let principalForMonth: number;
    let paymentForMonth: number;

    if (isLast) {
      principalForMonth = balance;
      paymentForMonth = principalForMonth + interestForMonth;
      lastMonthPayment = paymentForMonth;
    } else {
      principalForMonth = Math.min(balance, Math.max(0, scheduledPayment - interestForMonth));
      if (balance > 0 && principalForMonth === 0) {
        zeroPrincipalStall = true;
      }
      paymentForMonth = principalForMonth + interestForMonth;
    }

    balance -= principalForMonth;
    if (!isLast && balance === 0) {
      earlyPayoff = true;
    }
    totalPayment += paymentForMonth;
    totalInterest += interestForMonth;

    if (includeSchedule) {
      schedule.push({
        month: m,
        payment: paymentForMonth,
        principalPortion: principalForMonth,
        interestPortion: interestForMonth,
        remainingBalance: balance,
      });
    }
  }

  if (
    termMonths > 1 &&
    (zeroPrincipalStall ||
      earlyPayoff ||
      (lastScheduledPayment > 0 && Math.abs(lastMonthPayment - lastScheduledPayment) * 20 > lastScheduledPayment))
  ) {
    return buildZeroResult(
      "stepped",
      principalInt,
      annualRatePercent,
      termMonths,
      contractType,
      "INTEGER_ROUNDING_UNREPRESENTABLE",
      "به دلیل انباشت خطای گردکردن عدد صحیح تومان در این ترکیب مبلغ، نرخ سود، پلکان و مدت بازپرداخت، برنامه اقساط به توقف استهلاک، تسویه زودهنگام یا انحراف بیش از ۵٪ در قسط پایانی منجر می‌شود. نرخ، مدت بازپرداخت یا مبلغ را اصلاح کنید."
    );
  }

  if (!isSafeMonetary(totalPayment) || !isSafeMonetary(totalInterest) || !isSafeMonetary(firstMonthPayment)) {
    return buildZeroResult(
      "stepped",
      principalInt,
      annualRatePercent,
      termMonths,
      contractType,
      "MONETARY_OVERFLOW",
      "نتیجه محاسبه از محدوده عدد صحیح امن ریالی فراتر می‌رود."
    );
  }

  const steppedUncertainties: string[] = [];
  if (annualRatePercent > 0 && totalInterest === 0) {
    steppedUncertainties.push(
      "به دلیل کوچک بودن مبلغ یا نرخ سود، سود ماهانه در دقت عدد صحیح تومان به صفر گرد شده است (اصل بدهی دقیقاً تسویه می‌شود)."
    );
  }
  if (
    termMonths > 1 &&
    lastScheduledPayment > 0 &&
    Math.abs(lastMonthPayment - lastScheduledPayment) * 1000 > lastScheduledPayment
  ) {
    steppedUncertainties.push(
      `به دلیل گردکردن عدد صحیح تومان در طول دوره، قسط پایانی ${Math.abs(lastMonthPayment - lastScheduledPayment).toLocaleString("en-US")} تومان با قسط برنامه‌ریزی‌شده سال آخر تفاوت دارد.`
    );
  }

  return {
    mode: "stepped",
    contractType,
    principalToman: principalInt,
    annualRatePercent,
    termMonths,
    monthlyPayment: firstMonthPayment,
    firstMonthPayment,
    lastMonthPayment,
    totalInterestToman: totalInterest,
    totalPaymentToman: totalPayment,
    interestToPaymentRatioPercent: totalPayment > 0 ? (totalInterest / totalPayment) * 100 : 0,
    amortizationSchedule: schedule,
    estimateMeta: {
      isEstimate: true,
      contractType,
      calculationBasis: `اقساط پلکانی سالانه (${annualStepPercent}٪ افزایش سالانه) با حفظ استهلاک مثبت اصل بدهی`,
      regularMonthlyPayment: firstMonthPayment,
      monthlyPaymentRial: toRial(firstMonthPayment),
      totalPaymentRial: toRial(totalPayment),
      excludedCharges: EXCLUDED_BANK_CHARGES,
      bankVarianceNote: BANK_VARIANCE_NOTE,
      ...(steppedUncertainties.length > 0 ? { uncertainties: steppedUncertainties } : {}),
    },
  };
}

/**
 * 3. Early Settlement (تسویه پیش از موعد)
 * - Commercial non-participatory (commonly cited as CBI Circular 00/256068, 1400/09/04; cover letter
 *   corroborated via secondary archive, official formula annex PDF pending primary verification):
 *   >= 90% rebate floor of future implicit profit, conditional on >= 1 full installment AND >= 1 calendar month early.
 * - Qarz-al-Hasaneh (illustrative rule; exact primary text pending verification):
 *   100% waiver of future uncollected fees.
 *   In annual_11m, already-collected current-year upfront fee is NOT assumed refundable.
 */
export interface EarlySettlementOptions {
  contractType?: ContractType;
  qarzMethod?: QarzMethod;
  partialYearPolicy?: PartialYearPolicy;
  paymentDateJalali?: string;
  nextDueDateJalali?: string;
}

export function calculateEarlySettlement(
  principalToman: number,
  annualRatePercent: number,
  termMonths: number,
  settledAtMonth: number,
  options: EarlySettlementOptions = {}
): LoanCalculationResult {
  const safeOptions: EarlySettlementOptions =
    options && typeof options === "object" && !Array.isArray(options) ? options : {};
  if (safeOptions.contractType !== undefined && !isOneOf(VALID_CONTRACT_TYPES, safeOptions.contractType)) {
    return buildZeroResult(
      "early_settlement",
      principalToman,
      annualRatePercent,
      termMonths,
      "morabaha",
      "INVALID_CONTRACT_TYPE",
      `نوع عقد بانکی (contractType) نامعتبر است. مقادیر مجاز: ${VALID_CONTRACT_TYPES.join(", ")}`
    );
  }
  if (safeOptions.qarzMethod !== undefined && !isOneOf(VALID_QARZ_METHODS, safeOptions.qarzMethod)) {
    return buildZeroResult(
      "early_settlement",
      principalToman,
      annualRatePercent,
      termMonths,
      safeOptions.contractType ?? "morabaha",
      "INVALID_QARZ_METHOD",
      `روش تقسیط قرض‌الحسنه (qarzMethod) نامعتبر است. مقادیر مجاز: ${VALID_QARZ_METHODS.join(", ")}`
    );
  }
  if (
    safeOptions.partialYearPolicy !== undefined &&
    !isOneOf(VALID_PARTIAL_YEAR_POLICIES, safeOptions.partialYearPolicy)
  ) {
    return buildZeroResult(
      "early_settlement",
      principalToman,
      annualRatePercent,
      termMonths,
      safeOptions.contractType ?? "morabaha",
      "INVALID_PARTIAL_YEAR_POLICY",
      `سیاست دوره غیرمضرب ۱۲ ماه (partialYearPolicy) نامعتبر است. مقادیر مجاز: ${VALID_PARTIAL_YEAR_POLICIES.join(", ")}`
    );
  }
  const contractType = resolveDefaultContractType(annualRatePercent, safeOptions.contractType);
  if (!isValidPrincipalInt(principalToman)) {
    return buildZeroResult(
      "early_settlement",
      principalToman,
      annualRatePercent,
      termMonths,
      contractType,
      "INVALID_PRINCIPAL",
      `مبلغ اصل وام باید عدد صحیح معتبر بین ۱ تا ${MAX_PRINCIPAL_TOMAN.toLocaleString("en-US")} تومان باشد.`
    );
  }
  if (!isValidTermInt(termMonths, 2)) {
    return buildZeroResult(
      "early_settlement",
      principalToman,
      annualRatePercent,
      termMonths,
      contractType,
      "INVALID_SETTLED_MONTH",
      `محاسبه تسویه پیش از موعد نیازمند دوره بازپرداخت صحیح بین ۲ تا ${MAX_TERM_MONTHS} ماه است.`
    );
  }

  if (!Number.isFinite(settledAtMonth)) {
    return buildZeroResult(
      "early_settlement",
      principalToman,
      annualRatePercent,
      termMonths,
      contractType,
      "INVALID_SETTLED_MONTH",
      "ماه تسویه پیش از موعد باید عددی معتبر باشد."
    );
  }
  if (!Number.isInteger(settledAtMonth) || settledAtMonth < 1 || settledAtMonth >= termMonths) {
    return buildZeroResult(
      "early_settlement",
      principalToman,
      annualRatePercent,
      termMonths,
      contractType,
      "INVALID_SETTLED_MONTH",
      "ماه تسویه پیش از موعد باید عدد صحیح بین ۱ و کمتر از تعداد کل ماه‌ها باشد."
    );
  }

  const hasAnyDate = safeOptions.paymentDateJalali !== undefined || safeOptions.nextDueDateJalali !== undefined;
  let paymentDate = null;
  let nextDueDate = null;
  if (hasAnyDate) {
    paymentDate = parseJalaliDate(safeOptions.paymentDateJalali);
    nextDueDate = parseJalaliDate(safeOptions.nextDueDateJalali);
    if (!paymentDate || !nextDueDate || jalaliToDayNumber(nextDueDate) < jalaliToDayNumber(paymentDate)) {
      return buildZeroResult(
        "early_settlement",
        principalToman,
        annualRatePercent,
        termMonths,
        contractType,
        "INVALID_JALALI_DATE",
        "برای بررسی شرط حداقل یک ماه زودتر از سررسید، هر دو تاریخ شمسی پرداخت و سررسید بعدی باید معتبر و سررسید مساوی یا بعد از تاریخ پرداخت باشد."
      );
    }
  }

  const safeMonth = settledAtMonth;
  const standardCalc = calculateEqualInstallments(principalToman, annualRatePercent, termMonths, {
    includeSchedule: true,
    contractType,
    qarzMethod: safeOptions.qarzMethod,
    partialYearPolicy: safeOptions.partialYearPolicy,
  });

  if (standardCalc.errorCode) {
    return { ...standardCalc, mode: "early_settlement" };
  }

  const schedule = standardCalc.amortizationSchedule || [];
  const targetRow = schedule[safeMonth - 1];
  const remainingPrincipal = targetRow ? targetRow.remainingBalance : 0;

  let futureInterest = 0;
  let eligibleFutureInterest = 0;
  let ineligibleCount = 0;
  let eligibleCount = 0;

  const isQarz = contractType === "qarz_al_hasaneh";
  const oneMonthAfterPaymentN = paymentDate ? jalaliToDayNumber(addJalaliMonths(paymentDate, 1)) : null;

  for (let m = safeMonth; m < schedule.length; m++) {
    const portion = schedule[m]?.interestPortion || 0;
    futureInterest += portion;

    if (!isQarz && nextDueDate && oneMonthAfterPaymentN !== null) {
      const dueForInstallment = addJalaliMonths(nextDueDate, m - safeMonth);
      if (jalaliToDayNumber(dueForInstallment) >= oneMonthAfterPaymentN) {
        eligibleFutureInterest += portion;
        eligibleCount++;
      } else {
        ineligibleCount++;
      }
    } else {
      eligibleFutureInterest += portion;
      eligibleCount++;
    }
  }

  const discountToman = isQarz
    ? futureInterest
    : dRoundInt(dMul(dFromNumber(eligibleFutureInterest), dFromNumber(0.9)));
  const retainedFeeOrProfit = futureInterest - discountToman;
  const settlementPayableAmount = remainingPrincipal + retainedFeeOrProfit;

  let alreadyCollectedCurrentPeriodFeeToman: number | undefined;
  if (isQarz && standardCalc.qarzMethod === "annual_11m") {
    const blockStartMonth = Math.floor((safeMonth - 1) / 12) * 12 + 1;
    alreadyCollectedCurrentPeriodFeeToman = schedule[blockStartMonth - 1]?.interestPortion ?? 0;
  }

  let eligibilityStatus: EarlySettlementEligibilityStatus = "month_index_only_requires_date_verification";
  if (isQarz) {
    eligibilityStatus =
      standardCalc.qarzMethod === "annual_11m"
        ? "qarz_future_fees_waived_current_period_unverified"
        : "qarz_future_fees_waived";
  } else if (paymentDate && nextDueDate) {
    if (ineligibleCount === 0) {
      eligibilityStatus = "date_verified_eligible";
    } else if (eligibleCount === 0) {
      eligibilityStatus = "date_verified_not_eligible_less_than_1m";
    } else {
      eligibilityStatus = "date_verified_partially_eligible_next_installment_lt_1m";
    }
  }

  const eligibilityConditions = isQarz
    ? [
        "در برآورد قرض‌الحسنه، کارمزد دوره‌های آتیِ وصول‌نشده بخشیده می‌شود و مشمول قاعده ۹۰٪ تجاری نیست (تطبیق با دستورالعمل رسمی بانک عامل ضروری است).",
        ...(standardCalc.qarzMethod === "annual_11m"
          ? ["در الگوی ۱۱ ماهه، وضعیت استرداد یا تخفیف کارمزد وصول‌شده سال جاری تابع سیاست رسمی بانک عامل است."]
          : []),
      ]
    : [
        "مبلغ پرداختی باید حداقل معادل یک قسط کامل باشد (منسوب به بخشنامه ۰۰/۲۵۶۰۶۸ مورخ ۱۴۰۰/۰۹/۰۴؛ پیوست رسمی در بازبینی مستقل دریافت نشده).",
        "پرداخت هر قسط باید حداقل «یک ماه» زودتر از تاریخ سررسید آن قسط انجام شود (در این محاسبه‌گر تا دریافت مستند رسمی، به‌صورت محافظه‌کارانه «یک ماه تقویمی شمسی» لحاظ می‌شود).",
      ];

  const unverifiedBankAdjustments: string[] = [];
  if (isQarz && standardCalc.qarzMethod === "annual_11m") {
    unverifiedBankAdjustments.push(
      "کارمزد سال جاری که در ماه اول آن سال وصول شده در این برآورد مسترد نشده است؛ استرداد یا تخفیف نسبی آن تابع رویه داخلی بانک است."
    );
  } else if (!isQarz) {
    if (!paymentDate || !nextDueDate) {
      unverifiedBankAdjustments.push(
        "احراز شرط «حداقل یک ماه زودتر از سررسید» صرفاً با شماره قسط ممکن نیست و باید با تاریخ پرداخت و سررسید واقعی در بانک بررسی شود."
      );
    } else if (ineligibleCount > 0) {
      unverifiedBankAdjustments.push(
        `بابت ${ineligibleCount} قسط با فاصله کمتر از یک ماه تقویمی شمسی (فرض محافظه‌کارانه برای شرط «یک ماه» منسوب به بخشنامه ۰۰/۲۵۶۰۶۸؛ پیوست رسمی تأیید نشده) تا سررسید، کف بخشودگی ۹۰٪ اعمال نشده است.`
      );
    }
    unverifiedBankAdjustments.push(
      "تسهیلات مسکن و قراردادهای یارانه‌ای ممکن است تابع ضوابط خاص خود خارج از این برآورد باشند."
    );
  }

  const uncertainties: string[] = [...(standardCalc.estimateMeta?.uncertainties || []), ...unverifiedBankAdjustments];

  const earlySettlementBreakdown: EarlySettlementBreakdown = {
    originalScheduledTotalToman: standardCalc.totalPaymentToman,
    remainingPrincipalToman: remainingPrincipal,
    futureScheduledInterestOrFeeToman: futureInterest,
    rebateOrWaiverToman: discountToman,
    rebateKind: isQarz ? "qarz_future_fees_waiver" : "commercial_90pct_unearned_profit",
    retainedFutureInterestOrFeeToman: retainedFeeOrProfit,
    alreadyCollectedCurrentPeriodFeeToman,
    payableAmountToman: settlementPayableAmount,
    eligibilityStatus,
    eligibilityConditions,
    excludedItems: EXCLUDED_BANK_CHARGES,
    unverifiedBankAdjustments,
  };

  return {
    ...standardCalc,
    mode: "early_settlement",
    earlySettlementDiscountToman: discountToman,
    settlementPayableAmountToman: settlementPayableAmount,
    earlySettlementBreakdown,
    estimateMeta: {
      ...(standardCalc.estimateMeta || {
        isEstimate: true,
        contractType,
        calculationBasis: "",
        regularMonthlyPayment: standardCalc.monthlyPayment,
        monthlyPaymentRial: toRial(standardCalc.monthlyPayment),
        totalPaymentRial: toRial(standardCalc.totalPaymentToman),
        excludedCharges: EXCLUDED_BANK_CHARGES,
        bankVarianceNote: BANK_VARIANCE_NOTE,
      }),
      calculationBasis: isQarz
        ? "تسویه پیش از موعد قرض‌الحسنه: بخشودگی ۱۰۰٪ کارمزد سال‌های آتیِ وصول‌نشده (بدون فرض استرداد کارمزد سال جاری)"
        : "تسویه پیش از موعد عقود غیرمشارکتی (مبنا: کف ۹۰٪ سود مستتر منسوب به بخشنامه ۰۰/۲۵۶۰۶۸؛ پیوست رسمی در بازبینی مستقل دریافت نشده)",
      uncertainties,
    },
  };
}

/**
 * 4. Marriage Loan Presets (commonly cited 1405 budget tiers; 5-page CBI-branded PDF inspected via secondary host, official cbi.ir provenance pending)
 * Rate: 4% Qarz-al-Hasaneh, Term: 120 Months (10 Years)
 * Defaults to CBI traditional 11-month schedule (110 principal months + 10 annual fee months).
 * Couple tiers aggregate 2 separate individual contracts; veteran tiers model 1 contract (2x cap).
 */
export function calculateMarriageLoan(
  tier: MarriageTier = "standard_300",
  qarzMethod: QarzMethod = "annual_11m"
): LoanCalculationResult {
  if (!isOneOf(VALID_MARRIAGE_TIERS, tier)) {
    return buildZeroResult(
      "marriage",
      0,
      0,
      0,
      "qarz_al_hasaneh",
      "INVALID_MARRIAGE_TIER",
      `نوع سهمیه وام ازدواج نامعتبر است. مقادیر مجاز: ${VALID_MARRIAGE_TIERS.join(", ")}`
    );
  }
  if (!isOneOf(VALID_QARZ_METHODS, qarzMethod)) {
    return buildZeroResult(
      "marriage",
      0,
      0,
      0,
      "qarz_al_hasaneh",
      "INVALID_QARZ_METHOD",
      `روش تقسیط قرض‌الحسنه (qarzMethod) نامعتبر است. مقادیر مجاز: ${VALID_QARZ_METHODS.join(", ")}`
    );
  }
  const isCouple = tier === "couple_600" || tier === "couple_700";
  if (isCouple) {
    const perSpousePrincipal = tier === "couple_700" ? 350_000_000 : 300_000_000;
    const single = calculateQarzAlHasaneh(perSpousePrincipal, 4, 120, qarzMethod, true);
    const doubledSchedule = (single.amortizationSchedule || []).map((row) => ({
      month: row.month,
      payment: row.payment * 2,
      principalPortion: row.principalPortion * 2,
      interestPortion: row.interestPortion * 2,
      remainingBalance: row.remainingBalance * 2,
    }));
    const annualFees = single.estimateMeta?.annualFeeInstallments?.map((f) => f * 2);
    const totalPayment = single.totalPaymentToman * 2;
    const totalInterest = single.totalInterestToman * 2;
    const monthlyPayment = single.monthlyPayment * 2;

    return {
      ...single,
      mode: "marriage",
      principalToman: perSpousePrincipal * 2,
      monthlyPayment,
      firstMonthPayment: single.firstMonthPayment !== undefined ? single.firstMonthPayment * 2 : undefined,
      lastMonthPayment: single.lastMonthPayment !== undefined ? single.lastMonthPayment * 2 : undefined,
      totalInterestToman: totalInterest,
      totalPaymentToman: totalPayment,
      interestToPaymentRatioPercent: totalPayment > 0 ? (totalInterest / totalPayment) * 100 : 0,
      amortizationSchedule: doubledSchedule,
      estimateMeta: single.estimateMeta
        ? {
            ...single.estimateMeta,
            contractCount: 2,
            regularMonthlyPayment: monthlyPayment,
            firstYearFeeInstallment:
              single.estimateMeta.firstYearFeeInstallment !== undefined
                ? single.estimateMeta.firstYearFeeInstallment * 2
                : undefined,
            annualFeeInstallments: annualFees,
            monthlyPaymentRial: toRial(monthlyPayment),
            totalPaymentRial: toRial(totalPayment),
            calculationBasis: `${single.estimateMeta.calculationBasis} (تجمیع ۲ قرارداد مستقل زوج و زوجه)`,
          }
        : undefined,
    };
  }

  let principal = 300_000_000;
  if (tier === "youth_350") principal = 350_000_000;
  if (tier === "veteran_600") principal = 600_000_000;
  if (tier === "veteran_700") principal = 700_000_000;

  const res = calculateQarzAlHasaneh(principal, 4, 120, qarzMethod, true);
  return {
    ...res,
    mode: "marriage",
    estimateMeta: res.estimateMeta
      ? {
          ...res.estimateMeta,
          contractCount: 1,
        }
      : undefined,
  };
}

/**
 * 6. Informational Overdue Payment Penalty (وجه التزام تأخیر تأدیه دین)
 * Implements CBI Circular 05/206775 (1405/08/11, approved 1405/07/28 by هیأت عالی بانک مرکزی):
 * - Legal base (Art. 9): "مانده بدهی (اعم از اصل و سود/فواید مترتبه)" from due date.
 * - Qarz-al-Hasaneh (Art. 9.5): fixed 12% annual simple daily rate (forgiveness cap 12% - contractFee, Art. 10 Note 2).
 * - Non-participatory commercial contracts (Art. 9.1 & Appendix Table):
 *   contractRate + 6 / 8 / 10 / 12 pp classified by 2 / 6 / 18 Solar Hijri calendar months
 *   (delegated to CBI Asset Classification Directive).
 *   * Without Jalali dates, day counts 0..59 are guaranteed <= 2 calendar months; >= 60 days is restricted (PENALTY_DATES_REQUIRED).
 *   * Beyond 2 calendar months (even with exact dates), Art. 9 does not unambiguously state retroactive vs
 *     bucket-progressive accrual; penaltyToman is returned as null with both labeled bounds (OQ-01).
 * - If penaltySpreadPercent is explicitly supplied as a number, honors it as a custom spread.
 */
function buildBaseDisclosure(penaltyBaseType: PenaltyBaseType): string {
  if (penaltyBaseType === "overdue_balance_principal_and_profit") {
    return "مبنای محاسبه: مانده بدهی سررسیدشده (اصل و سود/فواید مترتبه) مطابق ماده ۹ بخشنامه ۰۵/۲۰۶۷۷۵؛ بدون افزودن مجدد سود.";
  }
  if (penaltyBaseType === "principal_only") {
    return "توجه: صرفاً اصل بدهی وارد شده است؛ مطابق ماده ۹ بخشنامه ۰۵/۲۰۶۷۷۵ مبنای قانونی شامل «مانده بدهی (اعم از اصل و سود/فواید مترتبه)» است.";
  }
  return "توجه: مبلغ واردشده صرفاً یک قسط ماهانه است و ممکن است کمتر از کل «مانده بدهی (اصل و سود/فواید مترتبه)» موضوع ماده ۹ بخشنامه ۰۵/۲۰۶۷۷۵ باشد.";
}

export function calculateOverduePenalty(
  overdueInstallmentToman: number,
  contractRatePercent: number,
  lateDays: number,
  penaltySpreadPercent?: number,
  daysInYear: 365 | 366 = 365,
  options: OverduePenaltyOptions = {}
): OverduePenaltyResult {
  const safeOptions: OverduePenaltyOptions =
    options && typeof options === "object" && !Array.isArray(options) ? options : {};
  const rawAmtFinite = typeof overdueInstallmentToman === "number" && Number.isFinite(overdueInstallmentToman);
  const safeOverdue = rawAmtFinite ? Math.max(0, Math.round(overdueInstallmentToman)) : 0;
  const safeRate = typeof contractRatePercent === "number" && Number.isFinite(contractRatePercent)
    ? Math.max(0, contractRatePercent)
    : 0;
  const regBasis = "بخشنامه ۰۵/۲۰۶۷۷۵ بانک مرکزی (۱۴۰۵/۰۸/۱۱) — مصوب ۱۴۰۵/۰۷/۲۸ هیأت عالی";

  if (safeOptions.penaltyBaseType !== undefined && !isOneOf(VALID_PENALTY_BASE_TYPES, safeOptions.penaltyBaseType)) {
    return {
      overdueInstallmentToman: safeOverdue,
      overdueBaseAmountToman: safeOverdue,
      penaltyBaseType: "overdue_balance_principal_and_profit",
      baseDisclosure: buildBaseDisclosure("overdue_balance_principal_and_profit"),
      contractRatePercent: safeRate,
      penaltySpreadPercent: 0,
      effectivePenaltyRatePercent: 0,
      lateDays: 0,
      daysInYear: daysInYear === 366 ? 366 : 365,
      penaltyToman: null,
      penaltyTier: "custom_spread",
      totalDueWithPenaltyToman: null,
      isDefinitiveLegalAmount: false,
      penaltyCalculationStatus: "invalid_input",
      regulatoryBasis: regBasis,
      errorCode: "INVALID_PENALTY_BASE_TYPE",
      errorMessage: `نوع مبنای جریمه (penaltyBaseType) نامعتبر است. مقادیر مجاز: ${VALID_PENALTY_BASE_TYPES.join(", ")}`,
    };
  }
  const penaltyBaseType: PenaltyBaseType =
    safeOptions.penaltyBaseType ?? "overdue_balance_principal_and_profit";
  const baseDisclosure = buildBaseDisclosure(penaltyBaseType);
  const hasFullLegalBase = penaltyBaseType === "overdue_balance_principal_and_profit";

  if (safeOptions.contractType !== undefined && !isOneOf(VALID_CONTRACT_TYPES, safeOptions.contractType)) {
    return {
      overdueInstallmentToman: safeOverdue,
      overdueBaseAmountToman: safeOverdue,
      penaltyBaseType,
      baseDisclosure,
      contractRatePercent: safeRate,
      penaltySpreadPercent: 0,
      effectivePenaltyRatePercent: 0,
      lateDays: 0,
      daysInYear: daysInYear === 366 ? 366 : 365,
      penaltyToman: null,
      penaltyTier: "custom_spread",
      totalDueWithPenaltyToman: null,
      isDefinitiveLegalAmount: false,
      penaltyCalculationStatus: "invalid_input",
      regulatoryBasis: regBasis,
      errorCode: "INVALID_CONTRACT_TYPE",
      errorMessage: `نوع عقد بانکی (contractType) نامعتبر است. مقادیر مجاز: ${VALID_CONTRACT_TYPES.join(", ")}`,
    };
  }

  // Consistent contract inference across calculateEqualInstallments, calculateEarlySettlement,
  // and calculateOverduePenalty: omitted contractType defaults to qarz_al_hasaneh when rate <= 4%.
  const resolvedContractType: ContractType =
    penaltySpreadPercent === undefined
      ? resolveDefaultContractType(safeRate, safeOptions.contractType)
      : safeOptions.contractType ?? (safeRate <= MAX_QARZ_RATE_PERCENT ? "qarz_al_hasaneh" : "morabaha");

  if (daysInYear !== 365 && daysInYear !== 366) {
    return {
      overdueInstallmentToman: safeOverdue,
      overdueBaseAmountToman: safeOverdue,
      penaltyBaseType,
      baseDisclosure,
      contractRatePercent: safeRate,
      penaltySpreadPercent: 0,
      effectivePenaltyRatePercent: 0,
      lateDays: 0,
      daysInYear: 365,
      penaltyToman: null,
      penaltyTier: "custom_spread",
      totalDueWithPenaltyToman: null,
      isDefinitiveLegalAmount: false,
      penaltyCalculationStatus: "invalid_input",
      regulatoryBasis: regBasis,
      errorCode: "INVALID_DAYS_IN_YEAR",
      errorMessage: "مقدار روزهای سال (daysInYear) باید فقط ۳۶۵ یا ۳۶۶ باشد.",
    };
  }

  const hasAnyDate =
    safeOptions.dueDateJalali !== undefined || safeOptions.assessmentDateJalali !== undefined;
  let effectiveDays = lateDays;
  let parsedDue = null;
  let parsedAssess = null;
  let jalaliClass: ReturnType<typeof classifyJalaliOverdueTier> | null = null;

  if (hasAnyDate) {
    parsedDue = parseJalaliDate(safeOptions.dueDateJalali);
    parsedAssess = parseJalaliDate(safeOptions.assessmentDateJalali);
    if (!parsedDue || !parsedAssess) {
      return {
        overdueInstallmentToman: safeOverdue,
        overdueBaseAmountToman: safeOverdue,
        penaltyBaseType,
        baseDisclosure,
        contractRatePercent: safeRate,
        penaltySpreadPercent: 0,
        effectivePenaltyRatePercent: 0,
        lateDays: 0,
        daysInYear,
        penaltyToman: null,
        penaltyTier: "custom_spread",
        totalDueWithPenaltyToman: null,
        isDefinitiveLegalAmount: false,
        penaltyCalculationStatus: "invalid_input",
        regulatoryBasis: regBasis,
        errorCode: "INVALID_JALALI_DATE",
        errorMessage: "هر دو تاریخ شمسی سررسید و ارزیابی باید در قالب معتبر YYYY/MM/DD (سال ۱۳۵۰ تا ۱۴۵۰) وارد شوند.",
      };
    }
    const elapsed = diffJalaliDays(parsedDue, parsedAssess);
    if (elapsed < 0 || elapsed > 3650) {
      return {
        overdueInstallmentToman: safeOverdue,
        overdueBaseAmountToman: safeOverdue,
        penaltyBaseType,
        baseDisclosure,
        dueDateJalali: formatJalaliDate(parsedDue),
        assessmentDateJalali: formatJalaliDate(parsedAssess),
        contractRatePercent: safeRate,
        penaltySpreadPercent: 0,
        effectivePenaltyRatePercent: 0,
        lateDays: Math.max(0, elapsed),
        daysInYear,
        penaltyToman: null,
        penaltyTier: "custom_spread",
        totalDueWithPenaltyToman: null,
        isDefinitiveLegalAmount: false,
        penaltyCalculationStatus: "invalid_input",
        regulatoryBasis: regBasis,
        errorCode: elapsed < 0 ? "INVALID_JALALI_DATE" : "INVALID_LATE_DAYS",
        errorMessage:
          elapsed < 0
            ? "تاریخ ارزیابی نباید قبل از تاریخ سررسید باشد."
            : "فاصله بین تاریخ سررسید و ارزیابی نباید بیش از ۳۶۵۰ روز باشد.",
      };
    }
    if (!Number.isFinite(lateDays) || !Number.isInteger(lateDays) || lateDays < 0 || (lateDays > 0 && lateDays !== elapsed)) {
      const badMismatch = Number.isFinite(lateDays) && Number.isInteger(lateDays) && lateDays > 0 && lateDays !== elapsed;
      return {
        overdueInstallmentToman: safeOverdue,
        overdueBaseAmountToman: safeOverdue,
        penaltyBaseType,
        baseDisclosure,
        dueDateJalali: formatJalaliDate(parsedDue),
        assessmentDateJalali: formatJalaliDate(parsedAssess),
        contractRatePercent: safeRate,
        penaltySpreadPercent: 0,
        effectivePenaltyRatePercent: 0,
        lateDays: badMismatch ? lateDays : 0,
        daysInYear,
        penaltyToman: null,
        penaltyTier: "custom_spread",
        totalDueWithPenaltyToman: null,
        isDefinitiveLegalAmount: false,
        penaltyCalculationStatus: "invalid_input",
        regulatoryBasis: regBasis,
        errorCode: badMismatch ? "LATE_DAYS_DATE_MISMATCH" : "INVALID_LATE_DAYS",
        errorMessage: badMismatch
          ? `مقدار lateDays (${lateDays}) با فاصله واقعی تاریخ‌های شمسی (${elapsed} روز) مطابقت ندارد.`
          : "تعداد روز تأخیر باید عدد صحیح نامنفی باشد.",
      };
    }
    effectiveDays = elapsed;
    jalaliClass = classifyJalaliOverdueTier(parsedDue, parsedAssess);
  }

  if (!Number.isFinite(effectiveDays) || !Number.isInteger(effectiveDays) || effectiveDays < 0 || effectiveDays > 3650) {
    return {
      overdueInstallmentToman: safeOverdue,
      overdueBaseAmountToman: safeOverdue,
      penaltyBaseType,
      baseDisclosure,
      contractRatePercent: safeRate,
      penaltySpreadPercent: 0,
      effectivePenaltyRatePercent: 0,
      lateDays: 0,
      daysInYear,
      penaltyToman: null,
      penaltyTier: "custom_spread",
      totalDueWithPenaltyToman: null,
      isDefinitiveLegalAmount: false,
      penaltyCalculationStatus: "invalid_input",
      regulatoryBasis: regBasis,
      errorCode: "INVALID_LATE_DAYS",
      errorMessage: "تعداد روز تأخیر باید عدد صحیح بین ۰ تا ۳۶۵۰ روز باشد.",
    };
  }
  if (effectiveDays === 0) effectiveDays = 0; // Normalize -0 to +0

  if (
    !rawAmtFinite ||
    overdueInstallmentToman < 0 ||
    safeOverdue > MAX_PRINCIPAL_TOMAN ||
    !isSafeMonetary(safeOverdue) ||
    !isValidRate(contractRatePercent) ||
    (penaltySpreadPercent !== undefined && !isValidRate(penaltySpreadPercent, MAX_PENALTY_SPREAD_PERCENT))
  ) {
    const errCode =
      !rawAmtFinite || overdueInstallmentToman < 0 || safeOverdue > MAX_PRINCIPAL_TOMAN || !isSafeMonetary(safeOverdue)
        ? "INVALID_OVERDUE_AMOUNT"
        : !isValidRate(contractRatePercent)
        ? "INVALID_RATE"
        : "INVALID_PENALTY_SPREAD";
    return {
      overdueInstallmentToman: safeOverdue,
      overdueBaseAmountToman: safeOverdue,
      penaltyBaseType,
      baseDisclosure,
      dueDateJalali: parsedDue ? formatJalaliDate(parsedDue) : undefined,
      assessmentDateJalali: parsedAssess ? formatJalaliDate(parsedAssess) : undefined,
      contractRatePercent: safeRate,
      penaltySpreadPercent: 0,
      effectivePenaltyRatePercent: 0,
      lateDays: effectiveDays,
      daysInYear,
      penaltyToman: null,
      penaltyTier: "custom_spread",
      totalDueWithPenaltyToman: null,
      isDefinitiveLegalAmount: false,
      penaltyCalculationStatus: "invalid_input",
      regulatoryBasis: regBasis,
      errorCode: errCode,
      errorMessage:
        errCode === "INVALID_OVERDUE_AMOUNT"
          ? `مبلغ پایه جریمه باید عدد معتبر بین ۰ تا ${MAX_PRINCIPAL_TOMAN.toLocaleString("en-US")} تومان باشد.`
          : errCode === "INVALID_RATE"
          ? "نرخ قرارداد باید عددی بین ۰ تا ۱۰۰ درصد باشد."
          : `ضریب جریمه سفارشی باید عددی بین ۰ تا ${MAX_PENALTY_SPREAD_PERCENT} درصد باشد.`,
    };
  }
  if (
    safeOptions.contractType === "qarz_al_hasaneh" &&
    contractRatePercent > MAX_QARZ_RATE_PERCENT
  ) {
    return {
      overdueInstallmentToman: safeOverdue,
      overdueBaseAmountToman: safeOverdue,
      penaltyBaseType,
      baseDisclosure,
      dueDateJalali: parsedDue ? formatJalaliDate(parsedDue) : undefined,
      assessmentDateJalali: parsedAssess ? formatJalaliDate(parsedAssess) : undefined,
      contractRatePercent: safeRate,
      penaltySpreadPercent: 0,
      effectivePenaltyRatePercent: 0,
      lateDays: effectiveDays,
      daysInYear,
      penaltyToman: null,
      penaltyTier: "qarz_fixed_12",
      totalDueWithPenaltyToman: null,
      isDefinitiveLegalAmount: false,
      penaltyCalculationStatus: "invalid_input",
      regulatoryBasis: regBasis,
      errorCode: "QARZ_RATE_EXCEEDS_CBI_CAP",
      errorMessage: "سقف کارمزد قانونی تسهیلات قرض‌الحسنه طبق مصوبات بانک مرکزی حداکثر ۴ درصد سالانه است.",
    };
  }

  const decToNumber = (d: bigint): number => {
    const neg = d < BigInt(0);
    const abs = neg ? -d : d;
    const intPart = abs / DECIMAL_SCALE;
    const fracPart = (abs % DECIMAL_SCALE).toString().padStart(36, "0").replace(/0+$/, "");
    return Number(`${neg ? "-" : ""}${intPart}${fracPart ? `.${fracPart}` : ""}`);
  };

  if (overdueInstallmentToman === 0 || effectiveDays === 0) {
    const isQarzZero = resolvedContractType === "qarz_al_hasaneh" && penaltySpreadPercent === undefined;
    const qarzZeroCapDec = dSub(dFromNumber(12), dFromNumber(safeRate));
    const qarzZeroCap = qarzZeroCapDec > BigInt(0) ? decToNumber(qarzZeroCapDec) : 0;
    const zeroSpread = isQarzZero
      ? qarzZeroCap
      : Math.max(0, penaltySpreadPercent ?? 0);
    const zeroEffRate = isQarzZero
      ? 12
      : Math.max(0, safeRate + (penaltySpreadPercent ?? 0));
    return {
      overdueInstallmentToman: safeOverdue,
      overdueBaseAmountToman: safeOverdue,
      penaltyBaseType,
      baseDisclosure,
      dueDateJalali: parsedDue ? formatJalaliDate(parsedDue) : undefined,
      assessmentDateJalali: parsedAssess ? formatJalaliDate(parsedAssess) : undefined,
      classificationBasis: isQarzZero ? "qarz_flat_rate" : undefined,
      contractRatePercent: safeRate,
      penaltySpreadPercent: zeroSpread,
      effectivePenaltyRatePercent: zeroEffRate,
      forgivenessCapRatePercent: isQarzZero ? qarzZeroCap : undefined,
      lateDays: effectiveDays,
      daysInYear,
      penaltyToman: 0,
      penaltyTier: isQarzZero ? "qarz_fixed_12" : "current_delay_2m",
      totalDueWithPenaltyToman: safeOverdue,
      isDefinitiveLegalAmount: effectiveDays === 0 && hasFullLegalBase && overdueInstallmentToman > 0,
      penaltyCalculationStatus: "verified_within_scope",
      regulatoryBasis: regBasis,
    };
  }

  const denom = dFromNumber(100 * daysInYear);
  const amountDec = dFromNumber(safeOverdue);
  const contractRateDec = dFromNumber(contractRatePercent);

  // Explicit custom spread caller override (preserves legacy unit-test/custom formula compatibility)
  if (penaltySpreadPercent !== undefined) {
    const effectiveRateDec = dAdd(contractRateDec, dFromNumber(penaltySpreadPercent));
    const effectiveRate = decToNumber(effectiveRateDec);
    const penaltyToman = dRoundInt(
      dDiv(dMul(dMul(amountDec, effectiveRateDec), dFromNumber(effectiveDays)), denom)
    );
    if (!isSafeMonetary(penaltyToman) || !isSafeMonetary(safeOverdue + penaltyToman)) {
      return {
        overdueInstallmentToman: safeOverdue,
        overdueBaseAmountToman: safeOverdue,
        penaltyBaseType,
        baseDisclosure,
        dueDateJalali: parsedDue ? formatJalaliDate(parsedDue) : undefined,
        assessmentDateJalali: parsedAssess ? formatJalaliDate(parsedAssess) : undefined,
        contractRatePercent,
        penaltySpreadPercent,
        effectivePenaltyRatePercent: effectiveRate,
        lateDays: effectiveDays,
        daysInYear,
        penaltyToman: null,
        penaltyTier: "custom_spread",
        totalDueWithPenaltyToman: null,
        isDefinitiveLegalAmount: false,
        penaltyCalculationStatus: "invalid_input",
        regulatoryBasis: "محاسبه با ضریب جریمه سفارشی کاربر",
        errorCode: "MONETARY_OVERFLOW",
        errorMessage: "نتیجه محاسبه جریمه از محدوده عدد صحیح امن ریالی فراتر می‌رود.",
      };
    }
    return {
      overdueInstallmentToman: safeOverdue,
      overdueBaseAmountToman: safeOverdue,
      penaltyBaseType,
      baseDisclosure,
      dueDateJalali: parsedDue ? formatJalaliDate(parsedDue) : undefined,
      assessmentDateJalali: parsedAssess ? formatJalaliDate(parsedAssess) : undefined,
      classificationBasis: "custom_spread",
      contractRatePercent,
      penaltySpreadPercent,
      effectivePenaltyRatePercent: effectiveRate,
      forgivenessCapRatePercent: penaltySpreadPercent,
      lateDays: effectiveDays,
      daysInYear,
      penaltyToman,
      penaltyTier: "custom_spread",
      totalDueWithPenaltyToman: safeOverdue + penaltyToman,
      isDefinitiveLegalAmount: false,
      penaltyCalculationStatus: "verified_within_scope",
      regulatoryBasis: "محاسبه با ضریب جریمه سفارشی کاربر",
    };
  }

  // CBI Circular 05/206775 Art. 9.5: Qarz-al-Hasaneh fixed 12% (independent of month boundaries)
  if (resolvedContractType === "qarz_al_hasaneh") {
    const fixedRate = 12;
    const penaltyToman = dRoundInt(
      dDiv(dMul(dMul(amountDec, dFromNumber(fixedRate)), dFromNumber(effectiveDays)), denom)
    );
    const forgivenessCapDec = dSub(dFromNumber(fixedRate), contractRateDec);
    const forgivenessCap = forgivenessCapDec > BigInt(0) ? decToNumber(forgivenessCapDec) : 0;
    const leapNote = jalaliClass?.spansLeapYear
      ? `بازه انتخابی با سال کبیسه هم‌پوشانی دارد؛ محاسبه بر مبنای ${daysInYear} روز انجام شده است.`
      : undefined;
    return {
      overdueInstallmentToman: safeOverdue,
      overdueBaseAmountToman: safeOverdue,
      penaltyBaseType,
      baseDisclosure,
      dueDateJalali: parsedDue ? formatJalaliDate(parsedDue) : undefined,
      assessmentDateJalali: parsedAssess ? formatJalaliDate(parsedAssess) : undefined,
      classificationBasis: "qarz_flat_rate",
      contractRatePercent,
      penaltySpreadPercent: forgivenessCap,
      effectivePenaltyRatePercent: fixedRate,
      forgivenessCapRatePercent: forgivenessCap,
      lateDays: effectiveDays,
      daysInYear,
      penaltyToman,
      progressivePenaltyToman: penaltyToman,
      penaltyTier: "qarz_fixed_12",
      totalDueWithPenaltyToman: safeOverdue + penaltyToman,
      isDefinitiveLegalAmount: hasFullLegalBase,
      penaltyCalculationStatus: "verified_within_scope",
      regulatoryBasis: "بخشنامه ۰۵/۲۰۶۷۷۵ بانک مرکزی (۱۴۰۵/۰۸/۱۱)، بند ۹-۵ — نرخ مقطوع ۱۲٪ قرض‌الحسنه",
      uncertaintyNote: leapNote,
    };
  }

  // Commercial non-participatory (Art. 9.1 & Appendix Table + Asset Classification Directive):
  // Exact classification requires 2 / 6 / 18 Solar Hijri calendar months. Without dates,
  // only 0..59 elapsed days are mathematically guaranteed <= 2 Jalali months in every year.
  if (!jalaliClass && effectiveDays >= 60) {
    return {
      overdueInstallmentToman: safeOverdue,
      overdueBaseAmountToman: safeOverdue,
      penaltyBaseType,
      baseDisclosure,
      classificationBasis: "dates_required",
      contractRatePercent,
      penaltySpreadPercent: 0,
      effectivePenaltyRatePercent: 0,
      lateDays: effectiveDays,
      daysInYear,
      penaltyToman: null,
      penaltyTier: "current_delay_2m",
      totalDueWithPenaltyToman: null,
      isDefinitiveLegalAmount: false,
      penaltyCalculationStatus: "restricted_dates_required",
      regulatoryBasis: regBasis,
      errorCode: "PENALTY_DATES_REQUIRED",
      errorMessage:
        "مطابق ماده ۹ بخشنامه ۰۵/۲۰۶۷۷۵ و دستورالعمل طبقه‌بندی دارایی‌ها، طبقات تأخیر بر اساس ۲، ۶ و ۱۸ ماه تقویمی شمسی (و نه ۶۰، ۱۸۰ یا ۵۴۰ روز ثابت) تعیین می‌شوند. برای تأخیر ۶۰ روز و بیشتر، ارسال تاریخ سررسید و ارزیابی شمسی (dueDateJalali و assessmentDateJalali) الزامی است.",
    };
  }

  const tier: OverduePenaltyTier = jalaliClass ? jalaliClass.tier : "current_delay_2m";
  let spread = 6;
  if (tier === "doubtful_18m_plus") spread = 12;
  else if (tier === "past_due_6_18m") spread = 10;
  else if (tier === "overdue_2_6m") spread = 8;

  const effectiveRateDec = dAdd(contractRateDec, dFromNumber(spread));
  const effectiveRate = decToNumber(effectiveRateDec);
  const retroactivePenalty = dRoundInt(
    dDiv(dMul(dMul(amountDec, effectiveRateDec), dFromNumber(effectiveDays)), denom)
  );

  // Within <= 2 calendar months, retroactive and progressive are identical (+6 pp)
  if (tier === "current_delay_2m") {
    const leapNote = jalaliClass?.spansLeapYear
      ? `بازه انتخابی با سال کبیسه هم‌پوشانی دارد؛ محاسبه بر مبنای ${daysInYear} روز انجام شده است.`
      : undefined;
    return {
      overdueInstallmentToman: safeOverdue,
      overdueBaseAmountToman: safeOverdue,
      penaltyBaseType,
      baseDisclosure,
      dueDateJalali: parsedDue ? formatJalaliDate(parsedDue) : undefined,
      assessmentDateJalali: parsedAssess ? formatJalaliDate(parsedAssess) : undefined,
      classificationBasis: jalaliClass
        ? "jalali_calendar_months"
        : "within_2_jalali_months_guaranteed",
      contractRatePercent,
      penaltySpreadPercent: spread,
      effectivePenaltyRatePercent: effectiveRate,
      forgivenessCapRatePercent: spread,
      lateDays: effectiveDays,
      daysInYear,
      penaltyToman: retroactivePenalty,
      progressivePenaltyToman: retroactivePenalty,
      penaltyTier: tier,
      totalDueWithPenaltyToman: safeOverdue + retroactivePenalty,
      isDefinitiveLegalAmount: hasFullLegalBase,
      penaltyCalculationStatus: "verified_within_scope",
      regulatoryBasis: regBasis,
      uncertaintyNote: leapNote,
    };
  }

  // > 2 calendar months: exact Jalali bucket-progressive lower bound vs retroactive upper bound (OQ-01).
  // Because Art. 9 does not unambiguously certify a single interpretation for public use,
  // penaltyToman and totalDueWithPenaltyToman are returned as null.
  const [b1Days, b2Days, b3Days, b4Days] = jalaliClass!.bucketDays;
  const weightedRateDaysDec = dAdd(
    dAdd(
      dMul(dAdd(contractRateDec, dFromNumber(6)), dFromNumber(b1Days)),
      dMul(dAdd(contractRateDec, dFromNumber(8)), dFromNumber(b2Days))
    ),
    dAdd(
      dMul(dAdd(contractRateDec, dFromNumber(10)), dFromNumber(b3Days)),
      dMul(dAdd(contractRateDec, dFromNumber(12)), dFromNumber(b4Days))
    )
  );
  const progressivePenaltyToman = dRoundInt(
    dDiv(dMul(amountDec, weightedRateDaysDec), denom)
  );

  const leapSuffix = jalaliClass!.spansLeapYear
    ? ` بازه شامل سال کبیسه است و مخرج محاسبه ${daysInYear} روز لحاظ شده است.`
    : "";

  return {
    overdueInstallmentToman: safeOverdue,
    overdueBaseAmountToman: safeOverdue,
    penaltyBaseType,
    baseDisclosure,
    dueDateJalali: parsedDue ? formatJalaliDate(parsedDue) : undefined,
    assessmentDateJalali: parsedAssess ? formatJalaliDate(parsedAssess) : undefined,
    classificationBasis: "jalali_calendar_months",
    contractRatePercent,
    penaltySpreadPercent: spread,
    effectivePenaltyRatePercent: effectiveRate,
    forgivenessCapRatePercent: spread,
    lateDays: effectiveDays,
    daysInYear,
    penaltyToman: null,
    retroactiveUpperBoundToman: retroactivePenalty,
    progressivePenaltyToman,
    penaltyTier: tier,
    totalDueWithPenaltyToman: null,
    isDefinitiveLegalAmount: false,
    penaltyCalculationStatus: "qualified_estimate_unresolved_art9",
    regulatoryBasis: regBasis,
    uncertaintyNote: `ماده ۹ بخشنامه ۰۵/۲۰۶۷۷۵ نرخ‌های پلکانی (+۶/+۸/+۱۰/+۱۲ واحد درصد) را بر مبنای ۲، ۶ و ۱۸ ماه تقویمی ابلاغ کرده است، اما برای تأخیر بیش از ۲ ماه، کران پایین بازه‌ای (progressivePenaltyToman) و کران بالای عطف‌به‌ماسبق از روز اول (retroactiveUpperBoundToman) جداگانه ارائه شده‌اند و هیچ‌یک به‌عنوان مبلغ قطعی قانونی اعلام نشده است.${leapSuffix}`,
  };
}
