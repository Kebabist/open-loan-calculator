"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Banknote, Calculator, Calendar, ChevronDown, Info, Percent, Table2 } from "lucide-react";
import type { LoanCalculatorAdapter } from "../core/adapter.js";
import {
  formatCurrency,
  formatNumber,
  formatPersianText,
  toAsciiDigits,
  toPersianDigits,
} from "../core/format.js";
import {
  calculateEarlySettlement,
  calculateEqualInstallments,
  calculateMarriageLoan,
  calculateSteppedInstallments,
  type ContractType,
  type LoanCalculationResult,
  type LoanMode,
  type MarriageTier,
  type QarzMethod,
} from "../core/loan-math.js";
import { type CalculatorLabels, mergeLabels } from "./labels.js";
import { formatGroupedDigits, handleGroupedDigitsChange } from "./persian-input.js";
import {
  AMOUNT_PRESETS,
  CALCULATOR_TABS,
  MARRIAGE_TIERS,
  RATE_PRESETS,
  RATE_PRESETS_EN,
  TERM_PRESETS,
} from "./presets.js";
import { ResultPanel } from "./ResultPanel.js";

export interface LoanCalculatorProps {
  /** Initial calculator mode (default: "equal"). */
  initialMode?: LoanMode;
  /** Initial principal in Toman (default: 300,000,000). */
  initialAmount?: number;
  /** Initial annual profit/fee percentage (default: 18). */
  initialRate?: number;
  /** Initial repayment term in months (default: 36). */
  initialMonths?: number;
  /** Optional explicit initial contract type. */
  initialContractType?: ContractType;
  /** Optional initial Qarz-al-Hasaneh schedule method. */
  initialQarzMethod?: QarzMethod;
  /** Optional initial marriage loan tier. */
  initialMarriageTier?: MarriageTier;
  /** Minimum selectable slider/clamped principal (default: 10,000,000). */
  minAmount?: number;
  /** Maximum selectable slider/clamped principal (default: 1,000,000,000). */
  maxAmount?: number;
  /** Slider step in Toman (default: 10,000,000). */
  amountStep?: number;
  /** Optional custom amount preset buttons. */
  amountPresets?: readonly number[];
  /** Optional custom rate preset buttons. */
  ratePresets?: readonly { r: number; label: string }[];
  /** Optional custom term preset buttons (in months). */
  termPresets?: readonly number[];
  /** Text direction (default: "rtl"). */
  dir?: "rtl" | "ltr";
  /** Display locale for digits & separators (default: "fa-IR"). */
  locale?: "fa-IR" | "en-US";
  /** Primary currency label (default: "تومان" for fa-IR, "Toman" for en-US). */
  currencyLabel?: string;
  /** Secondary equivalent currency label (set to "" to hide). Default: "ریال" / "Rial". */
  secondaryCurrencyLabel?: string;
  /** Multiplier for secondary currency display (default: 10 for Toman → Rial). */
  secondaryCurrencyFactor?: number;
  /** Partial label overrides for custom copy / localization. */
  labels?: Partial<CalculatorLabels>;
  /** Extra CSS class on the root container. */
  className?: string;
  /** Callback invoked when the user clicks the CTA button. */
  onApply?: (
    amount: number,
    rate: number,
    term: number,
    contractType?: ContractType
  ) => void;
  /** Optional host-application adapter hooks. */
  adapter?: LoanCalculatorAdapter;
  /** Optional callback invoked whenever the computed result updates. */
  onChange?: (result: LoanCalculationResult) => void;
  /** Controls visibility of the CTA button (default: true when onApply or adapter.onApply is set). */
  showApplyButton?: boolean;
}

export function LoanCalculator({
  initialMode = "equal",
  initialAmount,
  initialRate = 18,
  initialMonths = 36,
  initialContractType,
  initialQarzMethod,
  initialMarriageTier = "standard_300",
  minAmount = 10_000_000,
  maxAmount = 1_000_000_000,
  amountStep = 10_000_000,
  amountPresets = AMOUNT_PRESETS,
  ratePresets,
  termPresets = TERM_PRESETS,
  dir = "rtl",
  locale = "fa-IR",
  currencyLabel,
  secondaryCurrencyLabel,
  secondaryCurrencyFactor = 10,
  labels: labelOverrides,
  className = "",
  onApply,
  adapter,
  onChange,
  showApplyButton,
}: LoanCalculatorProps) {
  const uid = useId();
  const labels = useMemo(() => mergeLabels(locale, labelOverrides), [locale, labelOverrides]);
  const effectiveRatePresets = ratePresets ?? (locale === "en-US" ? RATE_PRESETS_EN : RATE_PRESETS);
  const primaryCurrency = currencyLabel ?? (locale === "en-US" ? "Toman" : "تومان");
  const secondaryCurrency =
    secondaryCurrencyLabel !== undefined
      ? secondaryCurrencyLabel || undefined
      : locale === "en-US"
      ? "Rial"
      : "ریال";

  const fmtDigits = (v: number | string) =>
    locale === "fa-IR" ? toPersianDigits(v) : String(v);
  const fmtMoney = (v: number) => formatCurrency(v, primaryCurrency, locale);
  const fmtNum = (v: number) => formatNumber(v, locale);
  const pctSign = locale === "fa-IR" ? "٪" : "%";

  const defaultContract: ContractType =
    initialContractType ?? (initialRate <= 4 ? "qarz_al_hasaneh" : "morabaha");

  const [mode, setMode] = useState<LoanMode>(initialMode);
  const [amount, setAmount] = useState<number>(initialAmount ?? 300_000_000);
  const [rate, setRate] = useState<number>(initialRate);
  const [months, setMonths] = useState<number>(initialMonths);
  const [contractType, setContractType] = useState<ContractType>(defaultContract);
  const [qarzMethod, setQarzMethod] = useState<QarzMethod>(initialQarzMethod ?? "equal_monthly");
  const [marriageQarzMethod, setMarriageQarzMethod] = useState<QarzMethod>(initialQarzMethod ?? "annual_11m");
  const [allowIllustrativePartialYear, setAllowIllustrativePartialYear] = useState(false);
  const [annualStep, setAnnualStep] = useState<number>(10);
  const [settledAtMonth, setSettledAtMonth] = useState<number>(Math.min(12, Math.max(1, initialMonths - 1)));
  const [isAmountFocused, setIsAmountFocused] = useState(false);
  const [rawAmountInput, setRawAmountInput] = useState("");
  const [isRateFocused, setIsRateFocused] = useState(false);
  const [rawRateInput, setRawRateInput] = useState("");
  const [isTermFocused, setIsTermFocused] = useState(false);
  const [rawTermInput, setRawTermInput] = useState("");
  const [lastValidRate, setLastValidRate] = useState<number>(initialRate);
  const rateFocusSnapshotRef = useRef<{ rate: number; contractType: ContractType }>({
    rate: initialRate,
    contractType: defaultContract,
  });
  const [marriageTier, setMarriageTier] = useState<MarriageTier>(initialMarriageTier);
  const [showSchedule, setShowSchedule] = useState(false);

  useEffect(() => {
    if (initialAmount !== undefined) {
      setAmount(initialAmount);
    }
  }, [initialAmount]);

  const handleSelectRatePreset = (nextRate: number) => {
    setRate(nextRate);
    setLastValidRate(nextRate);
    setRawRateInput(String(nextRate));
    if (nextRate <= 4) {
      setContractType("qarz_al_hasaneh");
    } else {
      setContractType("morabaha");
      setAllowIllustrativePartialYear(false);
    }
  };

  const handleModeChange = (nextMode: LoanMode) => {
    setMode(nextMode);
    if (nextMode !== "equal" && nextMode !== "early_settlement") {
      setAllowIllustrativePartialYear(false);
    }
    if (nextMode === "stepped" && rate <= 4) {
      setRate(18);
      setLastValidRate(18);
      setRawRateInput("18");
      setContractType("morabaha");
    }
  };

  const clampedSettledMonth = Math.min(Math.max(1, settledAtMonth), Math.max(1, months - 1));
  const effectiveContract: ContractType =
    rate > 4 && contractType === "qarz_al_hasaneh" ? "morabaha" : contractType;

  const isAnnual11mPartialYear =
    (mode === "equal" || mode === "early_settlement") &&
    effectiveContract === "qarz_al_hasaneh" &&
    qarzMethod === "annual_11m" &&
    rate > 0 &&
    months % 12 !== 0;
  const effectiveAllowIllustrative = isAnnual11mPartialYear && allowIllustrativePartialYear;
  const partialYearPolicy = effectiveAllowIllustrative ? "illustrative_prorated" : "restrict";

  const calc = useMemo(() => {
    if (mode === "stepped") {
      const steppedContract: Exclude<ContractType, "qarz_al_hasaneh"> =
        effectiveContract === "qarz_al_hasaneh" ? "morabaha" : effectiveContract;
      return calculateSteppedInstallments(amount, rate, months, annualStep, true, steppedContract);
    }
    if (mode === "early_settlement") {
      return calculateEarlySettlement(amount, rate, months, clampedSettledMonth, {
        contractType: effectiveContract,
        qarzMethod,
        partialYearPolicy,
      });
    }
    if (mode === "marriage") {
      return calculateMarriageLoan(marriageTier, marriageQarzMethod);
    }
    return calculateEqualInstallments(amount, rate, months, {
      includeSchedule: true,
      contractType: effectiveContract,
      qarzMethod,
      partialYearPolicy,
    });
  }, [
    mode,
    amount,
    rate,
    months,
    annualStep,
    clampedSettledMonth,
    effectiveContract,
    qarzMethod,
    partialYearPolicy,
    marriageTier,
    marriageQarzMethod,
  ]);

  const onChangeRef = useRef(onChange);
  const adapterRef = useRef(adapter);
  onChangeRef.current = onChange;
  adapterRef.current = adapter;

  useEffect(() => {
    if (!calc.errorCode) {
      onChangeRef.current?.(calc);
      adapterRef.current?.onCalculate?.(calc);
    }
  }, [calc]);

  const hasError = Boolean(calc.errorCode);
  const amountEmptyWhileEditing = isAmountFocused && rawAmountInput.trim() === "";

  const yearlyStepRows = useMemo(() => {
    if (mode !== "stepped" || !calc.amortizationSchedule?.length) return [];
    const rows: {
      year: number;
      startMonth: number;
      endMonth: number;
      payment: number;
      ratioPct: number;
    }[] = [];
    const firstPmt = calc.amortizationSchedule[0]?.payment || 1;
    const totalYears = Math.ceil(calc.amortizationSchedule.length / 12);
    for (let y = 0; y < totalYears; y++) {
      const startIdx = y * 12;
      const endIdx = Math.min(calc.amortizationSchedule.length, (y + 1) * 12) - 1;
      const payment = calc.amortizationSchedule[startIdx]?.payment || 0;
      rows.push({
        year: y + 1,
        startMonth: startIdx + 1,
        endMonth: endIdx + 1,
        payment,
        ratioPct: (payment / firstPmt) * 100,
      });
    }
    return rows;
  }, [mode, calc.amortizationSchedule]);

  const handleApply = () => {
    if (hasError) return;
    if (onApply) {
      onApply(calc.principalToman, calc.annualRatePercent, calc.termMonths, calc.contractType);
    }
    if (adapter?.onApply) {
      void adapter.onApply({
        principalToman: calc.principalToman,
        annualRatePercent: calc.annualRatePercent,
        termMonths: calc.termMonths,
        contractType: calc.contractType,
        mode,
        qarzMethod: mode === "marriage" ? marriageQarzMethod : qarzMethod,
        marriageTier: mode === "marriage" ? marriageTier : undefined,
        settledAtMonth: mode === "early_settlement" ? clampedSettledMonth : undefined,
        result: calc,
      });
    }
  };

  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const handleTabKeyDown = (e: React.KeyboardEvent, idx: number) => {
    let nextIdx: number | null = null;
    const forwardKey = dir === "rtl" ? "ArrowLeft" : "ArrowRight";
    const backKey = dir === "rtl" ? "ArrowRight" : "ArrowLeft";
    if (e.key === forwardKey) {
      nextIdx = (idx + 1) % CALCULATOR_TABS.length;
    } else if (e.key === backKey) {
      nextIdx = (idx - 1 + CALCULATOR_TABS.length) % CALCULATOR_TABS.length;
    } else if (e.key === "Home") {
      nextIdx = 0;
    } else if (e.key === "End") {
      nextIdx = CALCULATOR_TABS.length - 1;
    }
    if (nextIdx !== null) {
      e.preventDefault();
      handleModeChange(CALCULATOR_TABS[nextIdx].key);
      tabRefs.current[nextIdx]?.focus();
    }
  };

  const [announcement, setAnnouncement] = useState("");
  useEffect(() => {
    setAnnouncement("");
  }, [locale]);
  useEffect(() => {
    const timer = setTimeout(() => {
      if (calc.errorCode || calc.errorMessage) {
        const errText =
          locale === "en-US"
            ? (calc.errorCode && labels.errorMessages?.[calc.errorCode]) || labels.errorFallbackTitle
            : formatPersianText(calc.errorMessage);
        setAnnouncement(`${labels.announcementErrorPrefix}${errText}`);
      } else {
        setAnnouncement(
          `${labels.announcementMonthlyLabel} ${fmtMoney(calc.monthlyPayment)}; ${labels.announcementTotalLabel} ${fmtMoney(calc.totalPaymentToman)}`
        );
      }
    }, 700);
    return () => clearTimeout(timer);
  }, [
    calc.monthlyPayment,
    calc.totalPaymentToman,
    calc.errorMessage,
    locale,
    primaryCurrency,
    labels.announcementErrorPrefix,
    labels.announcementMonthlyLabel,
    labels.announcementTotalLabel,
  ]);

  const safeMin = Math.min(minAmount, maxAmount);
  const safeMax = Math.max(minAmount, maxAmount);
  const fmtBound = (val: number) => {
    if (val >= 1_000_000_000 && val % 1_000_000_000 === 0) {
      const b = val / 1_000_000_000;
      return locale === "en-US" ? `${b}B ${primaryCurrency}` : `${fmtDigits(b)} میلیارد ${primaryCurrency}`;
    }
    if (val >= 1_000_000 && val % 1_000_000 === 0) {
      const m = val / 1_000_000;
      return locale === "en-US" ? `${m}M ${primaryCurrency}` : `${fmtDigits(m)} میلیون ${primaryCurrency}`;
    }
    return fmtMoney(val);
  };
  const resolvedMinLabel = labelOverrides?.amountMinLabel ?? fmtBound(safeMin);
  const resolvedMaxLabel = labelOverrides?.amountMaxLabel ?? fmtBound(safeMax);
  const clampedAmount = Math.min(safeMax, Math.max(safeMin, amount));
  const amountRange = Math.max(1, safeMax - safeMin);
  const amountSliderPct = ((clampedAmount - safeMin) / amountRange) * 100;
  const settlementMax = Math.max(1, months - 1);
  const settlementPct =
    settlementMax > 1 ? ((clampedSettledMonth - 1) / (settlementMax - 1)) * 100 : 100;
  const annualFees = calc.estimateMeta?.annualFeeInstallments;
  const shouldShowCta = showApplyButton ?? Boolean(onApply || adapter?.onApply);

  const tabpanelId = `${uid}-tabpanel`;
  const scheduleId = `${uid}-schedule`;
  const amountInputId = `${uid}-amount`;
  const rateInputId = `${uid}-rate`;
  const termInputId = `${uid}-term`;

  return (
    <section
      dir={dir}
      className={`olc-root ${className}`.trim()}
      aria-label={labels.containerAriaLabel}
    >
      {/* 1. Header Strip */}
      <div className="olc-header">
        <div className="olc-header-brand">
          <div className="olc-header-icon">
            <Calculator className="olc-icon-md" aria-hidden="true" />
          </div>
          <div className="olc-min-0">
            <h3 className="olc-header-title">{labels.headerTitle}</h3>
            <p className="olc-header-subtitle">{labels.headerSubtitle}</p>
          </div>
        </div>
        <div className="olc-header-badge">
          <Info className="olc-icon-xs olc-text-gold" aria-hidden="true" />
          <span>{labels.headerBadge}</span>
        </div>
      </div>

      {/* 2. Mode Switcher Tabs */}
      <div className="olc-tabs" role="tablist" aria-label={labels.tablistAriaLabel}>
        {CALCULATOR_TABS.map((tab, idx) => (
          <button
            key={tab.key}
            ref={(el) => {
              tabRefs.current[idx] = el;
            }}
            id={`${uid}-tab-${tab.key}`}
            type="button"
            role="tab"
            aria-selected={mode === tab.key}
            aria-controls={tabpanelId}
            tabIndex={mode === tab.key ? 0 : -1}
            onKeyDown={(e) => handleTabKeyDown(e, idx)}
            onClick={() => handleModeChange(tab.key)}
            className={`olc-tab olc-focus ${mode === tab.key ? "olc-tab-active" : ""}`}
          >
            {labels.tabs[tab.key]}
          </button>
        ))}
      </div>

      {/* 3. Two-Column Layout: Controls + Results Ledger */}
      <div
        id={tabpanelId}
        role="tabpanel"
        aria-labelledby={`${uid}-tab-${mode}`}
        className="olc-grid"
      >
        {/* Controls Column */}
        <div className="olc-controls">
          {mode === "marriage" ? (
            <div className="olc-section olc-animate-fade">
              <div className="olc-notice-gold">
                <strong>{labels.marriageNoticeTitle}</strong> {labels.marriageNoticeBody}
              </div>
              <span className="olc-label-text">{labels.marriageTierLabel}</span>
              <div className="olc-tier-grid">
                {MARRIAGE_TIERS.map((tier) => (
                  <button
                    key={tier.key}
                    type="button"
                    aria-pressed={marriageTier === tier.key}
                    onClick={() => setMarriageTier(tier.key)}
                    className={`olc-tier-btn olc-focus ${
                      marriageTier === tier.key ? "olc-btn-navy-active" : ""
                    }`}
                  >
                    <span className="olc-tier-title">{labels.marriageTiers[tier.key].title}</span>
                    <span className="olc-tier-desc">{labels.marriageTiers[tier.key].desc}</span>
                  </button>
                ))}
              </div>

              <div className="olc-subsection">
                <span className="olc-label-sm">{labels.marriageMethodLabel}</span>
                <div className="olc-grid-2">
                  {(["annual_11m", "equal_monthly"] as QarzMethod[]).map((methodKey) => (
                    <button
                      key={methodKey}
                      type="button"
                      aria-pressed={marriageQarzMethod === methodKey}
                      onClick={() => setMarriageQarzMethod(methodKey)}
                      className={`olc-option-btn olc-focus ${
                        marriageQarzMethod === methodKey ? "olc-btn-emerald-active" : ""
                      }`}
                    >
                      {labels.qarzMethods[methodKey]}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <>
              {/* Amount Slider & Direct Numeric Input */}
              <div className="olc-field">
                <div className="olc-field-head">
                  <label htmlFor={amountInputId} className="olc-label">
                    <Banknote className="olc-icon-sm olc-text-gold" aria-hidden="true" />
                    <span>{labels.amountLabel}</span>
                  </label>
                  <div className="olc-input-group">
                    <input
                      id={amountInputId}
                      name="loanAmount"
                      type="text"
                      inputMode="numeric"
                      dir="ltr"
                      autoComplete="off"
                      aria-label={labels.amountAriaLabel}
                      value={
                        isAmountFocused
                          ? formatGroupedDigits(rawAmountInput, locale)
                          : formatNumber(Math.round(amount), locale)
                      }
                      onFocus={() => {
                        setIsAmountFocused(true);
                        setRawAmountInput(String(Math.round(amount)));
                      }}
                      onBlur={() => {
                        setIsAmountFocused(false);
                        const trimmed = rawAmountInput.trim();
                        if (trimmed === "") {
                          setAmount((prev) =>
                            Math.min(safeMax, Math.max(safeMin, prev || 300_000_000))
                          );
                          return;
                        }
                        const parsed = Number(trimmed);
                        if (Number.isFinite(parsed) && parsed > 0) {
                          setAmount(Math.min(safeMax, Math.max(safeMin, Math.round(parsed))));
                        }
                      }}
                      onChange={(e) => {
                        const raw = handleGroupedDigitsChange(e, setRawAmountInput, {
                          maxDigits: 12,
                          locale,
                        });
                        if (raw.trim() === "") return;
                        const val = Number(raw);
                        if (Number.isFinite(val)) setAmount(val);
                      }}
                      className="olc-input olc-input-amount olc-focus"
                    />
                    <span className="olc-unit">{primaryCurrency}</span>
                  </div>
                </div>

                {amountEmptyWhileEditing && (
                  <p className="olc-hint" role="note">
                    {labels.amountEmptyHint}
                  </p>
                )}

                <div dir="ltr" className="olc-range-wrap">
                  <input
                    type="range"
                    min={safeMin}
                    max={safeMax}
                    step={amountStep}
                    value={clampedAmount}
                    aria-label={labels.amountSliderAriaLabel}
                    aria-valuetext={fmtMoney(clampedAmount)}
                    onChange={(e) => setAmount(Number(e.target.value))}
                    style={{
                      background: `linear-gradient(to right, var(--olc-navy-900) ${amountSliderPct}%, var(--olc-slate-200) ${amountSliderPct}%)`,
                    }}
                    className="olc-range olc-focus"
                  />
                  <div className="olc-range-bounds" dir="ltr">
                    <span dir={dir}>{resolvedMinLabel}</span>
                    <span dir={dir}>{resolvedMaxLabel}</span>
                  </div>
                </div>

                <div className="olc-preset-grid-3">
                  {amountPresets.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      aria-pressed={amount === preset}
                      onClick={() => setAmount(preset)}
                      className={`olc-preset-btn olc-focus ${
                        amount === preset ? "olc-btn-navy-active" : ""
                      }`}
                    >
                      {fmtDigits(preset / 1_000_000)} {labels.amountPresetSuffix}
                    </button>
                  ))}
                </div>
              </div>

              {/* Rate Selector + Custom Input */}
              <div className="olc-field">
                <div className="olc-field-head">
                  <label htmlFor={rateInputId} className="olc-label">
                    <Percent className="olc-icon-sm olc-text-emerald" aria-hidden="true" />
                    <span>{labels.rateLabel}</span>
                  </label>
                  <div className="olc-input-group">
                    <input
                      id={rateInputId}
                      name="annualRatePercent"
                      type="text"
                      inputMode="decimal"
                      dir="ltr"
                      autoComplete="off"
                      aria-label={labels.rateAriaLabel}
                      value={isRateFocused ? fmtDigits(rawRateInput) : fmtDigits(rate)}
                      onFocus={() => {
                        setIsRateFocused(true);
                        setRawRateInput(String(rate));
                        rateFocusSnapshotRef.current = {
                          rate: rate >= 0 && rate <= 100 ? rate : lastValidRate,
                          contractType: effectiveContract,
                        };
                      }}
                      onBlur={() => {
                        setIsRateFocused(false);
                        const trimmed = toAsciiDigits(rawRateInput).replace(/\u066B/g, ".").trim();
                        const restoreSnapshot = () => {
                          const snap = rateFocusSnapshotRef.current;
                          setRate(snap.rate);
                          setLastValidRate(snap.rate);
                          setRawRateInput(String(snap.rate));
                          setContractType(snap.contractType);
                        };
                        if (trimmed === "" || trimmed === ".") {
                          restoreSnapshot();
                          return;
                        }
                        const parsed = Number(trimmed);
                        if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 100) {
                          setRate(parsed);
                          setLastValidRate(parsed);
                          if (parsed > 4 && contractType === "qarz_al_hasaneh") {
                            setContractType("morabaha");
                            setAllowIllustrativePartialYear(false);
                          }
                        } else {
                          restoreSnapshot();
                        }
                      }}
                      onChange={(e) => {
                        const clean = toAsciiDigits(e.target.value)
                          .replace(/\u066B/g, ".")
                          .replace(/[^0-9.]/g, "");
                        const parts = clean.split(".");
                        const normalized =
                          parts.length > 2 ? `${parts[0]}.${parts.slice(1).join("")}` : clean;
                        setRawRateInput(normalized);
                        if (normalized === "" || normalized === ".") return;
                        const val = Number(normalized);
                        if (Number.isFinite(val)) {
                          setRate(val);
                          if (val > 4 && contractType === "qarz_al_hasaneh") {
                            setContractType("morabaha");
                            setAllowIllustrativePartialYear(false);
                          }
                        }
                      }}
                      className="olc-input olc-input-sm olc-input-rate olc-focus"
                    />
                    <span className="olc-unit">{labels.rateUnit}</span>
                  </div>
                </div>
                {rate > 23 && rate <= 100 && (
                  <p className="olc-warning-inline" role="note">
                    {labels.rateCeilingWarning}
                  </p>
                )}
                <div className="olc-preset-grid-4">
                  {effectiveRatePresets.map((item) => {
                    const disabledQarzInStepped = mode === "stepped" && item.r <= 4;
                    return (
                      <button
                        key={item.r}
                        type="button"
                        disabled={disabledQarzInStepped}
                        aria-pressed={rate === item.r}
                        onClick={() => handleSelectRatePreset(item.r)}
                        className={`olc-preset-btn olc-bold olc-focus ${
                          rate === item.r && !disabledQarzInStepped ? "olc-btn-emerald-active" : ""
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>

                {(mode === "equal" || mode === "early_settlement") && rate <= 4 && (
                  <div className="olc-subbox olc-animate-fade">
                    <span className="olc-label-xs">{labels.contractSelectorLabel}</span>
                    <div className="olc-grid-3">
                      <button
                        type="button"
                        aria-pressed={
                          effectiveContract === "qarz_al_hasaneh" && qarzMethod === "equal_monthly"
                        }
                        onClick={() => {
                          setContractType("qarz_al_hasaneh");
                          setQarzMethod("equal_monthly");
                          setAllowIllustrativePartialYear(false);
                        }}
                        className={`olc-option-btn-sm olc-focus ${
                          effectiveContract === "qarz_al_hasaneh" && qarzMethod === "equal_monthly"
                            ? "olc-btn-navy-active"
                            : ""
                        }`}
                      >
                        {labels.qarzEqualMonthlyOption}
                      </button>
                      <button
                        type="button"
                        aria-pressed={
                          effectiveContract === "qarz_al_hasaneh" && qarzMethod === "annual_11m"
                        }
                        onClick={() => {
                          setContractType("qarz_al_hasaneh");
                          setQarzMethod("annual_11m");
                        }}
                        className={`olc-option-btn-sm olc-focus ${
                          effectiveContract === "qarz_al_hasaneh" && qarzMethod === "annual_11m"
                            ? "olc-btn-navy-active"
                            : ""
                        }`}
                      >
                        {labels.qarzAnnual11mOption}
                      </button>
                      <button
                        type="button"
                        aria-pressed={effectiveContract === "morabaha"}
                        onClick={() => {
                          setContractType("morabaha");
                          setAllowIllustrativePartialYear(false);
                        }}
                        className={`olc-option-btn-sm olc-focus ${
                          effectiveContract === "morabaha" ? "olc-btn-navy-active" : ""
                        }`}
                      >
                        {labels.morabahaPreferentialOption}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Term Selector + Custom Input */}
              <div className="olc-field">
                <div className="olc-field-head">
                  <label htmlFor={termInputId} className="olc-label">
                    <Calendar className="olc-icon-sm olc-text-cyan" aria-hidden="true" />
                    <span>{labels.termLabel}</span>
                  </label>
                  <div className="olc-input-group">
                    <input
                      id={termInputId}
                      name="termMonths"
                      type="text"
                      inputMode="numeric"
                      dir="ltr"
                      autoComplete="off"
                      aria-label={labels.termAriaLabel}
                      value={isTermFocused ? fmtDigits(rawTermInput) : fmtDigits(months)}
                      onFocus={() => {
                        setIsTermFocused(true);
                        setRawTermInput(String(months));
                      }}
                      onBlur={() => {
                        setIsTermFocused(false);
                        const parsed = Number(toAsciiDigits(rawTermInput));
                        if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 360) {
                          setMonths(parsed);
                          if (parsed % 12 === 0) setAllowIllustrativePartialYear(false);
                        }
                      }}
                      onChange={(e) => {
                        const clean = toAsciiDigits(e.target.value).replace(/\D/g, "").slice(0, 3);
                        setRawTermInput(clean);
                        if (clean === "") return;
                        const parsed = Number(clean);
                        if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 360) {
                          setMonths(parsed);
                          if (parsed % 12 === 0) setAllowIllustrativePartialYear(false);
                        }
                      }}
                      className="olc-input olc-input-sm olc-focus"
                    />
                    <span className="olc-unit olc-tabular">
                      {labels.termUnit} ({fmtDigits(Number((months / 12).toFixed(1)))}{" "}
                      {labels.yearsUnit})
                    </span>
                  </div>
                </div>
                <div className="olc-preset-grid-5">
                  {termPresets.map((m) => (
                    <button
                      key={m}
                      type="button"
                      aria-pressed={months === m}
                      onClick={() => {
                        setMonths(m);
                        setRawTermInput(String(m));
                        if (m % 12 === 0) setAllowIllustrativePartialYear(false);
                      }}
                      className={`olc-preset-btn olc-bold olc-focus ${
                        months === m ? "olc-btn-navy-active" : ""
                      }`}
                    >
                      {fmtDigits(m)} {labels.termPresetSuffix}
                    </button>
                  ))}
                </div>
                {isAnnual11mPartialYear && (
                  <div className="olc-partial-year">
                    <div className="olc-partial-actions">
                      <button
                        type="button"
                        onClick={() => {
                          const nearest = Math.max(12, Math.round(months / 12) * 12);
                          setMonths(nearest);
                          setRawTermInput(String(nearest));
                          setAllowIllustrativePartialYear(false);
                        }}
                        className="olc-chip-btn olc-focus"
                      >
                        {labels.setNearestMultiplePrefix}{" "}
                        {fmtDigits(Math.max(12, Math.round(months / 12) * 12))}{" "}
                        {labels.setNearestMultipleSuffix}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setQarzMethod("equal_monthly");
                          setAllowIllustrativePartialYear(false);
                        }}
                        className="olc-chip-btn olc-focus"
                      >
                        {labels.switchToEqualMonthly}
                      </button>
                    </div>
                    <label className="olc-checkbox-row">
                      <input
                        type="checkbox"
                        checked={effectiveAllowIllustrative}
                        onChange={(e) => setAllowIllustrativePartialYear(e.target.checked)}
                        className="olc-checkbox olc-focus"
                      />
                      <span>{labels.illustrativeCheckboxLabel}</span>
                    </label>
                  </div>
                )}
              </div>

              {/* Stepped Extra Control */}
              {mode === "stepped" && (
                <div className="olc-subbox olc-animate-fade">
                  <div className="olc-field-head">
                    <span className="olc-label-sm">{labels.steppedLabel}</span>
                    <span className="olc-label-sm olc-tabular">
                      {fmtDigits(annualStep)}
                      {pctSign} {labels.steppedSuffix}
                    </span>
                  </div>
                  <div className="olc-grid-3">
                    {[5, 10, 20].map((s) => (
                      <button
                        key={s}
                        type="button"
                        aria-pressed={annualStep === s}
                        onClick={() => setAnnualStep(s)}
                        className={`olc-option-btn olc-focus ${
                          annualStep === s ? "olc-btn-navy-active" : ""
                        }`}
                      >
                        {fmtDigits(s)}
                        {pctSign} {labels.steppedButtonSuffix}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Early Settlement Extra Control */}
              {mode === "early_settlement" && (
                <div className="olc-subbox-emerald olc-animate-fade">
                  <div className="olc-field-head">
                    <span className="olc-label-sm olc-text-emerald-deep">
                      {labels.settlementMonthLabel}
                    </span>
                    <span className="olc-settlement-val olc-tabular">
                      {labels.settlementInstallmentWord} {fmtDigits(clampedSettledMonth)}{" "}
                      {labels.settlementOfWord} {fmtDigits(months)}
                    </span>
                  </div>
                  <div dir="ltr" className="olc-range-wrap">
                    <input
                      type="range"
                      min={1}
                      max={settlementMax}
                      value={clampedSettledMonth}
                      aria-label={labels.settlementSliderAriaLabel}
                      aria-valuetext={`${labels.settlementInstallmentWord} ${fmtDigits(
                        clampedSettledMonth
                      )} ${labels.settlementOfWord} ${fmtDigits(months)}`}
                      onChange={(e) => setSettledAtMonth(Number(e.target.value))}
                      style={{
                        background: `linear-gradient(to right, var(--olc-emerald-700) ${settlementPct}%, var(--olc-emerald-200) ${settlementPct}%)`,
                      }}
                      className="olc-range olc-focus"
                    />
                    <div className="olc-range-bounds olc-text-emerald-dark" dir="ltr">
                      <span dir={dir}>
                        {labels.settlementInstallmentWord} {fmtDigits(1)}
                      </span>
                      <span dir={dir}>
                        {labels.settlementInstallmentWord} {fmtDigits(settlementMax)}
                      </span>
                    </div>
                  </div>
                  <p className="olc-settlement-note">
                    {effectiveContract === "qarz_al_hasaneh"
                      ? labels.settlementQarzNote
                      : labels.settlementCommercialNote}
                  </p>
                </div>
              )}
            </>
          )}
        </div>

        {/* Results Column */}
        <ResultPanel
          mode={mode}
          calc={calc}
          effectiveContract={effectiveContract}
          settledAtMonth={clampedSettledMonth}
          locale={locale}
          dir={dir}
          currencyLabel={primaryCurrency}
          secondaryCurrencyLabel={secondaryCurrency}
          secondaryCurrencyFactor={secondaryCurrencyFactor}
          labels={labels}
          announcement={announcement}
          showApplyButton={shouldShowCta}
          onApply={handleApply}
        />
      </div>

      {/* 4. Full-Width Collapsible Schedule */}
      {!hasError && (
        <div className="olc-schedule-wrap">
          <button
            type="button"
            aria-expanded={showSchedule}
            aria-controls={scheduleId}
            onClick={() => setShowSchedule((prev) => !prev)}
            className="olc-schedule-toggle olc-focus"
          >
            <span className="olc-schedule-toggle-text">
              <Table2 className="olc-icon-sm olc-text-navy" aria-hidden="true" />
              <span>
                {annualFees && annualFees.length > 0
                  ? labels.scheduleToggleAnnual
                  : mode === "stepped"
                  ? labels.scheduleToggleStepped
                  : labels.scheduleToggleStandard}
              </span>
            </span>
            <ChevronDown
              className={`olc-icon-sm olc-chevron ${showSchedule ? "olc-chevron-open" : ""}`}
              aria-hidden="true"
            />
          </button>

          {showSchedule && (
            <div id={scheduleId} className="olc-schedule-panel olc-animate-fade">
              {annualFees && annualFees.length > 0 && (
                <div className="olc-table-section">
                  <h5 className="olc-table-heading">{labels.annualFeeTableHeading}</h5>
                  <div className="olc-table-scroll" role="region" tabIndex={0} aria-label={labels.annualFeeTableHeading}>
                    <table className="olc-table">
                      <thead>
                        <tr>
                          <th scope="col">{labels.annualFeeColYear}</th>
                          <th scope="col">{labels.annualFeeColDueMonth}</th>
                          <th scope="col">{labels.annualFeeColStartBalance}</th>
                          <th scope="col">{labels.annualFeeColFee}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {annualFees.map((fee, idx) => {
                          const dueMonth = idx * 12 + 1;
                          const schedRow = calc.amortizationSchedule?.[dueMonth - 1];
                          const yearStartBal = schedRow
                            ? schedRow.remainingBalance + schedRow.principalPortion
                            : calc.principalToman;
                          return (
                            <tr key={idx}>
                              <td className="olc-bold olc-text-navy-deep">
                                {labels.yearWord} {fmtDigits(idx + 1)}
                              </td>
                              <td className="olc-text-subtle">
                                {labels.monthWord} {fmtDigits(dueMonth)}
                              </td>
                              <td>{fmtMoney(yearStartBal)}</td>
                              <td className="olc-bold olc-text-amber">{fmtMoney(fee)}</td>
                            </tr>
                          );
                        })}
                        <tr className="olc-table-total">
                          <td colSpan={3}>{labels.annualFeeTotalLabel}</td>
                          <td>{fmtMoney(calc.totalInterestToman)}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {yearlyStepRows.length > 0 && (
                <div className="olc-table-section">
                  <h5 className="olc-table-heading">{labels.steppedSummaryHeading}</h5>
                  <div className="olc-table-scroll" role="region" tabIndex={0} aria-label={labels.steppedSummaryHeading}>
                    <table className="olc-table">
                      <thead>
                        <tr>
                          <th scope="col">{labels.steppedColYear}</th>
                          <th scope="col">{labels.steppedColRange}</th>
                          <th scope="col">{labels.steppedColPayment}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {yearlyStepRows.map((row) => (
                          <tr key={row.year}>
                            <td className="olc-bold olc-text-navy-deep">
                              {labels.yearWord} {fmtDigits(row.year)}
                            </td>
                            <td className="olc-text-subtle">
                              {labels.monthWord} {fmtDigits(row.startMonth)} {labels.rangeToWord}{" "}
                              {fmtDigits(row.endMonth)}
                            </td>
                            <td className="olc-bold olc-text-navy-deep">
                              {fmtMoney(row.payment)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {calc.amortizationSchedule && calc.amortizationSchedule.length > 0 && (
                <div className="olc-table-section">
                  <h5 className="olc-table-heading">
                    {labels.monthlyTableHeadingPrefix}
                    {fmtDigits(calc.amortizationSchedule.length)}{" "}
                    {labels.monthlyTableHeadingSuffix}
                  </h5>
                  <div className="olc-table-scroll olc-table-scroll-tall" role="region" tabIndex={0} aria-label={`${labels.monthlyTableHeadingPrefix}${fmtDigits(calc.amortizationSchedule.length)} ${labels.monthlyTableHeadingSuffix}`}>
                    <table className="olc-table olc-table-compact">
                      <thead>
                        <tr>
                          <th scope="col">{labels.monthlyColMonth}</th>
                          <th scope="col">{labels.monthlyColPayment}</th>
                          <th scope="col">{labels.monthlyColPrincipal}</th>
                          <th scope="col">
                            {calc.contractType === "qarz_al_hasaneh"
                              ? labels.monthlyColFee
                              : labels.monthlyColProfit}
                          </th>
                          <th scope="col">{labels.monthlyColBalance}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {calc.amortizationSchedule.map((row) => {
                          const isCutoff =
                            mode === "early_settlement" && row.month === clampedSettledMonth;
                          return (
                            <tr key={row.month} className={isCutoff ? "olc-row-cutoff" : ""}>
                              <td>
                                {fmtDigits(row.month)}
                                {isCutoff ? ` ${labels.settlementCutoffTag}` : ""}
                              </td>
                              <td className="olc-semibold">{fmtNum(row.payment)}</td>
                              <td className="olc-text-muted">{fmtNum(row.principalPortion)}</td>
                              <td className="olc-text-amber">{fmtNum(row.interestPortion)}</td>
                              <td className="olc-text-navy-deep">{fmtNum(row.remainingBalance)}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

export default LoanCalculator;
