"use client";

import { useState } from "react";
import { LoanCalculator } from "open-loan-calculator/react";
import type { ContractType } from "open-loan-calculator";

export function DemoClient() {
  const [lang, setLang] = useState<"fa" | "en">("fa");
  const [submitted, setSubmitted] = useState<{
    amount: number;
    rate: number;
    term: number;
    contractType?: ContractType;
  } | null>(null);

  return (
    <div style={{ display: "grid", gap: "1rem" }}>
      <div style={{ display: "flex", gap: "0.5rem" }}>
        <button
          type="button"
          onClick={() => setLang("fa")}
          style={{
            padding: "0.5rem 1rem",
            borderRadius: "8px",
            border: "1px solid #cbd5e1",
            background: lang === "fa" ? "#070e24" : "#ffffff",
            color: lang === "fa" ? "#ffffff" : "#070e24",
            cursor: "pointer",
          }}
        >
          فارسی (RTL)
        </button>
        <button
          type="button"
          onClick={() => setLang("en")}
          style={{
            padding: "0.5rem 1rem",
            borderRadius: "8px",
            border: "1px solid #cbd5e1",
            background: lang === "en" ? "#070e24" : "#ffffff",
            color: lang === "en" ? "#ffffff" : "#070e24",
            cursor: "pointer",
          }}
        >
          English (LTR)
        </button>
      </div>

      <LoanCalculator
        dir={lang === "fa" ? "rtl" : "ltr"}
        locale={lang === "fa" ? "fa-IR" : "en-US"}
        onApply={(amount, rate, term, contractType) =>
          setSubmitted({ amount, rate, term, contractType })
        }
      />

      {submitted && (
        <pre
          dir="ltr"
          style={{
            margin: 0,
            padding: "1rem",
            borderRadius: "12px",
            background: "#070e24",
            color: "#e2e8f0",
            fontSize: "0.8125rem",
            overflowX: "auto",
          }}
        >
          {JSON.stringify(submitted, null, 2)}
        </pre>
      )}
    </div>
  );
}
