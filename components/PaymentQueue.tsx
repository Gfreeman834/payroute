"use client";

import { useState } from "react";
import { CheckCircle2, Clock, XCircle, Loader2, ArrowRight, Zap } from "lucide-react";
import { shortAddress } from "@/lib/safe";

export interface QueuedPayment {
  id:          string;
  dappName:    string;
  dappLogo?:   string;
  recipient:   string;
  amount:      string;      // formatted (e.g., "50.00")
  token:       "USDC" | "EURC";
  network:     string;
  status:      "pending" | "signing" | "broadcasting" | "confirmed" | "failed";
  txHash?:     string;
  createdAt:   number;
  requiresApproval: boolean;
  approvedBy?: string[];
  threshold?:  number;
}

interface PaymentQueueProps {
  payments:  QueuedPayment[];
  onApprove: (id: string) => Promise<void>;
  onCancel:  (id: string) => void;
}

export function PaymentQueue({ payments, onApprove, onCancel }: PaymentQueueProps) {
  const [loadingId, setLoadingId] = useState<string | null>(null);

  const handleApprove = async (id: string) => {
    setLoadingId(id);
    try {
      await onApprove(id);
    } finally {
      setLoadingId(null);
    }
  };

  if (payments.length === 0) {
    return (
      <div className="glass rounded-xl p-8 border border-white/[0.06] text-center">
        <Zap className="mx-auto mb-3 text-white/10" size={32} />
        <p className="text-white/30 text-sm">No pending payments</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {payments.map((p) => (
        <PaymentCard
          key={p.id}
          payment={p}
          isLoading={loadingId === p.id}
          onApprove={() => handleApprove(p.id)}
          onCancel={() => onCancel(p.id)}
        />
      ))}
    </div>
  );
}

function PaymentCard({
  payment: p,
  isLoading,
  onApprove,
  onCancel,
}: {
  payment:   QueuedPayment;
  isLoading: boolean;
  onApprove: () => void;
  onCancel:  () => void;
}) {
  const StatusIcon = {
    pending:      Clock,
    signing:      Loader2,
    broadcasting: Loader2,
    confirmed:    CheckCircle2,
    failed:       XCircle,
  }[p.status];

  const statusColor = {
    pending:      "text-yellow-400",
    signing:      "text-sky-400",
    broadcasting: "text-sky-400",
    confirmed:    "text-emerald-400",
    failed:       "text-red-400",
  }[p.status];

  const statusBg = {
    pending:      "bg-yellow-400/10 border-yellow-400/20",
    signing:      "bg-sky-400/10 border-sky-400/20",
    broadcasting: "bg-sky-400/10 border-sky-400/20",
    confirmed:    "bg-emerald-400/10 border-emerald-400/20",
    failed:       "bg-red-400/10 border-red-400/20",
  }[p.status];

  const spinning = p.status === "signing" || p.status === "broadcasting";

  return (
    <div className={`glass rounded-xl p-4 border transition-all ${
      p.status === "pending" ? "border-yellow-400/20" : "border-white/[0.06]"
    }`}>
      <div className="flex items-start justify-between gap-3">
        {/* Left: dApp info */}
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-sky-500/20 to-violet-500/20 border border-white/10 flex items-center justify-center shrink-0">
            <span className="text-lg">{getDAppEmoji(p.dappName)}</span>
          </div>
          <div className="min-w-0">
            <p className="text-sm font-medium text-white truncate">{p.dappName}</p>
            <p className="text-xs text-white/40 font-mono">{shortAddress(p.recipient)}</p>
          </div>
        </div>

        {/* Right: amount + status */}
        <div className="text-right shrink-0">
          <p className="text-sm font-semibold text-white">
            {p.amount} <span className="text-white/50 font-normal">{p.token}</span>
          </p>
          <span className={`inline-flex items-center gap-1 text-xs mt-1 border px-2 py-0.5 rounded-full ${statusBg} ${statusColor}`}>
            <StatusIcon size={10} className={spinning ? "animate-spin" : ""} />
            {p.status}
          </span>
        </div>
      </div>

      {/* Network badge */}
      <div className="flex items-center gap-2 mt-3">
        <span className="text-xs text-white/30 bg-white/[0.04] px-2 py-0.5 rounded-full">
          {p.network}
        </span>
        <span className="text-xs text-white/30">x402</span>
        {p.txHash && (
          <a
            href={`https://basescan.org/tx/${p.txHash}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1 text-xs text-sky-400 hover:text-sky-300 transition-colors ml-auto"
          >
            View tx <ArrowRight size={10} />
          </a>
        )}
      </div>

      {/* Multisig approval bar */}
      {p.requiresApproval && p.threshold && (
        <div className="mt-3 pt-3 border-t border-white/[0.06]">
          <div className="flex justify-between text-xs text-white/40 mb-1.5">
            <span>Safe approvals</span>
            <span>{p.approvedBy?.length ?? 0} / {p.threshold}</span>
          </div>
          <div className="flex gap-1">
            {Array.from({ length: p.threshold }).map((_, i) => (
              <div
                key={i}
                className={`flex-1 h-1 rounded-full ${
                  i < (p.approvedBy?.length ?? 0) ? "bg-emerald-400" : "bg-white/[0.08]"
                }`}
              />
            ))}
          </div>
        </div>
      )}

      {/* Actions */}
      {p.status === "pending" && (
        <div className="flex gap-2 mt-3">
          <button
            onClick={onApprove}
            disabled={isLoading}
            className="flex-1 flex items-center justify-center gap-2 bg-sky-600 hover:bg-sky-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm py-2 rounded-lg transition-colors"
          >
            {isLoading ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <CheckCircle2 size={14} />
            )}
            Approve
          </button>
          <button
            onClick={onCancel}
            disabled={isLoading}
            className="px-4 border border-white/10 hover:border-white/20 text-white/50 hover:text-white/80 text-sm py-2 rounded-lg transition-all"
          >
            Cancel
          </button>
        </div>
      )}
    </div>
  );
}

function getDAppEmoji(name: string): string {
  const n = name.toLowerCase();
  if (n.includes("game") || n.includes("quest"))  return "🎮";
  if (n.includes("dex")  || n.includes("swap"))   return "🔄";
  if (n.includes("eigen"))                          return "⚡";
  if (n.includes("api")  || n.includes("cloud"))  return "☁️";
  if (n.includes("nft"))                            return "🖼️";
  return "🔷";
}
