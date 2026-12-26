import type { Metadata } from "next";
import "open-loan-calculator/styles.css";

export const metadata: Metadata = {
  title: "Open Loan Calculator — Next.js Demo",
  description: "Example Next.js App Router integration for open-loan-calculator.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fa" dir="rtl">
      <body
        style={{
          margin: 0,
          background: "#f8fafc",
          fontFamily: "Vazirmatn, system-ui, -apple-system, sans-serif",
          padding: "2rem 1rem",
        }}
      >
        {children}
      </body>
    </html>
  );
}
