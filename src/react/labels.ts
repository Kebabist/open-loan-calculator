import type { LoanMode, MarriageTier, QarzMethod } from "../core/loan-math.js";

export interface CalculatorLabels {
  containerAriaLabel: string;
  headerTitle: string;
  headerSubtitle: string;
  headerBadge: string;
  tablistAriaLabel: string;
  tabs: Record<LoanMode, string>;
  marriageNoticeTitle: string;
  marriageNoticeBody: string;
  marriageTierLabel: string;
  marriageTiers: Record<MarriageTier, { title: string; desc: string }>;
  marriageMethodLabel: string;
  qarzMethods: Record<QarzMethod, string>;
  amountLabel: string;
  amountAriaLabel: string;
  amountSliderAriaLabel: string;
  amountEmptyHint: string;
  amountPresetSuffix: string;
  amountMinLabel: string;
  amountMaxLabel: string;
  rateLabel: string;
  rateAriaLabel: string;
  rateUnit: string;
  rateCeilingWarning: string;
  contractSelectorLabel: string;
  qarzEqualMonthlyOption: string;
  qarzAnnual11mOption: string;
  morabahaPreferentialOption: string;
  termLabel: string;
  termAriaLabel: string;
  termUnit: string;
  yearsUnit: string;
  termPresetSuffix: string;
  setNearestMultiplePrefix: string;
  setNearestMultipleSuffix: string;
  switchToEqualMonthly: string;
  illustrativeCheckboxLabel: string;
  steppedLabel: string;
  steppedSuffix: string;
  steppedButtonSuffix: string;
  settlementMonthLabel: string;
  settlementSliderAriaLabel: string;
  settlementInstallmentWord: string;
  settlementOfWord: string;
  settlementQarzNote: string;
  settlementCommercialNote: string;
  resultsHeading: string;
  steppedFirstYearLabel: string;
  steppedLastYearLabel: string;
  settlementPayablePrefix: string;
  settlementAtInstallmentWord: string;
  settlementQarzWaiverPrefix: string;
  settlementCommercialRebatePrefix: string;
  settlementRemainingPrincipalLabel: string;
  settlementQarzRetainedLabel: string;
  settlementCommercialRetainedLabel: string;
  settlementAlreadyCollectedFeeLabel: string;
  settlementCommercialFootnote: string;
  annual11mMonthlyLabel: string;
  coupleContractsSuffix: string;
  equivalentLabel: string;
  monthsDurationWord: string;
  annual11mFirstFeeLabel: string;
  annual11mFeeDecayNote: string;
  standardMonthlyLabel: string;
  coupleParenthesisSuffix: string;
  inWord: string;
  earlySettlementBaselineHeading: string;
  ledgerPrincipalLabel: string;
  ledgerTotalInterestEarly: string;
  ledgerTotalFeeQarz: string;
  ledgerTotalProfitCommercial: string;
  ledgerTotalPaymentEarly: string;
  ledgerTotalPayment: string;
  meterPrincipalWord: string;
  meterFeeWord: string;
  meterProfitWord: string;
  varianceHeading: string;
  bankVarianceNoteOverride?: string;
  overduePenaltyNote: string;
  applyButtonLabel: string;
  scheduleToggleAnnual: string;
  scheduleToggleStepped: string;
  scheduleToggleStandard: string;
  annualFeeTableHeading: string;
  annualFeeColYear: string;
  annualFeeColDueMonth: string;
  annualFeeColStartBalance: string;
  annualFeeColFee: string;
  annualFeeTotalLabel: string;
  yearWord: string;
  monthWord: string;
  steppedSummaryHeading: string;
  steppedColYear: string;
  steppedColRange: string;
  steppedColPayment: string;
  rangeToWord: string;
  monthlyTableHeadingPrefix: string;
  monthlyTableHeadingSuffix: string;
  monthlyColMonth: string;
  monthlyColPayment: string;
  monthlyColPrincipal: string;
  monthlyColFee: string;
  monthlyColProfit: string;
  monthlyColBalance: string;
  settlementCutoffTag: string;
  errorFallbackTitle: string;
  errorTitles: Record<string, string>;
  errorMessages?: Record<string, string>;
  uncertaintyFallbackNote?: string;
  announcementErrorPrefix: string;
  announcementMonthlyLabel: string;
  announcementTotalLabel: string;
}

export const faIRLabels: CalculatorLabels = {
  containerAriaLabel: "محاسبه‌گر جامع تسهیلات بانکی و اقساط",
  headerTitle: "محاسبه‌گر جامع اقساط تسهیلات بانکی",
  headerSubtitle: "برآورد قراردادی اقساط • تفکیک قرض‌الحسنه، مرابحه و فروش اقساطی",
  headerBadge: "ضوابط قراردادی بانک مرکزی",
  tablistAriaLabel: "نوع محاسبه تسهیلات",
  tabs: {
    equal: "اقساط معمولی",
    stepped: "اقساط پلکانی",
    early_settlement: "تسویه زودتر",
    marriage: "وام ازدواج",
  },
  marriageNoticeTitle: "وام قرض‌الحسنه ازدواج (سهمیه‌های گزارش‌شده ۱۴۰۵):",
  marriageNoticeBody:
    "کارمزد ۴٪ سالانه با بازپرداخت ۱۰ ساله (۱۲۰ ماه)؛ در الگوی سنتی بانک مرکزی، ۱۱۰ قسط ماهانه اصل وام و ۱۰ قسط کارمزد در ماه اول هر سال دریافت می‌شود. در سهمیه زوجین، محاسبه بر مبنای تجمیع ۲ قرارداد مستقل انجام می‌شود.",
  marriageTierLabel: "انتخاب سقف تسهیلات ازدواج:",
  marriageTiers: {
    standard_300: { title: "۳۰۰ میلیون تومان", desc: "هر یک از زوجین (۱ قرارداد)" },
    youth_350: { title: "۳۵۰ میلیون تومان", desc: "زوج زیر ۲۵ یا زوجه ۲۳" },
    couple_600: { title: "۶۰۰ میلیون تومان", desc: "مجموع ۲ قرارداد عادی" },
    couple_700: { title: "۷۰۰ میلیون تومان", desc: "مجموع ۲ قرارداد جوان" },
    veteran_600: { title: "۶۰۰ میلیون (ایثارگر)", desc: "۱ قرارداد — ۲ برابر پایه" },
    veteran_700: { title: "۷۰۰ میلیون (ایثارگر)", desc: "۱ قرارداد — ۲ برابر جوان" },
  },
  marriageMethodLabel: "الگوی تقسیط کارمزد قرض‌الحسنه:",
  qarzMethods: {
    annual_11m: "روش رسمی ۱۱ ماهه (کارمزد سالانه)",
    equal_monthly: "اقساط هم‌تراز ماهانه (۱۲۰ قسط مساوی)",
  },
  amountLabel: "مبلغ تسهیلات مورد نظر:",
  amountAriaLabel: "مبلغ تسهیلات",
  amountSliderAriaLabel: "اسلایدر تعیین مبلغ تسهیلات",
  amountEmptyHint:
    "مبلغ دلخواه خود را وارد کنید؛ تا تکمیل ورود، آخرین برآورد معتبر نمایش داده می‌شود.",
  amountPresetSuffix: "میلیون",
  amountMinLabel: "۱۰ میلیون تومان",
  amountMaxLabel: "۱ میلیارد تومان",
  rateLabel: "نرخ سود یا کارمزد سالانه:",
  rateAriaLabel: "نرخ سود یا کارمزد سالانه به درصد",
  rateUnit: "درصد",
  rateCeilingWarning:
    "سقف ۲۳٪ سالانه عقود غیرمشارکتی منسوب به بخشنامه ۲۸۰۳۷۳/۰۱ بانک مرکزی است (تأیید ثانویه؛ متن اصلی بخشنامه برای راستی‌آزمایی نهایی در دسترس نبوده است).",
  contractSelectorLabel: "نوع قرارداد و نحوه تقسیط کارمزد (نرخ ۴٪ یا کمتر):",
  qarzEqualMonthlyOption: "قرض‌الحسنه ماهانه (مانده نزولی)",
  qarzAnnual11mOption: "قرض‌الحسنه ۱۱ ماهه (سنتی/مهر)",
  morabahaPreferentialOption: "مرابحه با نرخ ترجیحی ۴٪",
  termLabel: "مدت بازپرداخت اقساط:",
  termAriaLabel: "مدت بازپرداخت به ماه",
  termUnit: "ماه",
  yearsUnit: "سال",
  termPresetSuffix: "ماهه",
  setNearestMultiplePrefix: "تنظیم به",
  setNearestMultipleSuffix: "ماهه (تأییدشده)",
  switchToEqualMonthly: "تغییر به اقساط مساوی ماهانه",
  illustrativeCheckboxLabel: "نمایش برآورد نمونه تناسبی برای دوره ناقص (غیرقراردادی)",
  steppedLabel: "درصد افزایش سالانه اقساط (پلکان):",
  steppedSuffix: "سالانه",
  steppedButtonSuffix: "در سال",
  settlementMonthLabel: "ماه تسویه وام (چندمین قسط پرداخت شده؟):",
  settlementSliderAriaLabel: "اسلایدر انتخاب ماه تسویه",
  settlementInstallmentWord: "قسط",
  settlementOfWord: "از",
  settlementQarzNote:
    "در برآورد تسهیلات قرض‌الحسنه، کارمزد دوره‌های آتیِ وصول‌نشده ۱۰۰٪ بخشیده می‌شود و قابل مطالبه نیست (تطبیق با ضوابط رسمی بانک عامل ضروری است).",
  settlementCommercialNote:
    "طبق گزارش منسوب به بخشنامه ۰۰/۲۵۶۰۶۸ مورخ ۴ آذر ۱۴۰۰ (متن نامه در آرشیو ثانویه؛ پیوست رسمی تأیید نشده)، در عقود غیرمشارکتی حداقل ۹۰٪ سود مستتر اقساط آتی (مشروط به پرداخت حداقل یک قسط و یک ماه زودتر از سررسید) مسترد می‌شود.",
  resultsHeading: "برآورد مالی و خروجی اقساط",
  steppedFirstYearLabel: "مبلغ قسط سال اول (شروع):",
  steppedLastYearLabel: "قسط سال پایانی:",
  settlementPayablePrefix: "مبلغ قابل پرداخت جهت تسویه کامل",
  settlementAtInstallmentWord: "در قسط",
  settlementQarzWaiverPrefix: "بخشودگی ۱۰۰٪ کارمزد آتی:",
  settlementCommercialRebatePrefix: "حداقل بخشودگی ۹۰٪ سود آتی (کف مقرراتی):",
  settlementRemainingPrincipalLabel: "مانده اصل بدهی در زمان تسویه:",
  settlementQarzRetainedLabel: "کارمزد سال‌های آتی باقی‌مانده:",
  settlementCommercialRetainedLabel: "۱۰٪ سود مستتر باقی‌مانده (سقف نگه‌داشت):",
  settlementAlreadyCollectedFeeLabel: "کارمزد سال جاری (وصول‌شده؛ غیرمسترد در برآورد):",
  settlementCommercialFootnote:
    "بر اساس مفاد منسوب به بخشنامه ۰۰/۲۵۶۰۶۸ (پیوست رسمی در بازبینی مستقل دریافت نشده)، مشمولیت بخشودگی حداقل ۹۰٪ منوط به پرداخت حداقل ۱ قسط کامل و حداقل ۱ ماه پیش از سررسید واقعی است (در این برآورد، کف ۹۰٪ و تفسیر محافظه‌کارانه «یک ماه تقویمی شمسی» اعمال می‌شود).",
  annual11mMonthlyLabel: "قسط ماهانه عادی (۱۱ ماه در سال — اصل وام)",
  coupleContractsSuffix: "مجموع ۲ قرارداد",
  equivalentLabel: "معادل ریالی:",
  monthsDurationWord: "ماه",
  annual11mFirstFeeLabel: "قسط کارمزد سال اول (ماه اول):",
  annual11mFeeDecayNote:
    "مبلغ کارمزد سال‌های ۲ تا پایان دوره به‌تدریج کاهش می‌یابد (قابل مشاهده در جدول پایین کارت).",
  standardMonthlyLabel: "مبلغ برآوردی قسط ماهانه",
  coupleParenthesisSuffix: "(مجموع ۲ قرارداد)",
  inWord: "در",
  earlySettlementBaselineHeading: "مرجع برنامه اصلی (در صورت عدم تسویه زودهنگام):",
  ledgerPrincipalLabel: "مبلغ اصل تسهیلات:",
  ledgerTotalInterestEarly: "سود و کارمزد کل دوره اصلی:",
  ledgerTotalFeeQarz: "کل کارمزد قرض‌الحسنه:",
  ledgerTotalProfitCommercial: "کل سود تسهیلات:",
  ledgerTotalPaymentEarly: "مجموع کل بازپرداخت بدون تسویه:",
  ledgerTotalPayment: "مجموع کل بازپرداخت:",
  meterPrincipalWord: "اصل وام",
  meterFeeWord: "کارمزد",
  meterProfitWord: "سود",
  varianceHeading: "تفاوت برآورد ریاضی با مبلغ نهایی بانک",
  overduePenaltyNote:
    "جریمه دیرکرد (وجه التزام تأخیر) مطابق ماده ۹ بخشنامه ۰۵/۲۰۶۷۷۵ بانک مرکزی (۱۴۰۵/۰۸/۱۱) نسبت به مانده بدهی سررسیدشده (اصل و سود/فواید مترتبه) محاسبه می‌شود: برای قرض‌الحسنه مقطوع ۱۲٪ سالانه و برای عقود غیرمشارکتی نرخ قرارداد بعلاوه ۶، ۸، ۱۰ یا ۱۲ واحد درصد بر اساس طبقات ۲، ۶ و ۱۸ ماه تقویمی شمسی (و نه روزشمار ثابت ۶۰/۱۸۰/۵۴۰) به صورت روزشمار ساده و بدون مرکب‌سازی.",
  applyButtonLabel: "ثبت درخواست این تسهیلات",
  scheduleToggleAnnual: "مشاهده جدول کامل اقساط و کارمزد سالانه (سال‌های ۱ تا پایان دوره)",
  scheduleToggleStepped: "مشاهده جدول پلکان سالانه و ریز اقساط ماهانه",
  scheduleToggleStandard: "مشاهده جدول کامل استهلاک و ریز اقساط ماهانه",
  annualFeeTableHeading: "جدول کارمزد سالانه (روش ۱۱ ماهه — ماه اول هر سال)",
  annualFeeColYear: "سال",
  annualFeeColDueMonth: "ماه سررسید",
  annualFeeColStartBalance: "مانده اصل ابتدای سال",
  annualFeeColFee: "مبلغ کارمزد سالانه",
  annualFeeTotalLabel: "جمع کل کارمزد",
  yearWord: "سال",
  monthWord: "ماه",
  steppedSummaryHeading: "خلاصه مبلغ اقساط به تفکیک سال",
  steppedColYear: "سال",
  steppedColRange: "بازه اقساط",
  steppedColPayment: "قسط ماهانه",
  rangeToWord: "تا",
  monthlyTableHeadingPrefix: "جدول استهلاک ماهانه (",
  monthlyTableHeadingSuffix: "قسط)",
  monthlyColMonth: "ماه",
  monthlyColPayment: "مبلغ قسط",
  monthlyColPrincipal: "سهم اصل",
  monthlyColFee: "سهم کارمزد",
  monthlyColProfit: "سهم سود",
  monthlyColBalance: "مانده بدهی",
  settlementCutoffTag: "(تسویه)",
  errorFallbackTitle: "خطا در پارامترهای محاسبه",
  errorTitles: {
    INVALID_PRINCIPAL: "مبلغ تسهیلات نامعتبر است",
    INVALID_TERM: "مدت بازپرداخت نامعتبر است",
    INVALID_RATE: "نرخ سود یا کارمزد نامعتبر است",
    INVALID_STEP_RATE: "درصد پلکان سالانه نامعتبر است",
    QARZ_RATE_EXCEEDS_CBI_CAP: "نرخ خارج از سقف قانونی قرض‌الحسنه",
    UNSUPPORTED_STEPPED_CONTRACT: "ترکیب عقد و اقساط پلکانی مجاز نیست",
    NEGATIVE_AMORTIZATION_PROHIBITED: "ترکیب نرخ و پلکان مجاز نیست",
    INTEGER_ROUNDING_UNREPRESENTABLE: "ترکیب ورودی‌ها در مقیاس عدد صحیح تومان قابل مدل‌سازی نیست",
    MONETARY_OVERFLOW: "نتیجه خارج از محدوده عدد صحیح امن است",
    INVALID_CONTRACT_TYPE: "نوع عقد بانکی نامعتبر است",
    INVALID_QARZ_METHOD: "روش تقسیط قرض‌الحسنه نامعتبر است",
    INVALID_MARRIAGE_TIER: "نوع سهمیه وام ازدواج نامعتبر است",
    INVALID_PARTIAL_YEAR_POLICY: "سیاست دوره غیرمضرب ۱۲ ماه نامعتبر است",
    INVALID_PENALTY_BASE_TYPE: "نوع مبنای جریمه نامعتبر است",
    INVALID_BOOLEAN: "مقدار بولی نامعتبر است",
    INVALID_SETTLED_MONTH: "ماه تسویه پیش از موعد نامعتبر است",
    ANNUAL_11M_PARTIAL_YEAR_UNVERIFIED: "مدت غیرمضرب ۱۲ ماه در روش ۱۱ ماهه تأیید نشده است",
    PENALTY_DATES_REQUIRED: "برای تعیین طبقه تأخیر، تاریخ شمسی الزامی است",
    INVALID_JALALI_DATE: "تاریخ شمسی نامعتبر است",
  },
  announcementErrorPrefix: "",
  announcementMonthlyLabel: "قسط ماهانه",
  announcementTotalLabel: "مجموع بازپرداخت",
};

export const enUSLabels: CalculatorLabels = {
  containerAriaLabel: "Iranian Bank Loan & Installment Calculator",
  headerTitle: "Iranian Bank Loan Calculator",
  headerSubtitle: "CBI contract-separated estimates • Qarz-al-Hasaneh, Morabaha & Installment Sale",
  headerBadge: "CBI Contractual Rules",
  tablistAriaLabel: "Calculation mode",
  tabs: {
    equal: "Equal",
    stepped: "Stepped",
    early_settlement: "Early Settlement",
    marriage: "Marriage Loan",
  },
  marriageNoticeTitle: "Qarz-al-Hasaneh Marriage Loan (Reported 1405 Tiers):",
  marriageNoticeBody:
    "4% annual fee over 10 years (120 months). In the traditional CBI 11-month schedule, principal is paid over 110 monthly installments and annual fees are due in month 1 of each year. Couple tiers aggregate 2 independent contracts.",
  marriageTierLabel: "Select marriage loan tier:",
  marriageTiers: {
    standard_300: { title: "300M Toman", desc: "Individual (1 contract)" },
    youth_350: { title: "350M Toman", desc: "Groom <25 or bride <23" },
    couple_600: { title: "600M Toman", desc: "2 standard contracts" },
    couple_700: { title: "700M Toman", desc: "2 youth contracts" },
    veteran_600: { title: "600M (Veteran)", desc: "1 contract — 2× base" },
    veteran_700: { title: "700M (Veteran)", desc: "1 contract — 2× youth" },
  },
  marriageMethodLabel: "Fee schedule method:",
  qarzMethods: {
    annual_11m: "Traditional 11-month (annual fee)",
    equal_monthly: "Equal monthly (120 installments)",
  },
  amountLabel: "Loan Principal:",
  amountAriaLabel: "Loan principal amount",
  amountSliderAriaLabel: "Loan principal slider",
  amountEmptyHint: "Enter an amount. The last valid estimate remains visible until complete.",
  amountPresetSuffix: "M",
  amountMinLabel: "10M Toman",
  amountMaxLabel: "1B Toman",
  rateLabel: "Annual Profit / Fee Rate:",
  rateAriaLabel: "Annual profit or fee rate percent",
  rateUnit: "%",
  rateCeilingWarning:
    "The 23% non-participatory profit ceiling is commonly attributed to CBI Circular 280373/01 (secondary corroboration; original circular text pending primary verification).",
  contractSelectorLabel: "Contract type & fee method (rate ≤ 4%):",
  qarzEqualMonthlyOption: "Qarz-al-Hasaneh (equal monthly)",
  qarzAnnual11mOption: "Qarz-al-Hasaneh (11-month traditional)",
  morabahaPreferentialOption: "Preferential Morabaha (4%)",
  termLabel: "Repayment Term:",
  termAriaLabel: "Repayment term in months",
  termUnit: "months",
  yearsUnit: "yr",
  termPresetSuffix: "mo",
  setNearestMultiplePrefix: "Snap to",
  setNearestMultipleSuffix: "mo (verified)",
  switchToEqualMonthly: "Switch to equal monthly",
  illustrativeCheckboxLabel: "Show illustrative prorated estimate (non-contractual)",
  steppedLabel: "Annual Installment Step Increase:",
  steppedSuffix: "per year",
  steppedButtonSuffix: "/ yr",
  settlementMonthLabel: "Early Settlement Month (after installment #):",
  settlementSliderAriaLabel: "Settlement month slider",
  settlementInstallmentWord: "Month",
  settlementOfWord: "of",
  settlementQarzNote:
    "In this Qarz-al-Hasaneh estimate, future uncollected fees are waived 100% upon full settlement (verify exact terms with the lending bank).",
  settlementCommercialNote:
    "Per reported CBI Circular 00/256068 (1400/09/04; cover letter via secondary archive, official annex PDF pending verification), commercial contracts rebate at least 90% of implicit unearned profit (assuming ≥1 full installment paid and ≥1 calendar month early).",
  resultsHeading: "Estimate Summary",
  steppedFirstYearLabel: "Year 1 Monthly Payment:",
  steppedLastYearLabel: "Final Year Payment:",
  settlementPayablePrefix: "Estimated Payoff Amount",
  settlementAtInstallmentWord: "at month",
  settlementQarzWaiverPrefix: "100% future fee waiver:",
  settlementCommercialRebatePrefix: "Min 90% profit rebate (floor):",
  settlementRemainingPrincipalLabel: "Remaining principal:",
  settlementQarzRetainedLabel: "Remaining future fees:",
  settlementCommercialRetainedLabel: "10% retained unearned profit:",
  settlementAlreadyCollectedFeeLabel: "Current-year upfront fee (unverified refund):",
  settlementCommercialFootnote:
    "Reported Circular 00/256068 eligibility (official annex PDF pending verification) requires ≥1 full installment and ≥1 calendar month before due date (conservatively modeled as 1 Solar Hijri month).",
  annual11mMonthlyLabel: "Regular Monthly Payment (11 mo/yr principal)",
  coupleContractsSuffix: "2 contracts combined",
  equivalentLabel: "Equivalent:",
  monthsDurationWord: "months",
  annual11mFirstFeeLabel: "Year 1 Upfront Fee (month 1):",
  annual11mFeeDecayNote:
    "Annual fees decline each year as principal amortizes (expand schedule below).",
  standardMonthlyLabel: "Estimated Monthly Payment",
  coupleParenthesisSuffix: "(2 contracts combined)",
  inWord: "over",
  earlySettlementBaselineHeading: "Original Schedule Reference (no early payoff):",
  ledgerPrincipalLabel: "Loan Principal:",
  ledgerTotalInterestEarly: "Original Total Profit / Fee:",
  ledgerTotalFeeQarz: "Total Service Fee:",
  ledgerTotalProfitCommercial: "Total Profit:",
  ledgerTotalPaymentEarly: "Original Total Repayment:",
  ledgerTotalPayment: "Total Repayment:",
  meterPrincipalWord: "Principal",
  meterFeeWord: "Fee",
  meterProfitWord: "Profit",
  varianceHeading: "Estimate vs. Bank Contract Note",
  bankVarianceNoteOverride:
    "This output is a standard mathematical estimate based on uniform monthly periods. Final bank contract schedules may differ due to grace periods before the first installment, actual 365/366-day accrual, borrower life insurance, credit-scoring fees, and promissory/stamp charges.",
  overduePenaltyNote:
    "Overdue penalties under CBI Circular 05/206775 (1405/08/11) accrue on overdue balance (principal + profit) via simple daily rate: fixed 12% for Qarz-al-Hasaneh, or contract rate + 6/8/10/12 pp across 2/6/18 Solar Hijri calendar months.",
  applyButtonLabel: "Continue with this loan",
  scheduleToggleAnnual: "Show Annual Fee Schedule & Full Amortization",
  scheduleToggleStepped: "Show Annual Step Summary & Full Amortization",
  scheduleToggleStandard: "Show Full Monthly Amortization Schedule",
  annualFeeTableHeading: "Annual Fee Schedule (11-month method)",
  annualFeeColYear: "Year",
  annualFeeColDueMonth: "Due Month",
  annualFeeColStartBalance: "Start-of-Year Balance",
  annualFeeColFee: "Annual Fee",
  annualFeeTotalLabel: "Total Fee",
  yearWord: "Year",
  monthWord: "Month",
  steppedSummaryHeading: "Yearly Stepped Payment Summary",
  steppedColYear: "Year",
  steppedColRange: "Installment Range",
  steppedColPayment: "Monthly Payment",
  rangeToWord: "to",
  monthlyTableHeadingPrefix: "Monthly Amortization (",
  monthlyTableHeadingSuffix: "payments)",
  monthlyColMonth: "Month",
  monthlyColPayment: "Payment",
  monthlyColPrincipal: "Principal",
  monthlyColFee: "Fee",
  monthlyColProfit: "Profit",
  monthlyColBalance: "Balance",
  settlementCutoffTag: "(Payoff)",
  errorFallbackTitle: "Invalid Calculation Parameters",
  errorTitles: {
    INVALID_PRINCIPAL: "Invalid Loan Principal",
    INVALID_TERM: "Invalid Repayment Term",
    INVALID_RATE: "Invalid Interest / Fee Rate",
    INVALID_STEP_RATE: "Invalid Annual Step Rate",
    QARZ_RATE_EXCEEDS_CBI_CAP: "Rate Exceeds Qarz-al-Hasaneh Cap (4%)",
    UNSUPPORTED_STEPPED_CONTRACT: "Stepped Schedule Not Allowed for Qarz-al-Hasaneh",
    NEGATIVE_AMORTIZATION_PROHIBITED: "Negative Amortization Prohibited",
    INTEGER_ROUNDING_UNREPRESENTABLE: "Schedule Unrepresentable Under Integer-Toman Rounding",
    MONETARY_OVERFLOW: "Monetary Result Exceeds Safe Integer Range",
    INVALID_CONTRACT_TYPE: "Invalid Contract Type",
    INVALID_QARZ_METHOD: "Invalid Qarz-al-Hasaneh Method",
    INVALID_MARRIAGE_TIER: "Invalid Marriage Loan Tier",
    INVALID_PARTIAL_YEAR_POLICY: "Invalid Partial-Year Policy",
    INVALID_PENALTY_BASE_TYPE: "Invalid Penalty Base Type",
    INVALID_BOOLEAN: "Invalid Boolean Flag",
    INVALID_SETTLED_MONTH: "Invalid Early Settlement Month",
    ANNUAL_11M_PARTIAL_YEAR_UNVERIFIED: "Partial Year Unverified for 11-Month Method",
    PENALTY_DATES_REQUIRED: "Jalali Dates Required for Overdue Tier",
    INVALID_JALALI_DATE: "Invalid Jalali Date",
  },
  errorMessages: {
    INVALID_PRINCIPAL: "Loan principal must be a valid amount of at least 1 Toman.",
    INVALID_TERM: "Repayment term must be a positive integer number of months.",
    INVALID_RATE: "Annual profit or fee rate must be between 0% and 100%.",
    INVALID_STEP_RATE: "Annual stepped increase rate must be between 0% and 50%.",
    QARZ_RATE_EXCEEDS_CBI_CAP: "Under CBI rules, Qarz-al-Hasaneh annual service fees cannot exceed 4%.",
    UNSUPPORTED_STEPPED_CONTRACT: "Stepped schedules apply only to commercial exchange contracts, not Qarz-al-Hasaneh.",
    NEGATIVE_AMORTIZATION_PROHIBITED: "First-year installment must strictly exceed month-1 profit to avoid negative amortization. Reduce term or annual step rate.",
    INTEGER_ROUNDING_UNREPRESENTABLE: "Integer-Toman rounding cannot represent a level-payment schedule for this principal, rate, and term without a zero-principal stall, early payoff, or >5% final-installment distortion. Lower the rate/term or increase principal.",
    MONETARY_OVERFLOW: "The calculated monetary amount exceeds the safe integer Rial range.",
    INVALID_CONTRACT_TYPE: "Contract type is not one of the supported values.",
    INVALID_QARZ_METHOD: "Qarz-al-Hasaneh schedule method must be annual_11m or equal_monthly.",
    INVALID_MARRIAGE_TIER: "Selected marriage loan tier is not supported.",
    INVALID_PARTIAL_YEAR_POLICY: "Partial-year policy must be restrict or illustrative_prorated.",
    INVALID_PENALTY_BASE_TYPE: "Penalty base type is not supported.",
    INVALID_BOOLEAN: "Boolean flag must be true or false.",
    INVALID_SETTLED_MONTH: "Early settlement month must be an integer between 1 and termMonths - 1.",
    ANNUAL_11M_PARTIAL_YEAR_UNVERIFIED: "The 11-month schedule (commonly cited as CBI Circular 88/233294; original circular text pending primary verification) is provided only for full multiples of 12 months. Choose a multiple of 12, switch to equal monthly, or enable the illustrative prorated estimate.",
    PENALTY_DATES_REQUIRED: "Jalali due and assessment dates are required to classify delays of 60 days or more.",
    INVALID_JALALI_DATE: "Provide valid Solar Hijri dates (YYYY/MM/DD, years 1350–1450) in chronological order.",
  },
  uncertaintyFallbackNote: "Additional schedule caveats apply to this calculation. Verify final terms, partial-year fee treatment, and eligibility conditions with your lending bank.",
  announcementErrorPrefix: "Error: ",
  announcementMonthlyLabel: "Monthly payment",
  announcementTotalLabel: "total repayment",
};

export function mergeLabels(
  locale: "fa-IR" | "en-US",
  overrides?: Partial<CalculatorLabels>
): CalculatorLabels {
  const base = locale === "en-US" ? enUSLabels : faIRLabels;
  if (!overrides) return base;
  return {
    ...base,
    ...overrides,
    tabs: { ...base.tabs, ...overrides.tabs },
    marriageTiers: { ...base.marriageTiers, ...overrides.marriageTiers },
    qarzMethods: { ...base.qarzMethods, ...overrides.qarzMethods },
    errorTitles: { ...base.errorTitles, ...overrides.errorTitles },
    errorMessages:
      base.errorMessages || overrides.errorMessages
        ? { ...base.errorMessages, ...overrides.errorMessages }
        : undefined,
  };
}
