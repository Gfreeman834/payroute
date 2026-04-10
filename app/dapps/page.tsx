"use client";

import { useState } from "react";
import { Grid3X3, Plus, Settings, Trash2, ExternalLink, Zap, Lock } from "lucide-react";
import type { DAppConfig } from "@/components/DAppIntegration";

// Extended mock data
const REGISTERED_DAPPS: (DAppConfig & { registeredAt: number; totalSpent: number })[] = [
  {
    id: "eigencloud-compute", name: "EigenCloud Compute",
    description: "Verifiable AI compute on EigenLayer",
    category: "infra", endpoint: "/api/x402/require?resource=eigencloud-compute",
    dailyLimit: 10_000, perTxLimit: 1_000, requiresApproval: false, active: true,
    logo: "⚡", chains: ["Ethereum", "Base"], tags: ["EigenCloud", "AI"],
    registeredAt: Date.now() - 7_776_000_000, totalSpent: 4_820,
  },
  {
    id: "eigendex", name: "EigenDEX",
    description: "Gasless token swaps with corporate treasury",
    category: "dex", endpoint: "/api/x402/require?resource=dex-swap",
    dailyLimit: 50_000, perTxLimit: 5_000, requiresApproval: true, active: true,
    logo: "🔄", chains: ["Base", "Arbitrum"], tags: ["DEX", "DeFi"],
    registeredAt: Date.now() - 5_184_000_000, totalSpent: 18_200,
  },
  {
    id: "web3-game", name: "Web3 Quest",
    description: "In-game purchases for employees",
    category: "game", endpoint: "/api/x402/require?resource=game-item-sword",
    dailyLimit: 1_000, perTxLimit: 100, requiresApproval: false, active: false,
    logo: "🎮", chains: ["Base"], tags: ["Gaming", "NFT"],
    registeredAt: Date.now() - 2_592_000_000, totalSpent: 350,
  },
];

export default function DAppsPage() {
  const [dapps, setDapps] = useState(REGISTERED_DAPPS);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newDApp, setNewDApp] = useState({
    name: "", endpoint: "", dailyLimit: "", perTxLimit: "", category: "api" as DAppConfig["category"]
  });

  const toggleActive = (id: string) => {
    setDapps((prev) =>
      prev.map((d) => d.id === id ? { ...d, active: !d.active } : d)
    );
  };

  const removeDApp = (id: string) => {
    setDapps((prev) => prev.filter((d) => d.id !== id));
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">dApp Registry</h1>
          <p className="text-white/40 text-sm mt-1">
            Manage x402-compatible dApps your organisation can pay
          </p>
        </div>
        <button
          onClick={() => setShowAddForm(!showAddForm)}
          className="flex items-center gap-2 bg-sky-600 hover:bg-sky-500 text-white text-sm px-4 py-2 rounded-lg transition-colors"
        >
          <Plus size={15} />
          Add dApp
        </button>
      </div>

      {/* Add dApp form */}
      {showAddForm && (
        <div className="glass rounded-xl p-5 border border-sky-500/20 space-y-4 animate-fade-in">
          <h3 className="text-sm font-medium text-white">Register New dApp</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[
              { key: "name",       label: "dApp Name",         placeholder: "My dApp" },
              { key: "endpoint",   label: "x402 Endpoint",     placeholder: "https://dapp.xyz/api/resource" },
              { key: "dailyLimit", label: "Daily Limit (USDC)", placeholder: "10000" },
              { key: "perTxLimit", label: "Per-Tx Limit (USDC)", placeholder: "500" },
            ].map(({ key, label, placeholder }) => (
              <div key={key}>
                <label className="text-xs text-white/40 mb-1.5 block">{label}</label>
                <input
                  value={newDApp[key as keyof typeof newDApp]}
                  onChange={(e) => setNewDApp((p) => ({ ...p, [key]: e.target.value }))}
                  placeholder={placeholder}
                  className="w-full bg-white/[0.04] border border-white/[0.08] rounded-lg px-3 py-2 text-sm text-white placeholder:text-white/20 focus:outline-none focus:border-sky-500/50"
                />
              </div>
            ))}
          </div>
          <div className="flex gap-2">
            <button className="bg-sky-600 hover:bg-sky-500 text-white text-sm px-4 py-2 rounded-lg transition-colors">
              Register on PaymentRouter
            </button>
            <button
              onClick={() => setShowAddForm(false)}
              className="text-white/40 hover:text-white/70 text-sm px-4 py-2 rounded-lg border border-white/[0.06] hover:border-white/10 transition-all"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* dApp list */}
      <div className="grid gap-4">
        {dapps.map((dapp) => (
          <div
            key={dapp.id}
            className={`glass rounded-xl p-5 border transition-all ${
              dapp.active ? "border-white/[0.06]" : "border-white/[0.03] opacity-60"
            }`}
          >
            <div className="flex items-start justify-between gap-4">
              {/* Left info */}
              <div className="flex items-start gap-4 min-w-0">
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-sky-500/10 to-violet-500/10 border border-white/[0.06] flex items-center justify-center text-2xl shrink-0">
                  {dapp.logo}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-base font-semibold text-white">{dapp.name}</h3>
                    <span className={`text-[10px] px-2 py-0.5 rounded-full border ${
                      dapp.active
                        ? "text-emerald-400 border-emerald-400/20 bg-emerald-400/10"
                        : "text-white/30 border-white/[0.08]"
                    }`}>
                      {dapp.active ? "Active" : "Inactive"}
                    </span>
                    {dapp.requiresApproval && (
                      <span className="flex items-center gap-1 text-[10px] text-yellow-400 border border-yellow-400/20 bg-yellow-400/10 px-2 py-0.5 rounded-full">
                        <Lock size={9} /> Safe approval
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-white/40 mt-0.5">{dapp.description}</p>

                  {/* Endpoint */}
                  <p className="text-[11px] font-mono text-white/20 mt-1 truncate max-w-sm">
                    {dapp.endpoint}
                  </p>
                </div>
              </div>

              {/* Right actions */}
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => toggleActive(dapp.id)}
                  className={`text-xs px-3 py-1.5 rounded-lg border transition-all ${
                    dapp.active
                      ? "border-white/[0.08] text-white/40 hover:text-white/70 hover:border-white/20"
                      : "border-sky-500/30 text-sky-400 hover:bg-sky-500/10"
                  }`}
                >
                  {dapp.active ? "Disable" : "Enable"}
                </button>
                <button
                  onClick={() => removeDApp(dapp.id)}
                  className="p-2 rounded-lg text-white/20 hover:text-red-400 hover:bg-red-400/5 transition-all"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>

            {/* Stats row */}
            <div className="mt-4 pt-4 border-t border-white/[0.04] grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
              <div>
                <p className="text-white/30 mb-0.5">Daily Limit</p>
                <p className="text-white/70 font-medium">${dapp.dailyLimit.toLocaleString()} USDC</p>
              </div>
              <div>
                <p className="text-white/30 mb-0.5">Per Tx</p>
                <p className="text-white/70 font-medium">${dapp.perTxLimit.toLocaleString()} USDC</p>
              </div>
              <div>
                <p className="text-white/30 mb-0.5">Total Spent</p>
                <p className="text-emerald-400 font-medium">${dapp.totalSpent.toLocaleString()}</p>
              </div>
              <div>
                <p className="text-white/30 mb-0.5">Chains</p>
                <div className="flex gap-1 flex-wrap">
                  {dapp.chains.map((c) => (
                    <span key={c} className="text-sky-400/60 border border-sky-400/20 px-1.5 py-0.5 rounded-full text-[10px]">
                      {c}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Protocol info */}
      <div className="glass rounded-xl p-5 border border-white/[0.06]">
        <h3 className="text-sm font-medium text-white flex items-center gap-2 mb-3">
          <Zap size={15} className="text-sky-400" />
          x402 Integration Guide
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs text-white/40">
          {[
            {
              step: "1", title: "Your dApp returns 402",
              desc: "When resource is unpaid, return HTTP 402 with payment requirement JSON"
            },
            {
              step: "2", title: "PayRoute signs & pays",
              desc: "Corporate wallet signs EIP-3009 auth, facilitator broadcasts gaslessly"
            },
            {
              step: "3", title: "Retry with X-Payment",
              desc: "Include X-Payment header in retry — your server verifies and grants access"
            },
          ].map(({ step, title, desc }) => (
            <div key={step} className="flex gap-3">
              <span className="w-6 h-6 rounded-full bg-sky-500/20 text-sky-400 flex items-center justify-center text-xs font-bold shrink-0 mt-0.5">
                {step}
              </span>
              <div>
                <p className="text-white/70 font-medium mb-0.5">{title}</p>
                <p>{desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
