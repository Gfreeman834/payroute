"use client";

import { useState } from "react";
import { useAccount, useChainId, useWriteContract, useWaitForTransactionReceipt } from "wagmi";
import { Wallet, Users, Plus, Trash2, CheckCircle2, Loader2, Shield, Copy } from "lucide-react";
import { encodeFunctionData } from "viem";
import { CORPORATE_AGENT_ABI, AgentType } from "@/lib/erc8004";
import { CONTRACTS } from "@/lib/contracts";
import { AgentIdentity } from "@/components/AgentIdentity";
import { shortAddress } from "@/lib/safe";

export default function WalletPage() {
  const { address, isConnected } = useAccount();
  const chainId = useChainId();
  const contracts = CONTRACTS[chainId];

  const [tab, setTab] = useState<"identity" | "delegates" | "register">("identity");
  const [delegates, setDelegates] = useState<string[]>([]);
  const [newDelegate, setNewDelegate] = useState("");
  const [registering, setRegistering] = useState(false);

  // Register form
  const [orgName, setOrgName] = useState("");
  const [orgDesc, setOrgDesc] = useState("");
  const [website, setWebsite] = useState("");

  const { writeContract, data: txHash, isPending } = useWriteContract();
  const { isLoading: confirming, isSuccess } = useWaitForTransactionReceipt({ hash: txHash });

  const handleRegister = async () => {
    if (!address || !contracts || !orgName) return;
    setRegistering(true);

    try {
      const metadataURI = `data:application/json;base64,${btoa(JSON.stringify({
        name:         orgName,
        description:  orgDesc,
        organization: orgName,
        capabilities: ["x402-payments", "corporate-treasury"],
        website:      website || undefined,
      }))}`;

      writeContract({
        address:      contracts.agentRegistry,
        abi:          CORPORATE_AGENT_ABI,
        functionName: "registerAgent",
        args:         [metadataURI, AgentType.Corporate],
      });
    } finally {
      setRegistering(false);
    }
  };

  const handleAddDelegate = () => {
    if (!newDelegate || !/^0x[0-9a-fA-F]{40}$/.test(newDelegate)) return;
    if (delegates.includes(newDelegate)) return;
    setDelegates((prev) => [...prev, newDelegate]);
    setNewDelegate("");
  };

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
  };

  if (!isConnected) {
    return (
      <div className="max-w-2xl mx-auto mt-20 text-center space-y-4">
        <Wallet className="mx-auto text-white/20" size={48} />
        <h2 className="text-xl font-semibold text-white">Connect your wallet</h2>
        <p className="text-white/40">Connect your Safe multisig or EOA to manage your corporate agent</p>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6 animate-fade-in">
      {/* Page header */}
      <div>
        <h1 className="text-2xl font-bold text-white">Corporate Wallet</h1>
        <p className="text-white/40 text-sm mt-1">
          Manage your ERC-8004 agent identity and payment delegates
        </p>
      </div>

      {/* Current address */}
      <div className="glass rounded-xl p-4 border border-white/[0.06] flex items-center justify-between">
        <div>
          <p className="text-xs text-white/40 mb-1">Connected Address</p>
          <p className="font-mono text-white text-sm">{address}</p>
        </div>
        <button
          onClick={() => handleCopy(address!)}
          className="p-2 rounded-lg hover:bg-white/[0.04] text-white/40 hover:text-white/70 transition-all"
        >
          <Copy size={15} />
        </button>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 p-1 bg-white/[0.03] rounded-xl border border-white/[0.06]">
        {(["identity", "delegates", "register"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`flex-1 text-sm py-2 rounded-lg capitalize transition-all ${
              tab === t
                ? "bg-white/[0.08] text-white"
                : "text-white/40 hover:text-white/60"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {/* Tab: Identity */}
      {tab === "identity" && (
        <div className="space-y-4">
          <AgentIdentity />

          {/* Safe info */}
          <div className="glass rounded-xl p-5 border border-white/[0.06] space-y-3">
            <h3 className="text-sm font-medium text-white flex items-center gap-2">
              <Shield size={15} className="text-sky-400" />
              Safe Multisig Integration
            </h3>
            <p className="text-xs text-white/40">
              PayRoute is designed to work natively with{" "}
              <span className="text-sky-400">Safe</span> multisig wallets.
              Deploy a Safe and use it as your ERC-8004 agent — all payments
              require your configured threshold of signatures.
            </p>
            <div className="grid grid-cols-2 gap-3 text-xs">
              {[
                { label: "Gasless payments", desc: "EIP-3009 TransferWithAuthorization" },
                { label: "M-of-N approval",  desc: "Safe threshold for large payments"  },
                { label: "Delegate signers", desc: "Employees can pay within limits"     },
                { label: "Audit trail",      desc: "Every payment on-chain via ERC-8004" },
              ].map(({ label, desc }) => (
                <div key={label} className="bg-white/[0.03] rounded-lg p-3 border border-white/[0.04]">
                  <p className="text-white/70 font-medium mb-0.5">{label}</p>
                  <p className="text-white/30">{desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Tab: Delegates */}
      {tab === "delegates" && (
        <div className="space-y-4">
          <div className="glass rounded-xl p-5 border border-white/[0.06]">
            <h3 className="text-sm font-medium text-white flex items-center gap-2 mb-4">
              <Users size={15} className="text-sky-400" />
              Authorised Delegates
            </h3>
            <p className="text-xs text-white/40 mb-4">
              Delegates are employee EOAs that can sign x402 payments on behalf of
              your corporate Safe — without needing the full multisig threshold.
            </p>

            {/* Add delegate */}
            <div className="flex gap-2 mb-4">
              <input
                type="text"
                value={newDelegate}
                onChange={(e) => setNewDelegate(e.target.value)}
                placeholder="0x... employee address"
                className="flex-1 bg-white/[0.04] border border-white/[0.08] rounded-lg px-3 py-2 text-sm text-white placeholder:text-white/20 focus:outline-none focus:border-sky-500/50 font-mono"
              />
              <button
                onClick={handleAddDelegate}
                className="bg-sky-600 hover:bg-sky-500 text-white px-4 py-2 rounded-lg text-sm flex items-center gap-1.5 transition-colors"
              >
                <Plus size={14} />
                Add
              </button>
            </div>

            {/* Delegate list */}
            <div className="space-y-2">
              {delegates.length === 0 ? (
                <p className="text-center text-white/20 text-sm py-4">No delegates yet</p>
              ) : (
                delegates.map((d) => (
                  <div
                    key={d}
                    className="flex items-center justify-between bg-white/[0.03] rounded-lg px-3 py-2.5 border border-white/[0.04]"
                  >
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 rounded-full bg-gradient-to-br from-sky-500/30 to-violet-500/30" />
                      <span className="font-mono text-sm text-white/70">{shortAddress(d)}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-emerald-400 bg-emerald-400/10 px-2 py-0.5 rounded-full">
                        Active
                      </span>
                      <button
                        onClick={() => setDelegates((prev) => prev.filter((x) => x !== d))}
                        className="text-white/20 hover:text-red-400 transition-colors p-1"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {delegates.length > 0 && (
              <button className="mt-3 w-full bg-sky-600 hover:bg-sky-500 text-white text-sm py-2 rounded-lg transition-colors">
                Save Delegates On-Chain
              </button>
            )}
          </div>
        </div>
      )}

      {/* Tab: Register */}
      {tab === "register" && (
        <div className="glass rounded-xl p-5 border border-white/[0.06] space-y-5">
          <div>
            <h3 className="text-sm font-medium text-white mb-1">Register ERC-8004 Agent</h3>
            <p className="text-xs text-white/40">
              Register this wallet as a Corporate Agent on Ethereum. This creates
              your on-chain identity for x402 payments and EigenCloud reputation.
            </p>
          </div>

          {isSuccess ? (
            <div className="text-center py-6">
              <CheckCircle2 className="mx-auto mb-3 text-emerald-400" size={40} />
              <p className="text-white font-medium">Agent Registered!</p>
              <p className="text-white/40 text-sm mt-1">Your ERC-8004 identity is now on-chain</p>
              {txHash && (
                <a
                  href={`https://basescan.org/tx/${txHash}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sky-400 text-xs mt-3 inline-block hover:underline"
                >
                  View transaction
                </a>
              )}
            </div>
          ) : (
            <>
              <div className="space-y-3">
                <div>
                  <label className="text-xs text-white/50 mb-1.5 block">Organisation Name *</label>
                  <input
                    value={orgName}
                    onChange={(e) => setOrgName(e.target.value)}
                    placeholder="XTECH Corp"
                    className="w-full bg-white/[0.04] border border-white/[0.08] rounded-lg px-3 py-2.5 text-sm text-white placeholder:text-white/20 focus:outline-none focus:border-sky-500/50"
                  />
                </div>
                <div>
                  <label className="text-xs text-white/50 mb-1.5 block">Description</label>
                  <textarea
                    value={orgDesc}
                    onChange={(e) => setOrgDesc(e.target.value)}
                    placeholder="Corporate treasury for dApp payments"
                    rows={3}
                    className="w-full bg-white/[0.04] border border-white/[0.08] rounded-lg px-3 py-2.5 text-sm text-white placeholder:text-white/20 focus:outline-none focus:border-sky-500/50 resize-none"
                  />
                </div>
                <div>
                  <label className="text-xs text-white/50 mb-1.5 block">Website (optional)</label>
                  <input
                    value={website}
                    onChange={(e) => setWebsite(e.target.value)}
                    placeholder="https://yourcompany.com"
                    className="w-full bg-white/[0.04] border border-white/[0.08] rounded-lg px-3 py-2.5 text-sm text-white placeholder:text-white/20 focus:outline-none focus:border-sky-500/50"
                  />
                </div>
              </div>

              <button
                onClick={handleRegister}
                disabled={!orgName || isPending || confirming}
                className="w-full flex items-center justify-center gap-2 bg-violet-600 hover:bg-violet-500 disabled:opacity-40 disabled:cursor-not-allowed text-white py-3 rounded-lg transition-colors"
              >
                {isPending || confirming ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    {confirming ? "Confirming..." : "Waiting for signature..."}
                  </>
                ) : (
                  <>
                    <Shield size={16} />
                    Register Agent (ERC-8004)
                  </>
                )}
              </button>

              <p className="text-xs text-white/20 text-center">
                Metadata stored as IPFS URI · Gas-free on Base with EIP-3009
              </p>
            </>
          )}
        </div>
      )}
    </div>
  );
}
