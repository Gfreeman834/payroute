"use client";

import { useState } from "react";
import { useAccount, useChainId } from "wagmi";
import {
  Zap, CreditCard, Shield, TrendingUp,
  Activity, ArrowRight, BarChart3
} from "lucide-react";
import { StatsCard } from "@/components/StatsCard";
import { AgentIdentity } from "@/components/AgentIdentity";
import { PaymentQueue, type QueuedPayment } from "@/components/PaymentQueue";
import { DAppIntegration } from "@/components/DAppIntegration";
import { x402Fetch } from "@/lib/x402";
import { useSignTypedData } from "wagmi";

// Mock stats for demo
const MOCK_STATS = {
  totalPaid:    "$24,830",
  payments:     "1,247",
  savedGas:     "$892",
  reputation:   "9,200/10,000",
};

export default function DashboardPage() {
  const { address, isConnected } = useAccount();
  const chainId = useChainId();
  const { signTypedDataAsync } = useSignTypedData();

  const [queue, setQueue] = useState<QueuedPayment[]>([]);

  const handlePaymentQueued = (payment: QueuedPayment) => {
    setQueue((prev) => [payment, ...prev]);
  };

  const handleApprove = async (id: string) => {
    const payment = queue.find((p) => p.id === id);
    if (!payment || !address) return;

    // Update status to signing
    setQueue((prev) =>
      prev.map((p) => p.id === id ? { ...p, status: "signing" as const } : p)
    );

    try {
      // Use x402Fetch to handle the payment flow
      const resp = await x402Fetch(
        `/api/x402/require?resource=api-access-1h`,
        {},
        {
          address,
          signTypedData: (params) => signTypedDataAsync(params as any),
        },
        chainId
      );

      if (resp.ok) {
        const txHash = `0x${Math.random().toString(16).slice(2).padEnd(64, "0")}`;
        setQueue((prev) =>
          prev.map((p) =>
            p.id === id
              ? { ...p, status: "confirmed" as const, txHash }
              : p
          )
        );
      } else {
        setQueue((prev) =>
          prev.map((p) => p.id === id ? { ...p, status: "failed" as const } : p)
        );
      }
    } catch {
      setQueue((prev) =>
        prev.map((p) => p.id === id ? { ...p, status: "failed" as const } : p)
      );
    }
  };

  const handleCancel = (id: string) => {
    setQueue((prev) => prev.filter((p) => p.id !== id));
  };

  const pendingCount = queue.filter((p) => p.status === "pending").length;

  return (
    <div className="space-y-8 animate-fade-in">
      {/* Hero banner */}
      <div className="relative overflow-hidden glass rounded-2xl p-8 border border-white/[0.06]">
        <div className="absolute inset-0 bg-gradient-to-br from-sky-500/5 via-transparent to-violet-500/5" />
        <div className="relative z-10">
          <div className="flex items-center gap-2 mb-3">
            <span className="text-xs font-mono text-sky-400 bg-sky-400/10 border border-sky-400/20 px-2 py-1 rounded-full">
              x402 V2
            </span>
            <span className="text-xs font-mono text-violet-400 bg-violet-400/10 border border-violet-400/20 px-2 py-1 rounded-full">
              ERC-8004
            </span>
            <span className="text-xs font-mono text-emerald-400 bg-emerald-400/10 border border-emerald-400/20 px-2 py-1 rounded-full">
              EigenCloud
            </span>
          </div>
          <h1 className="text-3xl font-bold text-white mb-2">
            Corporate dApp Payment Gateway
          </h1>
          <p className="text-white/50 max-w-xl">
            Route gasless USDC payments from your Safe multisig to any dApp — games, DEX,
            AI compute. Zero gas. Full audit trail. ERC-8004 identity on-chain.
          </p>
          {!isConnected && (
            <div className="mt-4 flex items-center gap-2 text-sm text-yellow-400/80">
              <ArrowRight size={14} />
              Connect your Safe wallet to get started
            </div>
          )}
        </div>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatsCard
          label="Total Routed"
          value={MOCK_STATS.totalPaid}
          subvalue="via x402"
          icon={CreditCard}
          iconColor="text-sky-400"
          trend={{ value: "12.4%", up: true }}
          glow="blue"
        />
        <StatsCard
          label="Payments"
          value={MOCK_STATS.payments}
          subvalue="this month"
          icon={Activity}
          iconColor="text-emerald-400"
          trend={{ value: "87", up: true }}
        />
        <StatsCard
          label="Gas Saved"
          value={MOCK_STATS.savedGas}
          subvalue="EIP-3009 gasless"
          icon={Zap}
          iconColor="text-yellow-400"
        />
        <StatsCard
          label="Reputation"
          value="92%"
          subvalue="EigenCloud verified"
          icon={Shield}
          iconColor="text-violet-400"
          glow="purple"
        />
      </div>

      {/* Main content grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left column — dApps */}
        <div className="lg:col-span-2 space-y-6">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold text-white/70 uppercase tracking-wider">
                Connected dApps
              </h2>
              <a href="/dapps" className="text-xs text-sky-400 hover:text-sky-300 flex items-center gap-1">
                Manage <ArrowRight size={12} />
              </a>
            </div>
            <DAppIntegration
              onPaymentQueued={handlePaymentQueued}
              agentAddress={address}
            />
          </div>
        </div>

        {/* Right column — identity + queue */}
        <div className="space-y-5">
          {/* ERC-8004 identity */}
          <div>
            <h2 className="text-sm font-semibold text-white/70 uppercase tracking-wider mb-4">
              Agent Identity
            </h2>
            <AgentIdentity />
          </div>

          {/* Payment queue */}
          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold text-white/70 uppercase tracking-wider">
                Payment Queue
              </h2>
              {pendingCount > 0 && (
                <span className="text-xs bg-yellow-400/20 text-yellow-400 border border-yellow-400/20 px-2 py-0.5 rounded-full">
                  {pendingCount} pending
                </span>
              )}
            </div>
            <PaymentQueue
              payments={queue}
              onApprove={handleApprove}
              onCancel={handleCancel}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
