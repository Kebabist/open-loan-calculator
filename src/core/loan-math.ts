/**
 * Central Bank of Iran (CBI) Contract-Separated Financial & Loan Calculation Engine
 *
 * Uses 36-decimal BigInt fixed-point arithmetic (decimal.ts) and explicitly separates
 * Iranian banking contract rules:
 * 1. Qarz-al-Hasaneh (قرض‌الحسنه):
 *    - "annual_11m": Traditional CBI 11-month principal + annual upfront fee schedule
 *      (used by Marriage Loan ve.cbi.ir and Bank Mehr Iran traditional schedules)
 *    - "equal_monthly": Equal monthly declining-balance schedule (Bank Resalat & CBI-approved
 *      equal-installment Qarz-al-Hasaneh plans)
 * 2. Commercial Non-Participatory Contracts (مرابحه، فروش اقساطی، جعاله):
 *    - Equal monthly reducing-balance annuity up to CBI 23% ceiling (Circular 280373/01)
 * 3. Stepped Installments (اقساط پلکانی - GPM):
 *    - Present-value stepped schedule with CBI negative-amortization guard
 * 4. Early Settlement (تسویه پیش از موعد):
 *    - Commercial: >= 90% rebate of implicit unearned profit (CBI Circular 00/256068, 1400/09/04)
 *    - Qarz-al-Hasaneh: 100% waiver of future fees (CBI Qarz-al-Hasaneh Directive)
 * 5. Overdue Penalty (وجه التزام تأخیر تأدیه):
 *    - CBI Circular 05/206775 (1405/08/11, approved by هیأت عالی بانک مرکزی):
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

function buildZeroResult(
  mode: LoanMode,
  principalToman: number,
  annualRatePercent: number,
  termMonths: number,
  contractType: ContractType,
  errorCode?: string,
  errorMessage?: string
): LoanCalculationResult {
  return {
    mode,
    contractType,
    principalToman,
    annualRatePercent,
    termMonths,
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
  if (explicit) return explicit;
  return annualRatePercent <= 4 ? "qarz_al_hasaneh" : "morabaha";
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
  if (!Number.isFinite(principalToman) || principalToman < 1 || !Number.isInteger(termMonths) || termMonths <= 0) {
    return buildZeroResult(
      "equal",
      principalToman,
      annualRatePercent,
      termMonths,
      contractType,
      !Number.isFinite(principalToman) || principalToman < 1 ? "INVALID_PRINCIPAL" : "INVALID_TERM",
      !Number.isFinite(principalToman) || principalToman < 1
        ? "مبلغ اصل وام باید حداقل ۱ تومان و عددی معتبر باشد."
        : "تعداد ماه‌های بازپرداخت باید عدد صحیح مثبت باشد."
    );
  }
  if (!Number.isFinite(annualRatePercent) || annualRatePercent < 0 || annualRatePercent > 100) {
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

  const principalInt = Math.round(principalToman);
  const ZERO = BigInt(0);
  const pDec = dFromNumber(principalInt);
  const annualRateDec = dFromNumber(annualRatePercent);
  const twelveHundredDec = dFromNumber(1200);
  const rDec = annualRatePercent === 0 ? ZERO : dDiv(annualRateDec, twelveHundredDec);
  const onePlusR = dAdd(DECIMAL_SCALE, rDec);
  const factor = rDec === ZERO ? DECIMAL_SCALE : dPow(onePlusR, termMonths);

  // 0% zero-rate schedule (also safely handles positive rates that underflow to 0 at 36-decimal monthly scale)
  if (annualRatePercent === 0 || rDec === ZERO || factor === DECIMAL_SCALE) {
    const rateUnderflowed = annualRatePercent > 0;
    const basePayment = Math.round(principalInt / termMonths);
    let balance = principalInt;
    let totalPayment = 0;
    let lastPayment = 0;
    const schedule: AmortizationRow[] = [];

    for (let m = 1; m <= termMonths; m++) {
      const isLast = m === termMonths;
      const principalForMonth = isLast ? balance : Math.min(balance, basePayment);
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

    const monthlyDisplay = termMonths === 1 ? principalInt : basePayment;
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
      (nominalMonthlyPayment > 0 && Math.abs(lastPayment - nominalMonthlyPayment) * 4 > nominalMonthlyPayment))
  ) {
    const blocked = buildZeroResult(
      "equal",
      principalInt,
      annualRatePercent,
      termMonths,
      contractType,
      "INTEGER_ROUNDING_UNREPRESENTABLE",
      "به دلیل انباشت خطای گردکردن عدد صحیح تومان در این ترکیب مبلغ، نرخ سود و مدت بازپرداخت، اقساط مساوی به تسویه زودهنگام یا انحراف بیش از ۲۵٪ در قسط پایانی منجر می‌شود. نرخ، مدت بازپرداخت یا مبلغ را اصلاح کنید."
    );
    blocked.qarzMethod = qarzMethod;
    return blocked;
  }

  const displayedMonthly = termMonths === 1 ? totalPayment : nominalMonthlyPayment;

  const basisLabel =
    contractType === "qarz_al_hasaneh"
      ? "قرض‌الحسنه با اقساط مساوی ماهانه و کارمزد بر مانده بدهی (مدل بانک رسالت / مصوب ۱۴۰۲)"
      : "عقد غیرمشارکتی (مرابحه / فروش اقساطی) با سود بر مانده بدهی (بخشنامه ۲۸۰۳۷۳/۰۱)";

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
    },
  };
}

/**
 * 1A. Qarz-al-Hasaneh Calculation (قرض‌الحسنه)
 * Strictly enforces <= 4% CBI ceiling and distinguishes:
 * - "annual_11m": CBI traditional 11-month principal + annual fee in month 1, 13, 25...
 *   Verified for full-year multiples (CBI Circular 88/233294, 1388/11/06). Partial trailing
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
  if (!Number.isFinite(principalToman) || principalToman < 1 || !Number.isInteger(termMonths) || termMonths <= 0) {
    return buildZeroResult(
      "equal",
      principalToman,
      annualFeePercent,
      termMonths,
      "qarz_al_hasaneh",
      !Number.isFinite(principalToman) || principalToman < 1 ? "INVALID_PRINCIPAL" : "INVALID_TERM",
      !Number.isFinite(principalToman) || principalToman < 1
        ? "مبلغ اصل وام باید حداقل ۱ تومان و عددی معتبر باشد."
        : "تعداد ماه‌های بازپرداخت باید عدد صحیح مثبت باشد."
    );
  }
  if (!Number.isFinite(annualFeePercent) || annualFeePercent < 0 || annualFeePercent > 4) {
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

  const isPartialYear = termMonths % 12 !== 0;
  if (isPartialYear && options.partialYearPolicy === "restrict") {
    const blocked = buildZeroResult(
      "equal",
      principalToman,
      annualFeePercent,
      termMonths,
      "qarz_al_hasaneh",
      "ANNUAL_11M_PARTIAL_YEAR_UNVERIFIED",
      "روش ۱۱ ماهه (بخشنامه ۸۸/۲۳۳۲۹۴) فقط برای مضرب‌های کامل ۱۲ ماه (۱۲، ۲۴، ۳۶، ۴۸، ۶۰، ۱۲۰ ماه) تأیید شده است. برای دوره غیرمضرب ۱۲، الگوی رسمی بانک‌ها برای کارمزد دوره پایانی تأیید نشده است؛ از مضرب ۱۲ ماه یا روش اقساط مساوی ماهانه استفاده کنید."
    );
    blocked.qarzMethod = "annual_11m";
    if (blocked.estimateMeta) {
      blocked.estimateMeta.qarzMethod = "annual_11m";
      blocked.estimateMeta.scheduleVerificationStatus = "restricted_unverified";
      blocked.estimateMeta.isBankSpecificSchedule = false;
    }
    return blocked;
  }

  // Traditional CBI 11-Month Annual-Fee-First ("annual_11m")
  const principalInt = Math.round(principalToman);
  const feeRateDec = dDiv(dFromNumber(annualFeePercent), dFromNumber(100));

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
      // CBI Qarz-al-Hasaneh Directive: annual fee applies to remaining principal; never charge fee on a zero-balance loan.
      // Multiply before dividing to avoid repeating-decimal truncation at half-Toman boundaries (e.g., 125 * 33 / 66)
      if (remainingBalance <= 0) {
        interestForMonth = 0;
      } else {
        const remainingPrincipalMonths = principalCount - principalMonthsPaid;
        const exactBlockStartPrincipal =
          principalMonthsPaid === 0
            ? dFromNumber(principalInt)
            : dDiv(
                dMul(dFromNumber(principalInt), dFromNumber(remainingPrincipalMonths)),
                dFromNumber(principalCount)
              );
        const periodRatio = dDiv(dFromNumber(blockLen), dFromNumber(12));
        interestForMonth = dRoundInt(dMul(dMul(exactBlockStartPrincipal, feeRateDec), periodRatio));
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

  const uncertainties: string[] = [];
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
        : "قرض‌الحسنه سنتی بانک مرکزی (بخشنامه ۸۸/۲۳۳۲۹۴ — روش ۱۱ ماهه): ۱۱ قسط اصل وام در سال + ۱ قسط کارمزد سالانه در ماه اول هر سال",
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
      : includeScheduleOrOptions;

  const includeSchedule = Boolean(opts.includeSchedule);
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
  if (!Number.isFinite(principalToman) || principalToman < 1 || !Number.isInteger(termMonths) || termMonths <= 0) {
    return buildZeroResult(
      "stepped",
      principalToman,
      annualRatePercent,
      termMonths,
      contractType,
      !Number.isFinite(principalToman) || principalToman < 1 ? "INVALID_PRINCIPAL" : "INVALID_TERM",
      !Number.isFinite(principalToman) || principalToman < 1
        ? "مبلغ اصل وام باید حداقل ۱ تومان و عددی معتبر باشد."
        : "تعداد ماه‌های بازپرداخت باید عدد صحیح مثبت باشد."
    );
  }
  if (!Number.isFinite(annualRatePercent) || annualRatePercent < 0 || annualRatePercent > 100) {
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
  if (!Number.isFinite(annualStepPercent) || annualStepPercent < 0 || annualStepPercent > 50) {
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

  const principalInt = Math.round(principalToman);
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
      if (annualRatePercent > 0 && balance > 0 && principalForMonth === 0) {
        zeroPrincipalStall = true;
      }
      paymentForMonth = principalForMonth + interestForMonth;
    }

    balance -= principalForMonth;
    if (annualRatePercent > 0 && !isLast && balance === 0) {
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
    annualRatePercent > 0 &&
    termMonths > 1 &&
    (zeroPrincipalStall ||
      earlyPayoff ||
      (lastScheduledPayment > 0 && Math.abs(lastMonthPayment - lastScheduledPayment) * 4 > lastScheduledPayment))
  ) {
    return buildZeroResult(
      "stepped",
      principalInt,
      annualRatePercent,
      termMonths,
      contractType,
      "INTEGER_ROUNDING_UNREPRESENTABLE",
      "به دلیل انباشت خطای گردکردن عدد صحیح تومان در این ترکیب مبلغ، نرخ سود، پلکان و مدت بازپرداخت، برنامه اقساط به تسویه زودهنگام یا انحراف بیش از ۲۵٪ در قسط پایانی منجر می‌شود. نرخ، مدت بازپرداخت یا مبلغ را اصلاح کنید."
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
    },
  };
}

/**
 * 3. Early Settlement (تسویه پیش از موعد)
 * - Commercial non-participatory (CBI Circular 00/256068, 1400/09/04): >= 90% rebate of future
 *   implicit profit, strictly conditional on >= 1 full installment AND >= 1 calendar month early.
 * - Qarz-al-Hasaneh (CBI Qarz-al-Hasaneh Directive): 100% waiver of future uncollected fees.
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
  const contractType = resolveDefaultContractType(annualRatePercent, options.contractType);
  if (!Number.isFinite(principalToman) || principalToman < 1) {
    return buildZeroResult(
      "early_settlement",
      principalToman,
      annualRatePercent,
      termMonths,
      contractType,
      "INVALID_PRINCIPAL",
      "مبلغ اصل وام باید حداقل ۱ تومان و عددی معتبر باشد."
    );
  }
  if (!Number.isInteger(termMonths) || termMonths <= 1) {
    return buildZeroResult(
      "early_settlement",
      principalToman,
      annualRatePercent,
      termMonths,
      contractType,
      "INVALID_SETTLED_MONTH",
      "محاسبه تسویه پیش از موعد نیازمند دوره بازپرداخت حداقل ۲ ماهه است."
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

  const hasAnyDate = options.paymentDateJalali !== undefined || options.nextDueDateJalali !== undefined;
  let paymentDate = null;
  let nextDueDate = null;
  if (hasAnyDate) {
    paymentDate = parseJalaliDate(options.paymentDateJalali);
    nextDueDate = parseJalaliDate(options.nextDueDateJalali);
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
    qarzMethod: options.qarzMethod,
    partialYearPolicy: options.partialYearPolicy,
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
        "کارمزد دوره‌های آتیِ وصول‌نشده در تسویه یکجا قابل مطالبه نیست (دستورالعمل قرض‌الحسنه بانک مرکزی؛ مشمول قاعده ۹۰٪ تجاری نیست).",
        ...(standardCalc.qarzMethod === "annual_11m"
          ? ["در الگوی ۱۱ ماهه، وضعیت استرداد یا تخفیف کارمزد وصول‌شده سال جاری تابع سیاست رسمی بانک عامل است."]
          : []),
      ]
    : [
        "مبلغ پرداختی باید حداقل معادل یک قسط کامل باشد (بخشنامه ۰۰/۲۵۶۰۶۸ مورخ ۱۴۰۰/۰۹/۰۴).",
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
        `بابت ${ineligibleCount} قسط با فاصله کمتر از یک ماه تقویمی شمسی (فرض محافظه‌کارانه برای شرط «یک ماه» بخشنامه ۰۰/۲۵۶۰۶۸) تا سررسید، کف بخشودگی ۹۰٪ اعمال نشده است.`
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
        : "تسویه پیش از موعد عقود غیرمشارکتی (بخشنامه ۰۰/۲۵۶۰۶۸ مورخ ۱۴۰۰/۰۹/۰۴): حداقل ۹۰٪ بخشودگی سود مستتر اقساط مشمول (مدل محافظه‌کارانه: دقیقاً کف ۹۰٪)",
      uncertainties,
    },
  };
}

/**
 * 4. Marriage Loan Presets (وام ازدواج ۳۰۰ و ۳۵۰ میلیون تومانی مصوب بودجه ۱۴۰۵)
 * Rate: 4% Qarz-al-Hasaneh, Term: 120 Months (10 Years)
 * Defaults to CBI traditional 11-month schedule (110 principal months + 10 annual fee months).
 * Couple tiers aggregate 2 separate individual contracts (per ve.cbi.ir); veteran tiers model 1 contract (2x cap).
 */
export function calculateMarriageLoan(
  tier: MarriageTier = "standard_300",
  qarzMethod: QarzMethod = "annual_11m"
): LoanCalculationResult {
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
  const safeOverdue = Math.max(0, Math.round(overdueInstallmentToman || 0));
  const safeRate = Math.max(0, contractRatePercent || 0);
  const penaltyBaseType: PenaltyBaseType =
    options.penaltyBaseType ?? "overdue_balance_principal_and_profit";
  const baseDisclosure = buildBaseDisclosure(penaltyBaseType);
  const hasFullLegalBase = penaltyBaseType === "overdue_balance_principal_and_profit";
  const regBasis = "بخشنامه ۰۵/۲۰۶۷۷۵ بانک مرکزی (۱۴۰۵/۰۸/۱۱) — مصوب ۱۴۰۵/۰۷/۲۸ هیأت عالی";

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
    options.dueDateJalali !== undefined || options.assessmentDateJalali !== undefined;
  let effectiveDays = lateDays;
  let parsedDue = null;
  let parsedAssess = null;
  let jalaliClass: ReturnType<typeof classifyJalaliOverdueTier> | null = null;

  if (hasAnyDate) {
    parsedDue = parseJalaliDate(options.dueDateJalali);
    parsedAssess = parseJalaliDate(options.assessmentDateJalali);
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
    !Number.isFinite(overdueInstallmentToman) ||
    overdueInstallmentToman < 0 ||
    !Number.isFinite(contractRatePercent) ||
    contractRatePercent < 0 ||
    (penaltySpreadPercent !== undefined && (!Number.isFinite(penaltySpreadPercent) || penaltySpreadPercent < 0))
  ) {
    const errCode =
      !Number.isFinite(overdueInstallmentToman) || overdueInstallmentToman < 0
        ? "INVALID_OVERDUE_AMOUNT"
        : !Number.isFinite(contractRatePercent) || contractRatePercent < 0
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
      errorMessage: "مبلغ پایه جریمه، نرخ قرارداد یا ضریب جریمه نامعتبر است.",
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
    const isQarzZero = options.contractType === "qarz_al_hasaneh" && penaltySpreadPercent === undefined;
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
      penaltyTier: options.contractType === "qarz_al_hasaneh" ? "qarz_fixed_12" : "current_delay_2m",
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
  if (options.contractType === "qarz_al_hasaneh") {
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
