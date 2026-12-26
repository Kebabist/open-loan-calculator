<div dir="rtl" align="center">

# open-loan-calculator

**محاسبه‌گر مستقل و بدون وابستگی تسهیلات بانکی ایران با دقت ۳۶ رقم اعشار (`BigInt`).**  
قواعد تقویم هجری شمسی (جلالی) · اعتبارسنجی سخت‌گیرانه ارقام فارسی و عربی · رابط کاربری اختیاری React

<p dir="ltr">
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-0f172a?style=flat-square" alt="License: MIT" /></a>
  <img src="https://img.shields.io/badge/dependencies-0%20runtime-047857?style=flat-square" alt="بدون وابستگی زمان اجرا" />
  <img src="https://img.shields.io/badge/precision-36--decimal%20BigInt-1d4ed8?style=flat-square" alt="دقت ۳۶ رقم اعشار BigInt" />
  <img src="https://img.shields.io/badge/TypeScript-ESM%20%2B%20CJS%20%2B%20DTS-3178c6?style=flat-square" alt="TypeScript ESM + CJS + DTS" />
  <img src="https://img.shields.io/badge/node-%3E%3D18-339933?style=flat-square" alt="Node >=18" />
  <img src="https://img.shields.io/badge/i18n-RTL%20fa--IR%20%7C%20LTR%20en--US-b45309?style=flat-square" alt="RTL fa-IR and LTR en-US" />
</p>

<p>
  <a href="./README.md">English</a> · <b>فارسی</b>
</p>

<p>
  <a href="#امکانات">امکانات</a> ·
  <a href="#نصب">نصب</a> ·
  <a href="#شروع-سریع--هسته-محاسباتی">API هسته</a> ·
  <a href="#شروع-سریع--react-و-nextjs-app-router">React و Next.js</a> ·
  <a href="#مفروضات-مالی-گردکردن-و-پیش‌فرض‌ها">مفروضات</a> ·
  <a href="#یادداشت-مقرراتی">مقررات</a> ·
  <a href="#توسعه-و-راستی‌آزمایی">توسعه</a>
</p>

</div>

<div dir="rtl">

> **سلب مسئولیت:** خروجی‌ها برآوردهای ریاضیِ تفکیک‌شده بر اساس قرارداد، دوره‌های ماهانه یکسان و بخشنامه‌های منتشرشده بانک مرکزی هستند. این کتابخانه مشاوره مالی یا حقوقی ارائه نمی‌دهد و تأیید نهایی یا شرایط قرارداد بانکی را تضمین نمی‌کند. جدول بازپرداخت نهایی بانک ممکن است به دلیل دوره تنفس، روزشمار واقعی ۳۶۵/۳۶۶ روزه، بیمه عمر مانده بدهکار، هزینه اعتبارسنجی، تمبر/سفته یا شیوه گردکردن در سامانه متمرکز بانک متفاوت باشد.

---

## چرا `open-loan-calculator`؟

- **صفر وابستگی زمان اجرا** در خروجی هسته (`open-loan-calculator`) — بدون هیچ واردکردنی از React، Next.js یا DOM.
- **محاسبات ممیز ثابت دقیق** (`decimal.ts`) با مقیاس ۳۶ رقم اعشار `BigInt` — حذف کامل خطای ممیز شناور IEEE-754 تا سقف **۱۰۰ میلیارد تومان** و **۳۶۰ ماه**.
- **موتور داخلی تقویم هجری شمسی (جلالی)** (`jalali.ts`) — چرخه ۳۳ ساله کبیسه راستی‌آزمایی‌شده برای سال‌های `1350..1450`.
- **اعتبارسنجی سخت‌گیرانه ورودی عددی** (`calculateLoan` و `parseStrictNumber`) — پذیرش ارقام انگلیسی، فارسی (`۰-۹`) و عربی (`٠-٩`) و ردکردن مقادیر شانزده‌دهی، دودویی، هشت‌دهی، نماد علمی و جداکننده‌های نادرست.
- **رابط کاربری اختیاری React و CSS مستقل** (`open-loan-calculator/react` و `open-loan-calculator/styles.css`) — بدون نیاز به Tailwind، پیش‌فرض راست‌به‌چپ فارسی + کلید انگلیسی چپ‌به‌راست، ناوبری دسترس‌پذیر با صفحه‌کلید، به‌روزرسانی‌های `aria-live`، جداول بازشوی اقساط و متغیرهای تم `--olc-*`.
- **توزیع دوگانه** — ارائه خروجی‌های ESM، CommonJS و تعاریف نوع TypeScript (`.d.ts`) برای `node >= 18`.

---

## امکانات

| حالت / تابع | قواعد قرارداد و مبنای مقرراتی | رفتار کلیدی |
| --- | --- | --- |
| `equal` | اقساط مساوی تجاری (`morabaha`، `installment_sale`، `joaleh`) و قرض‌الحسنه (`equal_monthly` یا روش سنتی `annual_11m`) | تسویه دقیق جدول اقساط به تومان؛ کنترل سخت‌گیرانه دوره‌های غیرمضرب ۱۲ ماه در روش `annual_11m` |
| `stepped` | اقساط پلکانی (GPM) | افزایش سالانه (`0–50%`) همراه با کنترل منع استهلاک منفی بانک مرکزی (ویژه عقود تجاری) |
| `early_settlement` | کف بخشودگی `≥ 90%` سود مستتر تجاری (بخشنامه `00/256068`) و بخشودگی `100%` کارمزد سال‌های آتی قرض‌الحسنه | امکان بررسی تاریخ شمسی سررسید (`paymentDateJalali` / `nextDueDateJalali`) |
| `marriage` | سهمیه‌های بودجه ۱۴۰۵ (`standard_300`، `youth_350`، `couple_600`، `couple_700`، `veteran_600`، `veteran_700`) | سهمیه زوجین به‌صورت **۲ قرارداد مستقل** و سهمیه ایثارگران به‌صورت **۱ قرارداد** مدل‌سازی می‌شود |
| `calculateOverduePenalty` | بخشنامه `05/206775` بانک مرکزی (`1405/08/11`) | قرض‌الحسنه نرخ مقطوع `12%`؛ عقود تجاری پلکانی `+6/+8/+10/+12` واحد درصد در بازه‌های `2 / 6 / 18` ماه تقویمی شمسی (بیش از ۲ ماه به دلیل ابهام ماده ۹، مقدار `null` همراه با کران پایین و بالا برگردانده می‌شود) |

---

## نصب

</div>

```bash
# فقط هسته محاسباتی (بدون وابستگی زمان اجرا)
npm install open-loan-calculator

# وابستگی‌های اختیاری برای رابط کاربری React
npm install react react-dom lucide-react
```

<div dir="rtl">

---

## شروع سریع — هسته محاسباتی

</div>

```ts
import {
  calculateEqualInstallments,
  calculateMarriageLoan,
  calculateEarlySettlement,
  calculateOverduePenalty,
  calculateLoan,
} from "open-loan-calculator";

// ۱. مرابحه تجاری (۱۰۰ میلیون تومان، ۲۳٪، ۱۲ ماه)
const morabaha = calculateEqualInstallments(100_000_000, 23, 12, {
  includeSchedule: true,
  contractType: "morabaha",
});
console.log(morabaha.monthlyPayment); // 9407632

// ۲. وام ازدواج (زوجین ۶۰۰ میلیون = ۲ قرارداد مستقل ۳۰۰ میلیونی)
const marriage = calculateMarriageLoan("couple_600", "annual_11m");
console.log(marriage.monthlyPayment); // 5454546 (۱۱۰ قسط اصل وام)
console.log(marriage.firstMonthPayment); // 24000000 (کارمزد تجمیعی سال اول)

// ۳. فراخوانی یکپارچه با اعتبارسنجی (پذیرش ارقام فارسی و خروجی ساختاریافته)
const res = calculateLoan({
  mode: "equal",
  principalToman: "۳۰۰٬۰۰۰٬۰۰۰",
  annualRatePercent: "۱۸",
  termMonths: "۳۶",
  includeSchedule: true,
});

// ۴. تسویه زودهنگام با بررسی تاریخ جلالی
const settlement = calculateEarlySettlement(100_000_000, 23, 12, 6, {
  contractType: "morabaha",
  paymentDateJalali: "1405/05/15",
  nextDueDateJalali: "1405/06/15",
});

// ۵. وجه التزام تأخیر تأدیه (بخشنامه 05/206775)
const penalty = calculateOverduePenalty(10_000_000, 4, 30, undefined, 365, {
  contractType: "qarz_al_hasaneh",
});
```

<div dir="rtl">

---

## شروع سریع — React و Next.js App Router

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

### سفارشی‌سازی، بومی‌سازی و تم

| گزینه | توضیحات |
| --- | --- |
| **بومی‌سازی / چپ‌به‌راست** | مقادیر `dir="ltr"`، `locale="en-US"`، `currencyLabel="Toman"` و در صورت نیاز `labels` را ارسال کنید (`faIRLabels` و `enUSLabels` صادر شده‌اند). |
| **یکپارچه‌سازی با میزبان** | از `onApply`، `onChange` یا `adapter={{ onApply, onCalculate, onPenaltyCalculate }}` استفاده کنید. |
| **پیش‌فرض‌ها و بازه‌ها** | `minAmount`، `maxAmount`، `amountStep`، `amountPresets`، `ratePresets` و `termPresets` قابل تغییر هستند بدون آن‌که قواعد قانونی دور زده شوند. |
| **متغیرهای CSS** | متغیرهای `--olc-*` (مانند `--olc-navy-950`، `--olc-gold-500`، `--olc-emerald-700` و `--olc-font-sans`) را بازنویسی کنید. |

برای نمونه کامل در Next.js App Router، پوشه [`examples/nextjs-app`](./examples/nextjs-app) را ببینید.

---

## مسیرهای صادراتی (Subpath Exports)

| مسیر ایمپورت | محتوا | وابستگی زمان اجرا |
| --- | --- | --- |
| `open-loan-calculator` | موتور مالی، ابزارهای جلالی، ریاضی ۳۶ رقم اعشار، `calculateLoan`، فرمت‌کننده‌ها و انواع آداپتور | ندارد |
| `open-loan-calculator/react` | `LoanCalculator`، `ResultPanel`، `presets`، `labels` و `persian-input` | همتای اختیاری (`react`، `react-dom`، `lucide-react`) |
| `open-loan-calculator/styles.css` | استایل مستقل (توکن‌های `--olc-*`، ویژگی‌های منطقی RTL/LTR و پشتیبانی از کاهش حرکت) | ندارد |

---

## مفروضات مالی، گردکردن و پیش‌فرض‌ها

- **گردکردن ممیز ثابت و تطبیق نهایی:** محاسبات میانی با مقیاس ۳۶ رقم اعشار `BigInt` انجام می‌شوند (`DECIMAL_SCALE = 10^36`). مبالغ نهایی تومان با روش نیمه‌به‌بالا به عدد صحیح گرد می‌شوند (`dRoundInt`) و قسط آخر طوری تطبیق می‌یابد که `sum(principalPortion) === principalToman`، `sum(interestPortion) === totalInterestToman` و `remainingBalance === 0` برقرار باشد. تابع `toRial()` تومان را در `10` ضرب می‌کند.
- **سقف نرخ عقود تجاری:** سقف سود عقود غیرمشارکتی با ارجاع به `23%` بانک مرکزی (بخشنامه `280373/01`) لحاظ شده است.

### محدوده اعتبارسنجی (`calculateLoan`)

| پارامتر | بازه / قاعده مجاز |
| --- | --- |
| `principalToman` | عدد صحیح `1` تا `100,000,000,000` تومان (`100B`) |
| `termMonths` | عدد صحیح `1` تا `360` ماه |
| `annualRatePercent` | `0` تا `100%` (سقف `qarz_al_hasaneh` حداکثر `4%`) |
| `annualStepPercent` | `0` تا `50%` (فقط برای عقود تجاری غیرمشارکتی) |
| `settledAtMonth` | عدد صحیح `1` تا `termMonths - 1` |
| `lateDays` / `daysInYear` | `0` تا `3,650` روز؛ `daysInYear` فقط `365` یا `366` |

### پیش‌فرض‌های وام ازدواج (سهمیه‌های بودجه ۱۴۰۵ · `4%` · `120` ماه · پیش‌فرض `annual_11m`)

| کلید سهمیه | مبلغ اصل | ساختار قرارداد |
| --- | --- | --- |
| `standard_300` | `300M` تومان | `1 × 300M` |
| `youth_350` | `350M` تومان | `1 × 350M` |
| `couple_600` | `600M` تومان | `2 × 300M` (دو قرارداد مستقل) |
| `couple_700` | `700M` تومان | `2 × 350M` (دو قرارداد مستقل) |
| `veteran_600` | `600M` تومان | `1 × 600M` |
| `veteran_700` | `700M` تومان | `1 × 700M` |

*(روش پیش‌فرض `annual_11m` شامل `110` قسط اصل وام و `10` قسط کارمزد سالانه است؛ روش `equal_monthly` نیز پشتیبانی می‌شود.)*

---

## نکات یکپارچه‌سازی سمت سرور

تابع `calculateLoan()` یک ابزار محاسباتی و اعتبارسنجیِ همزمان و خالص است و آگاهانه شامل لایه HTTP نمی‌شود:

- فاقد پوشش `NextResponse`/Express، محدودیت نرخ (rate limiting)، CORS، احراز هویت، محافظت CSRF، محدودیت حجم بدنه یا هدرهای امنیتی است.
- پردازش پارامترهای رشته کوئری (مانند بازگرداندن `400` برای پارامتر جاافتاده یا اعتبارسنجی رشته بولی `"yes"`) باید در آداپتور مسیر API انجام شود.
- خروجی `{ ok: false, status, error, errorCode }` (`403` / `422`) را در اندپوینت خود به پاسخ HTTP نگاشت کنید و کنترل‌های امنیتی انتقال را در محیط عملیاتی اعمال نمایید.

---

## یادداشت مقرراتی

مطابق بخشنامه `136314/05` بانک مرکزی (`1405/06/07`) درباره محدودیت تبلیغات و معامله غیررسمی امتیاز وام، حالت `score_transfer` و حل‌گر مرتبط با آن **عمداً** از انواع عمومی، خروجی‌ها، پیش‌فرض‌ها، رابط کاربری و مستندات این بسته حذف شده‌اند. ارسال `mode: "score_transfer"` در زمان اجرا به `calculateLoan()` پاسخ زیر را برمی‌گرداند:

</div>

```json
{ "ok": false, "status": 403, "errorCode": "MODE_DISABLED_COMPLIANCE" }
```

<div dir="rtl">

---

## توسعه و راستی‌آزمایی

</div>

```bash
npm install
npm run build
npm run typecheck
npm test
npm pack --dry-run
```

<div dir="rtl">

مخزن: https://github.com/Kebabist/open-loan-calculator

## مجوز

[MIT](./LICENSE) — وابستگی‌های همتای اختیاری (`react`، `react-dom`، `lucide-react`) تحت مجوزهای خود باقی می‌مانند؛ فایل [NOTICE](./NOTICE) را ببینید.

</div>
