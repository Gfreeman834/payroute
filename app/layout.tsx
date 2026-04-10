import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { Navbar } from "@/components/Navbar";
import { ProvidersWrapper } from "./providers-wrapper";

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
  title: "PayRoute — Corporate dApp Payment Gateway",
  description:
    "Multi-sig corporate wallet gateway for gasless dApp payments via x402 + ERC-8004 + EigenCloud",
  keywords: ["x402", "ERC-8004", "EigenCloud", "gasless", "multisig", "dapp", "ethereum"],
  openGraph: {
    title: "PayRoute",
    description: "Corporate multi-sig gateway for dApp payments",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body className={`${inter.variable} ${jetbrainsMono.variable} min-h-screen bg-[#080808] text-white antialiased font-sans`}>
        <ProvidersWrapper>
          <div className="flex flex-col min-h-screen">
            <Navbar />
            <main className="flex-1 container mx-auto px-4 py-8 max-w-7xl">
              {children}
            </main>
          </div>
        </ProvidersWrapper>
      </body>
    </html>
  );
}
