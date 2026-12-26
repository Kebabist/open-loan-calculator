import type {
  ContractType,
  LoanCalculationResult,
  LoanMode,
  MarriageTier,
  OverduePenaltyResult,
  PenaltyBaseType,
  QarzMethod,
} from "./loan-math.js";

/**
 * Optional host-application adapter interface for integrating the loan calculator
 * with custom application workflows (e.g., opening an inquiry drawer, tracking analytics,
 * fetching live bank parameters, or persisting scenarios) without coupling the core library.
 */
export interface LoanApplicationPayload {
  principalToman: number;
  annualRatePercent: number;
  termMonths: number;
  contractType?: ContractType;
  mode: LoanMode;
  qarzMethod?: QarzMethod;
  marriageTier?: MarriageTier;
  settledAtMonth?: number;
  result: LoanCalculationResult;
}

export interface LoanCalculatorAdapter {
  /** Called when the user submits/applies a calculated loan scenario. */
  onApply?: (payload: LoanApplicationPayload) => void | Promise<void>;
  /** Optional hook invoked after a valid calculation completes. */
  onCalculate?: (result: LoanCalculationResult) => void;
  /** Optional hook invoked for overdue-penalty evaluations. */
  onPenaltyCalculate?: (result: OverduePenaltyResult) => void;
}

export interface OverdueQueryInput {
  overdueAmountToman: number;
  contractRatePercent: number;
  lateDays: number;
  daysInYear?: 365 | 366;
  contractType?: ContractType;
  penaltyBaseType?: PenaltyBaseType;
  dueDateJalali?: string;
  assessmentDateJalali?: string;
}
