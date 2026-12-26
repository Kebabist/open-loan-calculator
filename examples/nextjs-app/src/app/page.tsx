import { calculateEqualInstallments, formatToman } from "open-loan-calculator";
import { DemoClient } from "../components/DemoClient";

export default function DemoPage() {
  // Server Component usage: zero React dependency in core calculation engine
  const ssrSample = calculateEqualInstallments(300_000_000, 18, 36, {
    contractType: "morabaha",
  });

  return (
    <main style={{ maxWidth: "68rem", margin: "0 auto", display: "grid", gap: "1.5rem" }}>
      <header style={{ display: "grid", gap: "0.25rem" }}>
        <h1 style={{ margin: 0, fontSize: "1.5rem", color: "#070e24" }}>
          open-loan-calculator Demo
        </h1>
        <p style={{ margin: 0, fontSize: "0.875rem", color: "#475569" }}>
          SSR baseline (300M Toman, 18%, 36m):{" "}
          <strong>{formatToman(ssrSample.monthlyPayment)}</strong> / month
        </p>
      </header>
      <DemoClient />
    </main>
  );
}
