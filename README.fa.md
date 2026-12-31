<div dir="rtl" align="center">

# open-loan-calculator

**کتابخانه محاسبه اقساط بانکی ایران — بدون وابستگی جانبی و با دقت ۳۶ رقم اعشار (`BigInt`).**  
پشتیبانی از تقویم شمسی · خواندن دقیق ارقام فارسی و عربی · کامپوننت آماده و اختیاری React

<p dir="ltr">
  <a href="https://www.npmjs.com/package/open-loan-calculator"><img src="https://img.shields.io/npm/v/open-loan-calculator?style=flat-square" alt="npm version" /></a>
  <a href="https://www.npmjs.com/package/open-loan-calculator"><img src="https://img.shields.io/npm/dm/open-loan-calculator?style=flat-square" alt="npm downloads" /></a>
  <a href="https://github.com/Kebabist/open-loan-calculator/actions/workflows/ci.yml"><img src="https://github.com/Kebabist/open-loan-calculator/actions/workflows/ci.yml/badge.svg" alt="CI status" /></a>
  <a href="https://github.com/Kebabist/open-loan-calculator/blob/main/LICENSE"><img src="https://img.shields.io/badge/license-MIT-0f172a?style=flat-square" alt="License: MIT" /></a>
  <img src="https://img.shields.io/badge/dependencies-0%20runtime-047857?style=flat-square" alt="بدون وابستگی" />
  <img src="https://img.shields.io/badge/precision-36--decimal%20BigInt-1d4ed8?style=flat-square" alt="دقت ۳۶ رقم اعشار BigInt" />
  <img src="https://img.shields.io/badge/TypeScript-ESM%20%2B%20CJS%20%2B%20DTS-3178c6?style=flat-square" alt="TypeScript ESM + CJS + DTS" />
  <img src="https://img.shields.io/badge/node-%3E%3D18-339933?style=flat-square" alt="Node >=18" />
  <img src="https://img.shields.io/badge/i18n-RTL%20fa--IR%20%7C%20LTR%20en--US-b45309?style=flat-square" alt="RTL fa-IR and LTR en-US" />
</p>

<p>
  <a href="https://github.com/Kebabist/open-loan-calculator/blob/main/README.md">English</a> · <b>فارسی</b>
</p>

<p>
  <a href="#امکانات">امکانات</a> ·
  <a href="#نصب">نصب</a> ·
  <a href="#شروع-سریع-با-موتور-محاسباتی">API هسته</a> ·
  <a href="#استفاده-در-react-و-nextjs">React و Next.js</a> ·
  <a href="#نحوه-گردکردن-و-پیش‌فرض‌ها">پیش‌فرض‌ها</a> ·
  <a href="#نکته-مقرراتی">مقررات</a> ·
  <a href="#توسعه-و-تست">توسعه</a>
</p>

</div>

<div dir="rtl">

> **توجه:** اعداد خروجی این کتابخانه برآوردهای ریاضی بر پایه دوره‌های ماهانه یکسان هستند. این ابزار جایگزین مشاوره مالی یا حقوقی نیست و تضمینی برای تأیید یا نرخ نهایی وام در بانک نمی‌دهد. در بازبینی مستقل، تنها PDF رسمی بخشنامه `05/206775` (وجه التزام تأخیر) به‌صورت اولیه بررسی شده است و سایر بخشنامه‌های اشاره‌شده دارای محدودیت منبع هستند. مبلغ واقعی اقساط در قرارداد بانک ممکن است به‌خاطر دوره تنفس، محاسبه روزشمار (۳۶۵/۳۶۶ روزه)، بیمه عمر مانده بدهکار، هزینه اعتبارسنجی، تمبر و سفته یا شیوه گردکردن نرم‌افزار بانک متفاوت باشد.

---

## ویژگی‌های کلیدی

- **کاملاً مستقل و بدون وابستگی:** هسته اصلی (`open-loan-calculator`) هیچ پکیج جانبی یا وابستگی به React، Next.js یا مرورگر ندارد.
- **دقت واقعی بدون خطای اعشار:** استفاده از حساب ممیز ثابت ۳۶ رقمی با `BigInt` (`decimal.ts`) باعث می‌شود حتی برای وام‌های تا **۱۰۰ میلیارد تومان** و بازپرداخت **۳۶۰ ماهه** هم خطای IEEE-754 رخ ندهد.
- **تقویم شمسی داخلی (`jalali.ts`):** پیاده‌سازی الگوریتم ۳۳ ساله کبیسه که روی تمام سال‌های `1350` تا `1450` تست شده است.
- **ورودی‌گیر سخت‌گیرانه (`calculateLoan` و `parseStrictNumber`):** ارقام انگلیسی، فارسی (`۰-۹`) و عربی (`٠-٩`) را درست می‌خواند و ورودی‌های مشکوک یا اشتباه (مثل hex، octal، binary، نماد علمی و کاماگذاری غلط) را رد می‌کند.
- **رابط کاربری اختیاری React + استایل آماده:** مسیرهای `open-loan-calculator/react` و `open-loan-calculator/styles.css` بدون نیاز به Tailwind کار می‌کنند، دوحالته هستند (راست‌به‌چپ فارسی و چپ‌به‌راست انگلیسی)، با صفحه‌کلید و صفحه‌خوان (`aria-live`) سازگارند، جدول بازشونده اقساط دارند و با متغیرهای `--olc-*` رنگ‌بندی می‌شوند.
- **پشتیبانی هم‌زمان از ESM، CommonJS و TypeScript:** همراه با فایل‌های `.d.ts` برای Node نسخه `18` به بالا.

---

## امکانات

| حالت / تابع | مبنای محاسبه و بخشنامه | نکته مهم |
| --- | --- | --- |
| `equal` | عقود تجاری (`morabaha`، `installment_sale`، `joaleh`) و قرض‌الحسنه (`equal_monthly` یا مدل سنتی `annual_11m`) | جمع دقیق اصل اقساط دقیقاً برابر مبلغ وام می‌شود؛ روی دوره‌های غیرمضرب ۱۲ ماه در مدل `annual_11m` خطا یا هشدار صریح می‌دهد |
| `stepped` | اقساط پلکانی (GPM) | افزایش سالانه `0` تا `50` درصد همراه با کنترل جلوگیری از استهلاک منفی (فقط برای عقود تجاری) |
| `early_settlement` | تسویه پیش از موعد: کف `90%` تخفیف سود برای عقود تجاری (منسوب به بخشنامه `00/256068`؛ متن نامه در آرشیو ثانویه و پیوست رسمی تأیید نشده) و بخشش `100%` کارمزد سال‌های آینده در برآورد قرض‌الحسنه | امکان بررسی دقیق شرط تاریخ شمسی (`paymentDateJalali` / `nextDueDateJalali`) |
| `marriage` | وام ازدواج با سهمیه‌های گزارش‌شده بودجه ۱۴۰۵ (`standard_300`، `youth_350`، `couple_600`، `couple_700`، `veteran_600`، `veteran_700`؛ فایل PDF با نشان بانک مرکزی از میزبان ثانویه بررسی شده و نسخه رسمی `cbi.ir` در انتظار تأیید است) | سهمیه زوجین به‌صورت **۲ قرارداد جداگانه** و سهمیه ایثارگران به‌صورت **۱ قرارداد** حساب می‌شود |
| `calculateOverduePenalty` | وجه التزام تأخیر (بخشنامه `05/206775` مورخ `1405/08/11`) | قرض‌الحسنه مقطوع `12%`؛ تجاری پلکانی `+6 / +8 / +10 / +12` واحد درصد در بازه‌های `2 / 6 / 18` ماه شمسی (بعد از ۲ ماه به‌دلیل ابهام ماده ۹، مقدار اصلی `null` به‌همراه بازه پایین و بالا برگردانده می‌شود) |

---

## نصب

</div>

```bash
# فقط هسته محاسباتی (بدون هیچ وابستگی)
npm install open-loan-calculator

# فقط در صورتی که کامپوننت آماده React را می‌خواهید
npm install react react-dom lucide-react
```

<div dir="rtl">

> **تفاوت نسخه منتشرشده با شاخه `main`:** آخرین نسخه منتشرشده روی npm در حال حاضر **`0.1.1`** است (مطابق [انتشار GitHub `v0.1.1`](https://github.com/Kebabist/open-loan-calculator/releases/tag/v0.1.1)، کامیت `67314b9`) و **شامل** دو تغییر بعدی ادغام‌شده روی `main` نیست: **PR #2** (سخت‌سازی دقت اعشاری و رفتار جدید `roundToMultiple()`) و **PR #3** (اصلاح F01 برای محدودکردن `partialYearPolicy: "restrict"` فقط به `annual_11m`). نصب `open-loan-calculator@latest` یا `open-loan-calculator@0.1.1` از npm این دو اصلاح را در بر ندارد؛ آن‌ها در نسخه بعدی (کاندید پیشنهادی: `0.2.0`) منتشر خواهند شد. ویرایش این README روی GitHub فایل README درون tarball منتشرشده `0.1.1` را تغییر نمی‌دهد.

---

## شروع سریع با موتور محاسباتی

</div>

```ts
import {
  calculateEqualInstallments,
  calculateQarzAlHasaneh,
  calculateMarriageLoan,
  calculateEarlySettlement,
  calculateOverduePenalty,
  calculateLoan,
} from "open-loan-calculator";

// ۱. مرابحه تجاری (۱۰۰ میلیون تومان، ۲۳ درصد، ۱۲ ماهه)
const morabaha = calculateEqualInstallments(100_000_000, 23, 12, {
  includeSchedule: true,
  contractType: "morabaha",
});
console.log(morabaha.monthlyPayment); // 9407632

// ۲. وام ازدواج (زوجین ۶۰۰ میلیون = دو قرارداد مستقل ۳۰۰ میلیونی)
const marriage = calculateMarriageLoan("couple_600", "annual_11m");
console.log(marriage.monthlyPayment); // 5454546 (۱۱۰ قسط اصل)
console.log(marriage.firstMonthPayment); // 24000000 (کارمزد سال اول)

// ۳. تابع یکپارچه با اعتبارسنجی (اعداد فارسی را هم قبول می‌کند)
const res = calculateLoan({
  mode: "equal",
  principalToman: "۳۰۰٬۰۰۰٬۰۰۰",
  annualRatePercent: "۱۸",
  termMonths: "۳۶",
  includeSchedule: true,
});

// ۴. تسویه پیش از موعد با چک تاریخ شمسی
const settlement = calculateEarlySettlement(100_000_000, 23, 12, 6, {
  contractType: "morabaha",
  paymentDateJalali: "1405/05/15",
  nextDueDateJalali: "1405/06/15",
});

// ۵. جریمه دیرکرد (بخشنامه 05/206775)
const penalty = calculateOverduePenalty(10_000_000, 4, 30, undefined, 365, {
  contractType: "qarz_al_hasaneh",
});

// ۶. سیاست دوره غیرمضرب ۱۲ ماه در قرض‌الحسنه (۱۸ ماهه؛ روی `main` پس از 0.1.1)
const qarzMonthly = calculateQarzAlHasaneh(100_000_000, 4, 18, "equal_monthly", true, {
  partialYearPolicy: "restrict",
});
console.log(qarzMonthly.monthlyPayment); // 5733140 (مجاز؛ totalInterestToman: 3196522)

const qarz11m = calculateQarzAlHasaneh(100_000_000, 4, 18, "annual_11m", true, {
  partialYearPolicy: "restrict",
});
console.log(qarz11m.errorCode); // "ANNUAL_11M_PARTIAL_YEAR_UNVERIFIED"
```

<div dir="rtl">

---

## استفاده در React و Next.js

</div>

```tsx
"use client";

import { LoanCalculator } from "open-loan-calculator/react";
import "open-loan-calculator/styles.css";

export function MyCalculator() {
  return (
    <LoanCalculator
      initialAmount={300_000_000}
      initialRate={18}
      initialMonths={36}
      dir="rtl"
      locale="fa-IR"
      onApply={(amount, rate, term, contractType) => {
        console.log({ amount, rate, term, contractType });
      }}
    />
  );
}
```

<div dir="rtl">

### شخصی‌سازی، زبان و ظاهر

| قابلیت | نحوه استفاده |
| --- | --- |
| **زبان و جهت متن** | می‌توانید `dir="ltr"`، `locale="en-US"` و `currencyLabel="Toman"` بدهید یا متن‌ها را با `labels` عوض کنید (`faIRLabels` و `enUSLabels` آماده هستند). |
| **اتصال به اپلیکیشن میزبان** | با `onApply`، `onChange` یا `adapter={{ onApply, onCalculate, onPenaltyCalculate }}` خروجی محاسبه را تحویل بگیرید. |
| **محدوده و گزینه‌های پیش‌فرض** | پراپ‌های `minAmount`، `maxAmount`، `amountStep`، `amountPresets`، `ratePresets` و `termPresets` قابل تنظیم‌اند و در عین حال قواعد قانونی را دور نمی‌زنند. |
| **تغییر رنگ و فونت** | متغیرهای CSS مثل `--olc-navy-950`، `--olc-gold-500`، `--olc-emerald-700` و `--olc-font-sans` را بازنویسی کنید. |

یک نمونه آماده با Next.js App Router داخل پوشه [`examples/nextjs-app`](https://github.com/Kebabist/open-loan-calculator/tree/main/examples/nextjs-app) قرار دارد.

---

## مسیرهای ایمپورت (Subpath Exports)

| مسیر ایمپورت | شامل چه چیزهایی است؟ | وابستگی زمان اجرا |
| --- | --- | --- |
| `open-loan-calculator` | موتور محاسبه، توابع تقویم شمسی، ریاضی ۳۶ رقمی، `calculateLoan`، فرمت‌کننده‌ها و تایپ‌های آداپتور | ندارد |
| `open-loan-calculator/react` | `LoanCalculator`، `ResultPanel`، `presets`، `labels` و `persian-input` | اختیاری (`react`، `react-dom`، `lucide-react`) |
| `open-loan-calculator/styles.css` | فایل CSS مستقل با متغیرهای `--olc-*`، سازگار با RTL/LTR و `prefers-reduced-motion` | ندارد |

---

## نحوه گردکردن و پیش‌فرض‌ها

- **محاسبات، تراز و محدودیت ۵٪ انحراف:** تمام محاسبات میانی با دقت ۳۶ رقم اعشار (`DECIMAL_SCALE = 10^36`) انجام می‌شود، اما قاعده گردکردن در توابع مختلف یکسان نیست:
  - توابع `dRoundInt()`، `dMul()`، `dDiv()` و توابع داخلی `scaleDecimalParts()` / `dRatioPercent()` از گردکردن **half-away-from-zero** (نیمه به سمت دور از صفر؛ متقارن برای اعداد منفی) استفاده می‌کنند.
  - **`roundToMultiple(amount, unit)`** *(به‌روزشده روی `main` پس از `0.1.1`)* با حساب دقیق ۳۶ رقمی `BigInt` و گردکردن **half-away-from-zero** (شامل گام‌های اعشاری `0 < unit < 1`) کار می‌کند و `-0` را به `+0` نرمال می‌کند (مثلاً `roundToMultiple(-1250, 100) === -1300`، `roundToMultiple(1.23, 0.1) === 1.2` و `roundToMultiple(-0.01, 100) === 0`). در ورودی‌های نامعتبر (`unit <= 0`، مقدار غیرمتناهی، گام کوچک‌تر از مقیاس که به `0n` گرد شود) یا سرریز از محدوده finite / safe-integer (مثلاً `roundToMultiple(Number.MAX_SAFE_INTEGER, 4)`) مقدار **`NaN`** برمی‌گرداند.
  - **نسبت سود به کل بازپرداخت (`interestToPaymentRatioPercent`):** روی `main` با یک تقسیم دقیق `BigInt` در تابع داخلی `dRatioPercent()` (غیرقابل‌ایمپورت از ریشه `index.ts`) محاسبه می‌شود تا خطای ۱-ULP در ۱۲ اسنپ‌شات پایه برطرف شود (بدون تغییر در مبالغ پولی یا جدول اقساط). برای ورودی غیرمتناهی، `denominator <= 0` یا `numerator === 0` مقدار `0` (نه `NaN`) برمی‌گرداند.
  - **کف تخفیف `90%` تسویه پیش از موعد تجاری:** روی `main` با کسر دقیق `9 / 10` (`dDiv(dMul(x, 9), 10)`) به‌جای `dFromNumber(0.9)` محاسبه می‌شود (در دامنه بررسی‌شده از نظر خروجی یکسان است).
  - **`toRial()` و `formatToman()`:** همچنان از `Math.round()` جاوااسکریپت استفاده می‌کنند (نیمه به سمت `+∞`؛ محدودیت ثبت‌شده `LIM-08` برای `formatToman(-1000.5)`). تابع `toRial()` مبلغ تومان گردشده را در `10` ضرب می‌کند و در ورودی غیرمتناهی یا سرریز از `MAX_SAFE_TOMAN_FOR_RIAL` خطای `RangeError` می‌دهد.
  - همیشه `sum(principalPortion) === principalToman`، `sum(interestPortion) === totalInterestToman` و `remainingBalance === 0` برقرار است. ترکیب‌های دارای توقف استهلاک، تسویه زودهنگام یا انحراف بیش از `5%` در قسط پایانی با `INTEGER_ROUNDING_UNREPRESENTABLE` رد می‌شوند.
- **سیاست دوره غیرمضرب ۱۲ ماه قرض‌الحسنه (`partialYearPolicy` — *اصلاح‌شده روی `main` پس از `0.1.1`، PR #3 / F01*):** مقادیر مجاز `"restrict"` و `"illustrative_prorated"` هستند (در `calculateLoan()`، مقدار `allowIllustrativePartialYear === true` برابر `"illustrative_prorated"` و `false` یا ارسال‌نشده برابر `"restrict"` است). در حالت `"restrict"`، **فقط** روش `qarzMethod: "annual_11m"` روی مدت‌های غیرمضرب ۱۲ (حتی با کارمزد `0%`) با کد `ANNUAL_11M_PARTIAL_YEAR_UNVERIFIED` (`HTTP 422` در `calculateLoan()`) رد می‌شود. روش `qarzMethod: "equal_monthly"` (صریح یا پیش‌فرض، در حالت‌های `equal` و `early_settlement` و برای نرخ `0%` یا مثبت) برای هر مدتی بین `1` تا `360` ماه مجاز است. مضرب‌های کامل ۱۲ ماه (`12, 24, 36, 48, 60, 120`) در `annual_11m` همچنان مجازند (محدودیت قبلی `LIM-05` برای تبدیل `0%` مضرب ۱۲ به `equal_monthly` بدون تغییر مانده است).
- **مبنای کارمزد `annual_11m`:** کارمزد سالانه بر مبنای **مانده واقعی ثبت‌شده اصل بدهی** در ابتدای هر سال محاسبه می‌شود تا هیچ‌گاه کارمزد از مانده واقعی بزرگ‌تر نشود (متن اصلی بخشنامه `88/233294` هنوز دریافت نشده است).
- **پیش‌فرض یکپارچه و اعتبارسنجی تمام توابع مستقیم:** در صورت ارسال‌نشدن `contractType`، توابع `calculateEqualInstallments`، `calculateEarlySettlement` و `calculateOverduePenalty` (بدون spread سفارشی) به‌طور یکسان برای نرخ `<= 4%` عقد `qarz_al_hasaneh` و برای نرخ بالاتر `morabaha` را انتخاب می‌کنند. حالت `stepped` مخصوص عقود تجاری است و پیش‌فرض آن `morabaha` است. تمام توابع عمومی در زمان اجرا محدوده‌ها، enumها و سرریز عددی را بررسی می‌کنند.
- **وضعیت منابع مقرراتی:** بخشنامه `05/206775` از PDF رسمی بررسی شده است (ابهام ماده ۹ برای بیش از ۲ ماه حفظ و `penaltyToman: null` برگردانده می‌شود). متن اصلی `88/233294`، `01/280373`، پیوست `00/256068`، متن کامل ماده ۱۵ بخشنامه `136314/05` و نسخه دامنه رسمی `cbi.ir` دستورالعمل ازدواج ۱۴۰۵ هنوز از منبع رسمی اولیه راستی‌آزمایی نشده‌اند؛ بنابراین قابلیت‌های مرتبط به‌صورت محافظه‌کارانه و برآوردی توصیف می‌شوند.

### محدوده مجاز ورودی‌ها (`calculateLoan`)

| پارامتر | بازه مجاز |
| --- | --- |
| `principalToman` | عدد صحیح از `1` تا `100,000,000,000` تومان (۱۰۰ میلیارد) |
| `termMonths` | عدد صحیح از `1` تا `360` ماه |
| `annualRatePercent` | `0` تا `100` درصد (برای `qarz_al_hasaneh` حداکثر `4%`) |
| `annualStepPercent` | `0` تا `50` درصد (فقط عقود تجاری غیرمشارکتی) |
| `settledAtMonth` | عدد صحیح از `1` تا `termMonths - 1` |
| `lateDays` / `daysInYear` | `0` تا `3,650` روز؛ `daysInYear` فقط `365` یا `366` |

### سهمیه‌های پیش‌فرض وام ازدواج (سهمیه‌های گزارش‌شده ۱۴۰۵ · کارمزد `4%` · `120` ماه · مدل پیش‌فرض `annual_11m`؛ تأیید نسخه رسمی `cbi.ir` در انتظار)

| کلید سهمیه | مبلغ اصل | نحوه محاسبه |
| --- | --- | --- |
| `standard_300` | `300M` تومان | ۱ قرارداد `300M` |
| `youth_350` | `350M` تومان | ۱ قرارداد `350M` |
| `couple_600` | `600M` تومان | ۲ قرارداد مستقل `300M` |
| `couple_700` | `700M` تومان | ۲ قرارداد مستقل `350M` |
| `veteran_600` | `600M` تومان | ۱ قرارداد `600M` |
| `veteran_700` | `700M` تومان | ۱ قرارداد `700M` |

*(در مدل پیش‌فرض `annual_11m` سالانه ۱۱ قسط اصل و ۱ قسط کارمزد دریافت می‌شود — یعنی در مجموع `110` قسط اصل و `10` قسط کارمزد. مدل `equal_monthly` هم پشتیبانی می‌شود.)*

---

## نکات استفاده در API سمت سرور

تابع `calculateLoan()` صرفاً یک تابع همزمان برای اعتبارسنجی و محاسبه است و عمداً کاری به لایه HTTP ندارد:

- هیچ وابستگی یا منطقی برای `NextResponse`/Express، محدودیت تعداد درخواست (rate limiting)، CORS، احراز هویت، CSRF، محدودیت حجم ورودی یا هدرهای امنیتی در آن وجود ندارد.
- اگر پارامترها از query string می‌آیند (مثل برگرداندن `400` برای پارامتر ارسال‌نشده یا چک‌کردن رشته `"yes"` برای مقدار بولی)، این کار را در آداپتور مسیر API انجام دهید.
- خروجی `{ ok: false, status, error, errorCode }` (`403` / `422`) را داخل کنترلر خودتان به کد وضعیت HTTP مناسب تبدیل کنید.

---

## نکته مقرراتی

مطابق گزارش بخشنامه `136314/05` بانک مرکزی (`1405/06/07`؛ نمایه رسمی در دسترس بوده و متن کامل ماده ۱۵ در انتظار بازبینی مستقیم است) درباره محدودیت تبلیغ و معامله غیررسمی امتیاز وام، حالت `score_transfer` و محاسبه‌گر مرتبط با آن **به‌صورت محافظه‌کارانه** از تایپ‌ها، خروجی‌ها، پیش‌فرض‌ها، رابط کاربری و مستندات حذف شده‌اند. اگر کسی در زمان اجرا `mode: "score_transfer"` را به `calculateLoan()` بفرستد، این پاسخ برگردانده می‌شود:

</div>

```json
{ "ok": false, "status": 403, "errorCode": "MODE_DISABLED_COMPLIANCE" }
```

<div dir="rtl">

---

## توسعه و تست

</div>

```bash
npm ci
npx playwright install chromium
npm run build
npm run typecheck
npm run typecheck:cjs
npm test
npm run test:edge
npm run test:oracle
npm run test:browser
npm run test:a11y
npm pack --dry-run
```

<div dir="rtl">

- **مرجع کامل توابع، ثابت‌ها و ۲۷ کد خطا:** در [مستندات انگلیسی (`README.md`)](https://github.com/Kebabist/open-loan-calculator/blob/main/README.md#api-reference) فهرست کامل توابع محاسباتی، ابزارهای `BigInt`/شمسی و تمام کدهای خطای زمان اجرا آمده است.
- **تاریخچه تغییرات و انتشارها:** [CHANGELOG.md](https://github.com/Kebabist/open-loan-calculator/blob/main/CHANGELOG.md) · [انتشارهای GitHub](https://github.com/Kebabist/open-loan-calculator/releases)
- **مشارکت و امنیت:** [CONTRIBUTING.md](https://github.com/Kebabist/open-loan-calculator/blob/main/CONTRIBUTING.md) · [SECURITY.md](https://github.com/Kebabist/open-loan-calculator/blob/main/SECURITY.md)

مخزن: https://github.com/Kebabist/open-loan-calculator

## مجوز

[MIT](https://github.com/Kebabist/open-loan-calculator/blob/main/LICENSE) — پکیج‌های اختیاری (`react`، `react-dom`، `lucide-react`) تحت مجوز خودشان منتشر می‌شوند؛ جزئیات در [NOTICE](https://github.com/Kebabist/open-loan-calculator/blob/main/NOTICE) آمده است.

</div>
