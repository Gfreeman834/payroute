"use client";

import { useState } from "react";
import { Grid3X3, Zap, ArrowRight, CheckCircle2, Lock, Globe, Gamepad2, TrendingUp, Cpu } from "lucide-react";
import type { QueuedPayment } from "./PaymentQueue";

export interface DAppConfig {
  id:            string;
  name:          string;
  description:   string;
  category:      "game" | "dex" | "infra" | "api";
  endpoint:      string;
  dailyLimit:    number;   // USDC
  perTxLimit:    number;
  requiresApproval: boolean;
  active:        boolean;
  logo:          string;
  chains:        string[];
  tags:          string[];
}

// Pre-configured dApps for the hackathon demo
const DEMO_DAPPS: DAppConfig[] = [
  {
    id:          "eigencloud-compute",
    name:        "EigenCloud Compute",
    description: "Verifiable AI compute on EigenLayer — pay per task unit",
    category:    "infra",
    endpoint:    "/api/x402/require?resource=eigencloud-compute",
    dailyLimit:  10_000,
    perTxLimit:  1_000,
    requiresApproval: false,
    active:      true,
    logo:        "⚡",
    chains:      ["Ethereum", "Base"],
    tags:        ["EigenCloud", "AI", "Compute"],
  },
  {
    id:          "eigendex",
    name:        "EigenDEX",
    description: "Gasless token swaps with corporate treasury — no gas management",
    category:    "dex",
    endpoint:    "/api/x402/require?resource=dex-swap",
    dailyLimit:  50_000,
    perTxLimit:  5_000,
    requiresApproval: true,
    active:      true,
    logo:        "🔄",
    chains:      ["Base", "Arbitrum"],
    tags:        ["DEX", "Swap", "DeFi"],
  },
  {
    id:          "web3-game",
    name:        "Web3 Quest",
    description: "In-game purchases for employees — dragon swords, game passes, NFTs",
    category:    "game",
    endpoint:    "/api/x402/require?resource=game-item-sword",
    dailyLimit:  1_000,
    perTxLimit:  100,
    requiresApproval: false,
    active:      true,
    logo:        "🎮",
    chains:      ["Base"],
    tags:        ["Gaming", "NFT", "Items"],
  },
  {
    id:          "api-access",
    name:        "Data API",
    description: "Pay-per-call API access — no subscriptions, pay only what you use",
    category:    "api",
    endpoint:    "/api/x402/require?resource=api-access-1h",
    dailyLimit:  500,
    perTxLimit:  50,
    requiresApproval: false,
    active:      true,
    logo:        "☁️",
    chains:      ["Base", "Ethereum"],
    tags:        ["API", "Data", "Compute"],
  },
];

const CATEGORY_ICON = {
  game:  Gamepad2,
  dex:   TrendingUp,
  infra: Cpu,
  api:   Globe,
};

interface DAppIntegrationProps {
  onPaymentQueued: (payment: QueuedPayment) => void;
  agentAddress?:   string;
}

export function DAppIntegration({ onPaymentQueued, agentAddress }: DAppIntegrationProps) {
  const [filter, setFilter] = useState<string>("all");
  const [loadingId, setLoadingId] = useState<string | null>(null);

  const categories = ["all", "infra", "dex", "game", "api"];
  const filtered = filter === "all"
    ? DEMO_DAPPS
    : DEMO_DAPPS.filter((d) => d.category === filter);

  const handleConnect = async (dapp: DAppConfig) => {
    if (!agentAddress) {
      alert("Connect your wallet first");
      return;
    }

    setLoadingId(dapp.id);
    try {
      // Probe dApp endpoint — expect 402
      const resp = await fetch(dapp.endpoint);

      if (resp.status === 402) {
        const requirement = await resp.json();

        // Queue a payment
        const payment: QueuedPayment = {
          id:              `pay_${Date.now()}`,
          dappName:        dapp.name,
          recipient:       requirement.payTo ?? "0x0",
          amount:          (parseInt(requirement.maxAmountRequired) / 1e6).toFixed(2),
          token:           "USDC",
          network:         requirement.network ?? "base",
          status:          "pending",
          createdAt:       Date.now(),
          requiresApproval: dapp.requiresApproval,
          threshold:        dapp.requiresApproval ? 2 : undefined,
          approvedBy:       [],
        };

        onPaymentQueued(payment);
      } else {
        // Unexpected — direct access
        console.warn("Unexpected response:", resp.status);
      }
    } catch (err) {
      console.error("dApp probe failed:", err);
    } finally {
      setLoadingId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Category filter */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {categories.map((cat) => (
          <button
            key={cat}
            onClick={() => setFilter(cat)}
            className={`shrink-0 text-xs px-3 py-1.5 rounded-lg capitalize transition-all ${
              filter === cat
                ? "bg-sky-500/20 text-sky-400 border border-sky-500/30"
                : "text-white/40 border border-white/[0.06] hover:text-white/70 hover:border-white/10"
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* dApp cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {filtered.map((dapp) => {
          const CatIcon = CATEGORY_ICON[dapp.category];
          const isLoading = loadingId === dapp.id;

          return (
            <div
              key={dapp.id}
              className="glass rounded-xl p-4 border border-white/[0.06] hover:border-white/10 transition-all group"
            >
              {/* Header */}
              <div className="flex items-start justify-between mb-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-sky-500/10 to-violet-500/10 border border-white/[0.06] flex items-center justify-center text-lg">
                    {dapp.logo}
                  </div>
                  <div>
                    <p className="text-sm font-medium text-white">{dapp.name}</p>
                    <div className="flex items-center gap-1 mt-0.5">
                      <CatIcon size={10} className="text-white/30" />
                      <span className="text-[10px] text-white/30 capitalize">{dapp.category}</span>
                    </div>
                  </div>
                </div>
                {dapp.requiresApproval && (
                  <Lock size={13} className="text-yellow-400 mt-1" title="Requires Safe approval" />
                )}
              </div>

              {/* Description */}
              <p className="text-xs text-white/40 mb-3 leading-relaxed">{dapp.description}</p>

              {/* Limits */}
              <div className="flex gap-3 mb-3 text-xs text-white/30">
                <span>Limit: <span className="text-white/50">${dapp.perTxLimit.toLocaleString()}</span></span>
                <span>Daily: <span className="text-white/50">${dapp.dailyLimit.toLocaleString()}</span></span>
              </div>

              {/* Tags */}
              <div className="flex flex-wrap gap-1 mb-4">
                {dapp.tags.map((tag) => (
                  <span
                    key={tag}
                    className="text-[10px] px-1.5 py-0.5 rounded bg-white/[0.04] text-white/30"
                  >
                    {tag}
                  </span>
                ))}
              </div>

              {/* Chains */}
              <div className="flex items-center justify-between">
                <div className="flex gap-1">
                  {dapp.chains.map((chain) => (
                    <span key={chain} className="text-[10px] text-sky-400/60 border border-sky-400/20 px-1.5 py-0.5 rounded-full">
                      {chain}
                    </span>
                  ))}
                </div>
                <button
                  onClick={() => handleConnect(dapp)}
                  disabled={isLoading || !agentAddress}
                  className="flex items-center gap-1.5 text-xs bg-sky-600 hover:bg-sky-500 disabled:opacity-40 disabled:cursor-not-allowed text-white px-3 py-1.5 rounded-lg transition-colors"
                >
                  {isLoading ? (
                    <span className="animate-pulse">...</span>
                  ) : (
                    <>
                      <Zap size={11} />
                      Pay
                      <ArrowRight size={10} />
                    </>
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
