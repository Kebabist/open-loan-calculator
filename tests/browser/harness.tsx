import { useState } from "react";
import { createRoot } from "react-dom/client";
import { LoanCalculator } from "../../dist/esm/react/index.js";

function App() {
  const [lang, setLang] = useState<"fa" | "en">("fa");
  const [applied, setApplied] = useState<string>("");

  return (
    <div style={{ maxWidth: "68rem", margin: "0 auto", padding: "1.5rem 1rem" }}>
      <div style={{ display: "flex", gap: "0.5rem", marginBottom: "1rem" }}>
        <button id="toggle-fa" type="button" onClick={() => setLang("fa")}>
          FA RTL
        </button>
        <button id="toggle-en" type="button" onClick={() => setLang("en")}>
          EN LTR
        </button>
      </div>
      <LoanCalculator
        dir={lang === "fa" ? "rtl" : "ltr"}
        locale={lang === "fa" ? "fa-IR" : "en-US"}
        onApply={(amount, rate, term, contractType) =>
          setApplied(JSON.stringify({ amount, rate, term, contractType }))
        }
      />
      <pre id="applied-output" dir="ltr" style={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
        {applied}
      </pre>
    </div>
  );
}

const el = document.getElementById("root");
if (el) {
  createRoot(el).render(<App />);
}
