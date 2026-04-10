"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { Zap, LayoutDashboard, Wallet, CreditCard, Grid3X3 } from "lucide-react";

const ConnectButton = dynamic(
  () => import("@rainbow-me/rainbowkit").then((m) => m.ConnectButton),
  { ssr: false }
);

const NAV_ITEMS = [
  { href: "/",         label: "Dashboard",  icon: LayoutDashboard },
  { href: "/wallet",   label: "Wallet",     icon: Wallet          },
  { href: "/payments", label: "Payments",   icon: CreditCard      },
  { href: "/dapps",    label: "dApps",      icon: Grid3X3         },
];

export function Navbar() {
  const pathname = usePathname();

  return (
    <header className="border-b border-white/[0.06] bg-black/40 backdrop-blur-xl sticky top-0 z-50">
      <div className="container mx-auto px-4 max-w-7xl">
        <div className="flex items-center justify-between h-16">
          {/* Logo */}
          <Link href="/" className="flex items-center gap-2 group">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-sky-500 to-violet-600 flex items-center justify-center glow-blue">
              <Zap size={16} className="text-white" />
            </div>
            <span className="font-semibold text-white text-lg tracking-tight">
              Pay<span className="text-sky-400">Route</span>
            </span>
            <span className="text-[10px] font-mono text-violet-400 border border-violet-400/30 px-1.5 py-0.5 rounded-full">
              x402 · ERC-8004
            </span>
          </Link>

          {/* Nav links */}
          <nav className="hidden md:flex items-center gap-1">
            {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
              const active = pathname === href;
              return (
                <Link
                  key={href}
                  href={href}
                  className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm transition-all ${
                    active
                      ? "bg-sky-500/10 text-sky-400 border border-sky-500/20"
                      : "text-white/50 hover:text-white/80 hover:bg-white/[0.04]"
                  }`}
                >
                  <Icon size={15} />
                  {label}
                </Link>
              );
            })}
          </nav>

          {/* Wallet connect */}
          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-1.5 text-xs text-white/40">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 status-live inline-block" />
              <span>EigenCloud</span>
            </div>
            <ConnectButton
              accountStatus="avatar"
              chainStatus="icon"
              showBalance={false}
            />
          </div>
        </div>
      </div>
    </header>
  );
}
