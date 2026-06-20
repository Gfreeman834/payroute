import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-inter",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "PayRoute on Stellar — Gasless Corporate Payments",
  description:
    "Gasless, multisig-gated, spending-limited x402 corporate payments on Soroban. Live testnet dashboard.",
  keywords: ["Stellar", "Soroban", "x402", "gasless", "multisig", "SEP-41", "USDC", "smart account"],
  openGraph: {
    title: "PayRoute on Stellar",
    description: "Gasless, multisig-gated corporate payments on Soroban testnet",
    type: "website",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body
        className={`${inter.variable} ${jetbrainsMono.variable} min-h-screen bg-[#070708] text-white antialiased font-sans`}
      >
        {children}
      </body>
    </html>
  );
}
