"use client";

import { AlertTriangle, ArrowLeft, ArrowRight, Gift, ShieldAlert, TrendingUp } from "lucide-react";
import {
  formatCurrency,
  formatNumber,
  formatPersianText,
  toPersianDigits,
} from "../core/format.js";
import type { ContractType, LoanCalculationResult, LoanMode } from "../core/loan-math.js";
import type { CalculatorLabels } from "./labels.js";

export interface ResultPanelProps {
  mode: LoanMode;
  calc: LoanCalculationResult;
  effectiveContract: ContractType;
  settledAtMonth?: number;
  locale: "fa-IR" | "en-US";
  dir: "rtl" | "ltr";
  currencyLabel: string;
  secondaryCurrencyLabel?: string;
  secondaryCurrencyFactor?: number;
  labels: CalculatorLabels;
  announcement: string;
  showApplyButton: boolean;
  onApply: () => void;
}

export function ResultPanel({
  mode,
  calc,
  effectiveContract,
  settledAtMonth,
  locale,
  dir,
  currencyLabel,
  secondaryCurrencyLabel,
  secondaryCurrencyFactor = 10,
  labels,
  announcement,
  showApplyButton,
  onApply,
}: ResultPanelProps) {
  const fmtDigits = (v: number | string) =>
    locale === "fa-IR" ? toPersianDigits(v) : String(v);
  const fmtMoney = (v: number) => formatCurrency(v, currencyLabel, locale);
  const fmtErr = (code?: string, msg?: string) => {
    if (locale === "en-US") {
      return (code && labels.errorMessages?.[code]) || labels.errorFallbackTitle;
    }
    return formatPersianText(msg);
  };

  const hasError = Boolean(calc.errorCode);
  const isAnnual11mView = calc.qarzMethod === "annual_11m" && !hasError;
  const isCoupleMarriage = mode === "marriage" && calc.estimateMeta?.contractCount === 2;
  const interestPercentage = calc.interestToPaymentRatioPercent;
  const principalPercentage = Math.max(0, 100 - interestPercentage);
  const secondaryEquivalent = secondaryCurrencyLabel
    ? formatNumber(calc.monthlyPayment * secondaryCurrencyFactor, locale)
    : undefined;
  const errorTitle =
    (calc.errorCode && labels.errorTitles[calc.errorCode]) || labels.errorFallbackTitle;

  const settlementBreakdown = calc.earlySettlementBreakdown;
  const remainingPrincipalAtSettlement =
    settlementBreakdown?.remainingPrincipalToman ??
    (mode === "early_settlement" && settledAtMonth && calc.amortizationSchedule
      ? calc.amortizationSchedule[Math.min(settledAtMonth, calc.amortizationSchedule.length) - 1]
          ?.remainingBalance ?? 0
      : 0);
  const retainedSettlementFee =
    settlementBreakdown?.retainedFutureInterestOrFeeToman ??
    (mode === "early_settlement"
      ? Math.max(0, (calc.settlementPayableAmountToman || 0) - remainingPrincipalAtSettlement)
      : 0);
  const alreadyCollectedFee = settlementBreakdown?.alreadyCollectedCurrentPeriodFeeToman;

  const ArrowIcon = dir === "rtl" ? ArrowLeft : ArrowRight;

  return (
    <div className="olc-results">
      <div className="olc-results-inner">
        <div className="olc-results-header">
          <h4 className="olc-results-title">
            <TrendingUp className="olc-icon-sm olc-text-navy" aria-hidden="true" />
            <span>{labels.resultsHeading}</span>
          </h4>
          {!hasError && (
            <span className="olc-results-term">
              {fmtDigits(calc.termMonths)} {labels.termPresetSuffix}
            </span>
          )}
        </div>

        <div key={`${mode}-${hasError ? calc.errorCode : "ok"}`} className="olc-animate-enter">
          {hasError ? (
            <div role="alert" className="olc-error-box">
              <div className="olc-error-title">
                <ShieldAlert className="olc-icon-sm" aria-hidden="true" />
                <span>{errorTitle}</span>
              </div>
              <p className="olc-error-body">{fmtErr(calc.errorCode, calc.errorMessage)}</p>
            </div>
          ) : mode === "stepped" ? (
            <div className="olc-hero-metric">
              <span className="olc-metric-label">{labels.steppedFirstYearLabel}</span>
              <span className="olc-metric-value olc-text-navy-deep">
                {fmtMoney(calc.firstMonthPayment || 0)}
              </span>
              <div className="olc-metric-subrow">
                <span>{labels.steppedLastYearLabel}</span>
                <span className="olc-metric-subval">
                  {fmtMoney(calc.lastMonthPayment || 0)}
                </span>
              </div>
            </div>
          ) : mode === "early_settlement" ? (
            <div className="olc-hero-metric">
              <span className="olc-metric-label olc-text-emerald-dark">
                {labels.settlementPayablePrefix}
                {settledAtMonth
                  ? ` ${labels.settlementAtInstallmentWord} ${fmtDigits(settledAtMonth)}`
                  : ""}
                :
              </span>
              <span className="olc-metric-value olc-text-emerald">
                {fmtMoney(calc.settlementPayableAmountToman || 0)}
              </span>
              <div className="olc-rebate-line">
                <Gift className="olc-icon-sm olc-text-emerald" aria-hidden="true" />
                <span>
                  {effectiveContract === "qarz_al_hasaneh"
                    ? `${labels.settlementQarzWaiverPrefix} ${fmtMoney(
                        calc.earlySettlementDiscountToman || 0
                      )}`
                    : `${labels.settlementCommercialRebatePrefix} ${fmtMoney(
                        calc.earlySettlementDiscountToman || 0
                      )}`}
                </span>
              </div>
              <div className="olc-settlement-breakdown">
                <div className="olc-row">
                  <span className="olc-text-muted">{labels.settlementRemainingPrincipalLabel}</span>
                  <span className="olc-bold olc-text-navy-deep">
                    {fmtMoney(remainingPrincipalAtSettlement)}
                  </span>
                </div>
                <div className="olc-row">
                  <span className="olc-text-muted">
                    {effectiveContract === "qarz_al_hasaneh"
                      ? labels.settlementQarzRetainedLabel
                      : labels.settlementCommercialRetainedLabel}
                  </span>
                  <span className="olc-bold olc-text-amber">
                    {fmtMoney(retainedSettlementFee)}
                  </span>
                </div>
                {alreadyCollectedFee !== undefined && alreadyCollectedFee > 0 && (
                  <div className="olc-row olc-settlement-sep">
                    <span className="olc-text-subtle">
                      {labels.settlementAlreadyCollectedFeeLabel}
                    </span>
                    <span className="olc-bold olc-nowrap">
                      {fmtMoney(alreadyCollectedFee)}
                    </span>
                  </div>
                )}
              </div>
              {effectiveContract !== "qarz_al_hasaneh" && (
                <p className="olc-footnote">{labels.settlementCommercialFootnote}</p>
              )}
            </div>
          ) : isAnnual11mView ? (
            <div className="olc-hero-metric">
              <span className="olc-metric-label">
                {labels.annual11mMonthlyLabel}
                {isCoupleMarriage ? ` • ${labels.coupleContractsSuffix}` : ""}
              </span>
              <span className="olc-metric-value olc-text-emerald">
                {fmtMoney(calc.monthlyPayment)}
              </span>
              <span className="olc-metric-equiv">
                {secondaryEquivalent && secondaryCurrencyLabel ? (
                  <>
                    {labels.equivalentLabel}{" "}
                    <bdi dir="ltr" className="olc-semibold">
                      {secondaryEquivalent}
                    </bdi>{" "}
                    {secondaryCurrencyLabel}
                    <span className="olc-dot-sep" aria-hidden="true" />
                  </>
                ) : null}
                {labels.inWord} {fmtDigits(calc.termMonths)} {labels.monthsDurationWord}
              </span>
              <div className="olc-metric-subrow">
                <span>{labels.annual11mFirstFeeLabel}</span>
                <span className="olc-bold olc-text-amber">
                  {fmtMoney(calc.firstMonthPayment || 0)}
                </span>
              </div>
              {calc.estimateMeta?.annualFeeInstallments &&
                calc.estimateMeta.annualFeeInstallments.length > 1 && (
                  <p className="olc-footnote">{labels.annual11mFeeDecayNote}</p>
                )}
            </div>
          ) : (
            <div className="olc-hero-metric">
              <span className="olc-metric-label">
                {labels.standardMonthlyLabel}
                {isCoupleMarriage ? ` ${labels.coupleParenthesisSuffix}` : ""}
              </span>
              <span className="olc-metric-value olc-metric-value-lg olc-text-emerald">
                {fmtMoney(calc.monthlyPayment)}
              </span>
              <span className="olc-metric-equiv">
                {secondaryEquivalent && secondaryCurrencyLabel ? (
                  <>
                    {labels.equivalentLabel}{" "}
                    <bdi dir="ltr" className="olc-semibold">
                      {secondaryEquivalent}
                    </bdi>{" "}
                    {secondaryCurrencyLabel}
                    <span className="olc-dot-sep" aria-hidden="true" />
                  </>
                ) : null}
                {labels.inWord} {fmtDigits(calc.termMonths)} {labels.monthsDurationWord}
              </span>
            </div>
          )}
        </div>

        <div className="olc-sr-only" role="status" aria-live="polite" aria-atomic="true">
          {announcement}
        </div>

        {!hasError && (
          <>
            {mode === "early_settlement" && (
              <p className="olc-baseline-heading">{labels.earlySettlementBaselineHeading}</p>
            )}
            <dl className="olc-ledger">
              <div className="olc-ledger-row">
                <dt>{labels.ledgerPrincipalLabel}</dt>
                <dd className="olc-bold olc-text-navy-deep">{fmtMoney(calc.principalToman)}</dd>
              </div>
              <div className="olc-ledger-row">
                <dt>
                  {mode === "early_settlement"
                    ? labels.ledgerTotalInterestEarly
                    : calc.contractType === "qarz_al_hasaneh"
                    ? labels.ledgerTotalFeeQarz
                    : labels.ledgerTotalProfitCommercial}
                </dt>
                <dd className="olc-bold olc-text-amber">{fmtMoney(calc.totalInterestToman)}</dd>
              </div>
              <div className="olc-ledger-row">
                <dt className="olc-ledger-total-label">
                  {mode === "early_settlement"
                    ? labels.ledgerTotalPaymentEarly
                    : labels.ledgerTotalPayment}
                </dt>
                <dd className="olc-extrabold olc-text-navy-deep">
                  {fmtMoney(calc.totalPaymentToman)}
                </dd>
              </div>
            </dl>

            <div className="olc-meter-wrap">
              <div className="olc-meter-labels">
                <span className="olc-meter-key">
                  <span className="olc-swatch olc-swatch-navy" aria-hidden="true" />
                  {labels.meterPrincipalWord}: {fmtDigits(Math.round(principalPercentage))}
                  {locale === "fa-IR" ? "٪" : "%"}
                </span>
                <span className="olc-meter-key">
                  <span className="olc-swatch olc-swatch-gold" aria-hidden="true" />
                  {calc.contractType === "qarz_al_hasaneh"
                    ? labels.meterFeeWord
                    : labels.meterProfitWord}
                  : {fmtDigits(Math.round(interestPercentage))}
                  {locale === "fa-IR" ? "٪" : "%"}
                </span>
              </div>
              <div className="olc-meter-track">
                <div
                  className="olc-meter-fill"
                  style={{ transform: `scaleX(${principalPercentage / 100})` }}
                />
              </div>
            </div>
          </>
        )}

        {calc.estimateMeta && (
          <div className="olc-disclaimer">
            <div className="olc-disclaimer-title">
              <AlertTriangle className="olc-icon-sm olc-text-gold" aria-hidden="true" />
              <span>{labels.varianceHeading}</span>
            </div>
            <p className="olc-text-subtle">
              {labels.bankVarianceNoteOverride ?? calc.estimateMeta.bankVarianceNote}
            </p>
            {locale === "fa-IR"
              ? calc.estimateMeta.uncertainties?.map((u, idx) => (
                  <p key={idx} className="olc-uncertainty">
                    • {u}
                  </p>
                ))
              : calc.estimateMeta.uncertainties && calc.estimateMeta.uncertainties.length > 0 && (
                  <p className="olc-uncertainty">
                    • {labels.uncertaintyFallbackNote ?? "Additional schedule caveats apply; verify final terms with your bank."}
                  </p>
                )}
            <p className="olc-text-subtle">{labels.overduePenaltyNote}</p>
          </div>
        )}

        {showApplyButton && (
          <button
            type="button"
            disabled={hasError}
            onClick={onApply}
            className="olc-cta olc-focus"
          >
            <span>{labels.applyButtonLabel}</span>
            <ArrowIcon className="olc-icon-sm olc-cta-arrow" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}
