"use client";

import { useState } from "react";
import { Check, Copy, ExternalLink } from "lucide-react";
import { cn } from "@/lib/utils";

export function Card({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "rounded-2xl border border-white/8 bg-white/[0.03] backdrop-blur-sm",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function Badge({
  children,
  color = "sky",
  className,
}: {
  children: React.ReactNode;
  color?: "sky" | "violet" | "emerald" | "amber" | "rose" | "zinc";
  className?: string;
}) {
  const map: Record<string, string> = {
    sky: "bg-sky-500/12 text-sky-300 border-sky-500/25",
    violet: "bg-violet-500/12 text-violet-300 border-violet-500/25",
    emerald: "bg-emerald-500/12 text-emerald-300 border-emerald-500/25",
    amber: "bg-amber-500/12 text-amber-300 border-amber-500/25",
    rose: "bg-rose-500/12 text-rose-300 border-rose-500/25",
    zinc: "bg-white/5 text-zinc-300 border-white/10",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium",
        map[color],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function CopyButton({ text, label }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      onClick={() => {
        navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 1200);
      }}
      className="inline-flex items-center gap-1 text-zinc-500 transition hover:text-zinc-200"
      title={label ?? "Copy"}
    >
      {copied ? (
        <Check className="h-3.5 w-3.5 text-emerald-400" />
      ) : (
        <Copy className="h-3.5 w-3.5" />
      )}
    </button>
  );
}

export function AddressRow({
  label,
  value,
  href,
  short,
  accent = "sky",
}: {
  label: string;
  value: string;
  href?: string;
  short: string;
  accent?: "sky" | "violet" | "emerald" | "amber" | "zinc";
}) {
  const dot: Record<string, string> = {
    sky: "bg-sky-400",
    violet: "bg-violet-400",
    emerald: "bg-emerald-400",
    amber: "bg-amber-400",
    zinc: "bg-zinc-500",
  };
  return (
    <div className="flex items-center justify-between gap-3 py-2.5">
      <div className="flex min-w-0 items-center gap-2.5">
        <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", dot[accent])} />
        <span className="truncate text-sm text-zinc-400">{label}</span>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <code className="font-mono text-xs text-zinc-200">{short}</code>
        <CopyButton text={value} label={`Copy ${label}`} />
        {href && (
          <a
            href={href}
            target="_blank"
            rel="noreferrer"
            className="text-zinc-500 transition hover:text-sky-300"
            title="Open in explorer"
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        )}
      </div>
    </div>
  );
}
