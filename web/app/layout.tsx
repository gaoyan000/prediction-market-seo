import "./globals.css";
import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: { default: "Event odds: Fed, CPI and jobs report", template: "%s" },
  description: "Release dates and market-implied probabilities for the next Fed decision, CPI report and jobs report.",
  robots: process.env.ALLOW_INDEXING === "1" ? undefined : { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="site">
          <Link href="/" className="brand">Event Odds</Link>
          <nav>
            <Link href="/topics/next-fed-meeting">Fed</Link>
            <Link href="/topics/cpi-report">CPI</Link>
            <Link href="/topics/jobs-report">Jobs</Link>
          </nav>
        </header>
        <main>{children}</main>
        <footer className="site">
          Market-implied probabilities from prediction-market quotes, not forecasts or advice. Not affiliated with Kalshi, the Federal Reserve or BLS.
          {" "}<Link href="/methodology">Methodology</Link>
        </footer>
      </body>
    </html>
  );
}
