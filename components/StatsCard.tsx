"use client";

import type { LucideIcon } from "lucide-react";

interface StatsCardProps {
  label:       string;
  value:       string;
  subvalue?:   string;
  icon:        LucideIcon;
  iconColor?:  string;
  trend?:      { value: string; up: boolean };
  glow?:       "blue" | "purple";
}

export function StatsCard({
  label,
  value,
  subvalue,
  icon: Icon,
  iconColor = "text-sky-400",
  trend,
  glow,
}: StatsCardProps) {
  return (
    <div className={`glass rounded-xl p-5 border border-white/[0.06] transition-all hover:border-white/10 ${
      glow === "blue" ? "glow-blue" : glow === "purple" ? "glow-purple" : ""
    }`}>
      <div className="flex items-start justify-between mb-4">
        <div className={`p-2 rounded-lg bg-white/[0.04] ${iconColor}`}>
          <Icon size={18} />
        </div>
        {trend && (
          <span className={`text-xs font-medium px-2 py-0.5 rounded-full border ${
            trend.up
              ? "text-emerald-400 bg-emerald-400/10 border-emerald-400/20"
              : "text-red-400 bg-red-400/10 border-red-400/20"
          }`}>
            {trend.up ? "+" : ""}{trend.value}
          </span>
        )}
      </div>
      <p className="text-2xl font-bold text-white tracking-tight">{value}</p>
      {subvalue && <p className="text-xs text-white/30 mt-0.5">{subvalue}</p>}
      <p className="text-sm text-white/40 mt-1">{label}</p>
    </div>
  );
}
