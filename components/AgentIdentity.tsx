"use client";

import { useAccount, useReadContract, useChainId } from "wagmi";
import { Shield, CheckCircle2, AlertCircle, Loader2, ExternalLink } from "lucide-react";
import { CORPORATE_AGENT_ABI, reputationLabel, reputationColor } from "@/lib/erc8004";
import { CONTRACTS } from "@/lib/contracts";
import { shortAddress } from "@/lib/safe";

export function AgentIdentity() {
  const { address, isConnected } = useAccount();
  const chainId = useChainId();
  const contracts = CONTRACTS[chainId];

  const { data: isRegistered, isLoading: loadingReg } = useReadContract({
    address:      contracts?.agentRegistry,
    abi:          CORPORATE_AGENT_ABI,
    functionName: "isRegistered",
    args:         address ? [address] : undefined,
    query:        { enabled: !!address && !!contracts },
  });

  const { data: identity, isLoading: loadingId } = useReadContract({
    address:      contracts?.agentRegistry,
    abi:          CORPORATE_AGENT_ABI,
    functionName: "identityOf",
    args:         address ? [address] : undefined,
    query:        { enabled: !!address && !!contracts && isRegistered === true },
  });

  const { data: repScore } = useReadContract({
    address:      contracts?.agentRegistry,
    abi:          CORPORATE_AGENT_ABI,
    functionName: "reputationOf",
    args:         address ? [address] : undefined,
    query:        { enabled: !!address && !!contracts && isRegistered === true },
  });

  if (!isConnected) {
    return (
      <div className="glass rounded-xl p-6 border border-white/[0.06] text-center">
        <Shield className="mx-auto mb-3 text-white/20" size={32} />
        <p className="text-white/40 text-sm">Connect wallet to view ERC-8004 identity</p>
      </div>
    );
  }

  if (loadingReg || loadingId) {
    return (
      <div className="glass rounded-xl p-6 flex items-center gap-3">
        <Loader2 className="animate-spin text-sky-400" size={20} />
        <span className="text-white/50 text-sm">Loading agent identity...</span>
      </div>
    );
  }

  const score = repScore ? Number(repScore) : 0;
  const agentTypeLabel = ["Corporate", "AI", "Hybrid"][(identity as any)?.agentType ?? 0];

  return (
    <div className="glass rounded-xl p-5 border border-white/[0.06] space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Shield size={18} className="text-violet-400" />
          <span className="text-sm font-medium text-white">ERC-8004 Identity</span>
        </div>
        {isRegistered ? (
          <span className="flex items-center gap-1 text-xs text-emerald-400 bg-emerald-400/10 border border-emerald-400/20 px-2 py-0.5 rounded-full">
            <CheckCircle2 size={11} />
            Active
          </span>
        ) : (
          <span className="flex items-center gap-1 text-xs text-orange-400 bg-orange-400/10 border border-orange-400/20 px-2 py-0.5 rounded-full">
            <AlertCircle size={11} />
            Not Registered
          </span>
        )}
      </div>

      {isRegistered && identity ? (
        <>
          {/* Agent info */}
          <div className="space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-white/40">Address</span>
              <span className="font-mono text-white/80 text-xs">{shortAddress(address!)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-white/40">Type</span>
              <span className="text-sky-400 text-xs font-medium">{agentTypeLabel}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-white/40">Owner</span>
              <span className="font-mono text-white/60 text-xs">
                {shortAddress((identity as any).owner)}
              </span>
            </div>
          </div>

          {/* Reputation */}
          <div className="pt-3 border-t border-white/[0.06]">
            <div className="flex justify-between items-center mb-2">
              <span className="text-sm text-white/40">Reputation</span>
              <span className={`text-sm font-semibold ${reputationColor(score)}`}>
                {reputationLabel(score)} ({(score / 100).toFixed(0)}%)
              </span>
            </div>
            <div className="w-full bg-white/[0.06] rounded-full h-1.5">
              <div
                className="h-1.5 rounded-full bg-gradient-to-r from-sky-500 to-violet-500 transition-all duration-500"
                style={{ width: `${score / 100}%` }}
              />
            </div>
          </div>

          {/* EigenCloud link */}
          <a
            href={`https://eigencloud.xyz/agents/${address}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 text-xs text-violet-400 hover:text-violet-300 transition-colors"
          >
            <ExternalLink size={11} />
            View on EigenCloud
          </a>
        </>
      ) : (
        <div className="space-y-3">
          <p className="text-xs text-white/40">
            Register this wallet as an ERC-8004 Corporate Agent to enable
            x402 gasless payments on behalf of your organisation.
          </p>
          <button
            onClick={() => {
              window.location.href = "/wallet?action=register";
            }}
            className="w-full bg-violet-600 hover:bg-violet-500 text-white text-sm py-2 rounded-lg transition-colors"
          >
            Register Agent
          </button>
        </div>
      )}
    </div>
  );
}
