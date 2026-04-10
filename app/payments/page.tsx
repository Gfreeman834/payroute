"use client";

import { useState } from "react";
import { CreditCard, ArrowRight, Filter, Download, CheckCircle2, Clock, XCircle, Zap } from "lucide-react";
import { shortAddress } from "@/lib/safe";

// Mock payment history for demo
const MOCK_HISTORY = [
  { id: "pay_001", dapp: "EigenCloud Compute", amount: "2.00", token: "USDC", status: "confirmed", network: "base", txHash: "0xabc...", createdAt: Date.now() - 120_000 },
  { id: "pay_002", dapp: "Web3 Quest",         amount: "5.00", token: "USDC", status: "confirmed", network: "base", txHash: "0xdef...", createdAt: Date.now() - 600_000 },
  { id: "pay_003", dapp: "EigenDEX",           amount: "500.00", token: "USDC", status: "pending",   network: "base", txHash: undefined,  createdAt: Date.now() - 60_000 },
  { id: "pay_004", dapp: "Data API",           amount: "0.50", token: "USDC", status: "confirmed", network: "base", txHash: "0x123...", createdAt: Date.now() - 3_600_000 },
  { id: "pay_005", dapp: "EigenCloud Compute", amount: "2.00", token: "USDC", status: "failed",    network: "base", txHash: undefined,  createdAt: Date.now() - 7_200_000 },
  { id: "pay_006", dapp: "EigenDEX",           amount: "1200.00", token: "USDC", status: "confirmed", network: "base", txHash: "0x456...", createdAt: Date.now() - 86_400_000 },
];

type Status = "all" | "confirmed" | "pending" | "failed";

function formatTime(ts: number): string {
  const diff = Date.now() - ts;
  if (diff < 60_000)  return "just now";
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  return `${Math.floor(diff / 86_400_000)}d ago`;
}

export default function PaymentsPage() {
  const [statusFilter, setStatusFilter] = useState<Status>("all");

  const filtered = MOCK_HISTORY.filter(
    (p) => statusFilter === "all" || p.status === statusFilter
  );

  const totalUSDC = MOCK_HISTORY
    .filter((p) => p.status === "confirmed")
    .reduce((sum, p) => sum + parseFloat(p.amount), 0);

  const statuses: Status[] = ["all", "confirmed", "pending", "failed"];

  return (
    <div className="max-w-4xl mx-auto space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Payment History</h1>
          <p className="text-white/40 text-sm mt-1">All x402 payments routed through PayRoute</p>
        </div>
        <button className="flex items-center gap-2 text-sm text-white/50 border border-white/[0.08] hover:border-white/20 px-3 py-2 rounded-lg transition-all">
          <Download size={14} />
          Export CSV
        </button>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-3 gap-4">
        <div className="glass rounded-xl p-4 border border-white/[0.06]">
          <p className="text-xs text-white/40 mb-1">Total Paid</p>
          <p className="text-xl font-bold text-white">${totalUSDC.toFixed(2)}</p>
          <p className="text-xs text-white/30 mt-0.5">USDC via x402</p>
        </div>
        <div className="glass rounded-xl p-4 border border-white/[0.06]">
          <p className="text-xs text-white/40 mb-1">Confirmed</p>
          <p className="text-xl font-bold text-emerald-400">
            {MOCK_HISTORY.filter((p) => p.status === "confirmed").length}
          </p>
          <p className="text-xs text-white/30 mt-0.5">transactions</p>
        </div>
        <div className="glass rounded-xl p-4 border border-white/[0.06]">
          <p className="text-xs text-white/40 mb-1">Gas Saved</p>
          <p className="text-xl font-bold text-yellow-400">$24.80</p>
          <p className="text-xs text-white/30 mt-0.5">EIP-3009 gasless</p>
        </div>
      </div>

      {/* Filter tabs */}
      <div className="flex gap-2">
        {statuses.map((s) => (
          <button
            key={s}
            onClick={() => setStatusFilter(s)}
            className={`text-xs px-3 py-1.5 rounded-lg capitalize transition-all ${
              statusFilter === s
                ? "bg-sky-500/20 text-sky-400 border border-sky-500/30"
                : "text-white/40 border border-white/[0.06] hover:text-white/70"
            }`}
          >
            {s}
            {s !== "all" && (
              <span className="ml-1.5 opacity-60">
                ({MOCK_HISTORY.filter((p) => p.status === s).length})
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="glass rounded-xl border border-white/[0.06] overflow-hidden">
        <div className="hidden sm:grid grid-cols-[1fr_1fr_1fr_1fr_auto] gap-4 px-5 py-3 border-b border-white/[0.04] text-xs text-white/30 uppercase tracking-wider">
          <span>dApp</span>
          <span>Amount</span>
          <span>Status</span>
          <span>Time</span>
          <span>Tx</span>
        </div>
        <div className="divide-y divide-white/[0.04]">
          {filtered.map((p) => (
            <div
              key={p.id}
              className="grid grid-cols-2 sm:grid-cols-[1fr_1fr_1fr_1fr_auto] gap-4 px-5 py-4 hover:bg-white/[0.02] transition-colors items-center"
            >
              {/* dApp */}
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-white/[0.04] border border-white/[0.06] flex items-center justify-center text-sm">
                  {p.dapp.includes("Game") ? "🎮" : p.dapp.includes("DEX") ? "🔄" : p.dapp.includes("Eigen") ? "⚡" : "☁️"}
                </div>
                <div>
                  <p className="text-sm text-white">{p.dapp}</p>
                  <p className="text-xs text-white/30">{p.network}</p>
                </div>
              </div>

              {/* Amount */}
              <div>
                <p className="text-sm text-white font-medium">{p.amount}</p>
                <p className="text-xs text-white/30">{p.token}</p>
              </div>

              {/* Status */}
              <div>
                {p.status === "confirmed" && (
                  <span className="flex items-center gap-1 text-xs text-emerald-400 bg-emerald-400/10 border border-emerald-400/20 px-2 py-0.5 rounded-full w-fit">
                    <CheckCircle2 size={10} /> Confirmed
                  </span>
                )}
                {p.status === "pending" && (
                  <span className="flex items-center gap-1 text-xs text-yellow-400 bg-yellow-400/10 border border-yellow-400/20 px-2 py-0.5 rounded-full w-fit">
                    <Clock size={10} /> Pending
                  </span>
                )}
                {p.status === "failed" && (
                  <span className="flex items-center gap-1 text-xs text-red-400 bg-red-400/10 border border-red-400/20 px-2 py-0.5 rounded-full w-fit">
                    <XCircle size={10} /> Failed
                  </span>
                )}
              </div>

              {/* Time */}
              <p className="text-xs text-white/40 hidden sm:block">{formatTime(p.createdAt)}</p>

              {/* Tx link */}
              <div className="hidden sm:block">
                {p.txHash ? (
                  <a
                    href={`https://basescan.org/tx/${p.txHash}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1 text-xs text-sky-400 hover:text-sky-300 transition-colors"
                  >
                    View <ArrowRight size={10} />
                  </a>
                ) : (
                  <span className="text-xs text-white/20">—</span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* x402 protocol note */}
      <div className="flex items-center gap-3 glass rounded-xl p-4 border border-white/[0.06]">
        <Zap size={18} className="text-sky-400 shrink-0" />
        <p className="text-xs text-white/40">
          All payments use <span className="text-sky-400">x402 V2</span> + <span className="text-violet-400">EIP-3009</span> gasless transfers.
          No ETH needed — only USDC in your wallet. Payments settle in seconds via Base.
        </p>
      </div>
    </div>
  );
}
