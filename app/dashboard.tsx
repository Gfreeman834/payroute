"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  ArrowUpRight,
  CircleDollarSign,
  Fuel,
  Layers,
  Loader2,
  Send,
  ShieldCheck,
  Wallet,
  Zap,
} from "lucide-react";
import { Card, Badge, AddressRow } from "@/components/ui";
import {
  CONTRACTS,
  ACCOUNTS,
  POLICY,
  NETWORK,
  fmtUsdc,
  shortId,
  txUrl,
  contractUrl,
  accountUrl,
} from "@/lib/stellar/config";

type PaymentRow = {
  ledger: number | null;
  txHash: string | null;
  payer: string | null;
  merchant: string | null;
  amount: string;
  source: "event" | "proof";
};

type DashboardData = {
  ok: boolean;
  latestLedger: number | null;
  paymentCount: number;
  totalPaidCorp: string;
  recorder: string | null;
  payments: PaymentRow[];
  error?: string;
};

type PayResult = {
  ok: boolean;
  outcome: "success" | "spending_limit" | "threshold" | "error";
  txHash: string | null;
  amount: string;
  nsig: number;
  log: string[];
} | null;

export function Dashboard({ initial }: { initial: DashboardData }) {
  const [data, setData] = useState<DashboardData>(initial);
  const [refreshing, setRefreshing] = useState(false);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await fetch("/api/dashboard", { cache: "no-store" });
      const json = (await res.json()) as DashboardData;
      setData(json);
    } catch {
      /* keep last good */
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const id = setInterval(refresh, 15_000);
    return () => clearInterval(id);
  }, [refresh]);

  return (
    <div className="relative mx-auto min-h-screen max-w-7xl px-4 pb-20 pt-6 sm:px-6">
      {/* ambient glow */}
      <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[420px] bg-[radial-gradient(60%_60%_at_50%_0%,rgba(56,189,248,0.10),transparent_70%)]" />

      <Header data={data} refreshing={refreshing} onRefresh={refresh} />

      <section className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          icon={<Activity className="h-5 w-5" />}
          label="Payments recorded"
          value={String(data.paymentCount)}
          sub="on-chain registry count"
          accent="sky"
        />
        <Stat
          icon={<CircleDollarSign className="h-5 w-5" />}
          label="Total paid (corp)"
          value={`${fmtUsdc(data.totalPaidCorp)} USDC`}
          sub="cumulative, from treasury"
          accent="emerald"
        />
        <Stat
          icon={<ShieldCheck className="h-5 w-5" />}
          label="Multisig approval"
          value={`${POLICY.multisigThreshold}-of-${POLICY.multisigSigners}`}
          sub="ed25519 threshold policy"
          accent="violet"
        />
        <Stat
          icon={<Wallet className="h-5 w-5" />}
          label="Spending limit"
          value={`${fmtUsdc(POLICY.spendingLimitStroops)} USDC`}
          sub="per ~1-day period"
          accent="amber"
        />
      </section>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-5">
        <div className="lg:col-span-3 space-y-6">
          <PayPanel onDone={refresh} />
          <PaymentsTable payments={data.payments} />
        </div>
        <div className="lg:col-span-2 space-y-6">
          <ArchitectureCard />
          <ContractsCard recorder={data.recorder} />
        </div>
      </div>

      <footer className="mt-12 flex flex-col items-center gap-1 text-center text-xs text-zinc-600">
        <p>
          PayRoute on Stellar · {NETWORK} · payer holds no XLM (facilitator pays the fee)
        </p>
        <p>Built on Soroban · SEP-41 USDC · OpenZeppelin smart-account stack</p>
      </footer>
    </div>
  );
}

function Header({
  data,
  refreshing,
  onRefresh,
}: {
  data: DashboardData;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  return (
    <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-400 to-violet-500 shadow-lg shadow-sky-500/20">
          <Zap className="h-6 w-6 text-white" />
        </div>
        <div>
          <h1 className="text-xl font-semibold tracking-tight">
            PayRoute <span className="text-sky-400">on Stellar</span>
          </h1>
          <p className="text-sm text-zinc-500">
            Gasless · multisig-gated · spending-limited corporate payments
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <Badge color={data.ok ? "emerald" : "rose"}>
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              data.ok ? "bg-emerald-400 status-live" : "bg-rose-400"
            }`}
          />
          {data.ok ? "Testnet live" : "RPC error"}
        </Badge>
        {data.latestLedger && (
          <Badge color="zinc">
            <Layers className="h-3 w-3" />
            ledger {data.latestLedger.toLocaleString()}
          </Badge>
        )}
        <button
          onClick={onRefresh}
          disabled={refreshing}
          className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-zinc-300 transition hover:bg-white/10 disabled:opacity-50"
        >
          {refreshing ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : (
            <Activity className="h-3 w-3" />
          )}
          Refresh
        </button>
      </div>
    </header>
  );
}

function Stat({
  icon,
  label,
  value,
  sub,
  accent,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  sub: string;
  accent: "sky" | "emerald" | "violet" | "amber";
}) {
  const ring: Record<string, string> = {
    sky: "text-sky-300 bg-sky-500/10",
    emerald: "text-emerald-300 bg-emerald-500/10",
    violet: "text-violet-300 bg-violet-500/10",
    amber: "text-amber-300 bg-amber-500/10",
  };
  return (
    <Card className="p-5">
      <div className={`mb-3 inline-flex rounded-xl p-2 ${ring[accent]}`}>{icon}</div>
      <div className="text-2xl font-semibold tracking-tight">{value}</div>
      <div className="mt-1 text-sm font-medium text-zinc-300">{label}</div>
      <div className="text-xs text-zinc-500">{sub}</div>
    </Card>
  );
}

const PRESETS = [
  { label: "3 USDC · 2 signers", amount: 30_000_000, nsig: 2, hint: "valid" },
  { label: "6 USDC · 2 signers", amount: 60_000_000, nsig: 2, hint: "over limit" },
  { label: "1 USDC · 1 signer", amount: 10_000_000, nsig: 1, hint: "under threshold" },
] as const;

function PayPanel({ onDone }: { onDone: () => void }) {
  const [amount, setAmount] = useState(30_000_000);
  const [nsig, setNsig] = useState(2);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<PayResult>(null);

  const send = useCallback(async () => {
    setBusy(true);
    setResult(null);
    try {
      const res = await fetch("/api/pay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: String(amount), nsig: String(nsig) }),
      });
      const json = (await res.json()) as PayResult;
      setResult(json);
      if (json?.ok) onDone();
    } catch {
      setResult({ ok: false, outcome: "error", txHash: null, amount: String(amount), nsig, log: ["request failed"] });
    } finally {
      setBusy(false);
    }
  }, [amount, nsig, onDone]);

  return (
    <Card className="p-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Send className="h-4 w-4 text-sky-300" />
          <h2 className="font-semibold">Send a gasless payment</h2>
        </div>
        <Badge color="sky">
          <Fuel className="h-3 w-3" />
          payer pays 0 XLM
        </Badge>
      </div>
      <p className="mt-1 text-sm text-zinc-500">
        Transfers SEP-41 USDC from the corporate account to the merchant. Enforced by the
        2-of-3 multisig + spending limit; the facilitator fee-bumps and pays the fee.
      </p>

      <div className="mt-5 flex flex-wrap gap-2">
        {PRESETS.map((p) => (
          <button
            key={p.label}
            onClick={() => {
              setAmount(p.amount);
              setNsig(p.nsig);
            }}
            className={`rounded-lg border px-3 py-1.5 text-xs transition ${
              amount === p.amount && nsig === p.nsig
                ? "border-sky-500/40 bg-sky-500/10 text-sky-200"
                : "border-white/10 bg-white/[0.03] text-zinc-400 hover:bg-white/[0.06]"
            }`}
          >
            {p.label}
            <span className="ml-1.5 text-zinc-600">({p.hint})</span>
          </button>
        ))}
      </div>

      <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <label className="sm:col-span-2 block">
          <span className="text-xs text-zinc-500">Amount (USDC)</span>
          <input
            type="number"
            min={0}
            step={0.1}
            value={amount / 10_000_000}
            onChange={(e) => setAmount(Math.round(Number(e.target.value) * 10_000_000))}
            className="mt-1 w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 font-mono text-sm outline-none focus:border-sky-500/40"
          />
        </label>
        <label className="block">
          <span className="text-xs text-zinc-500">Signers</span>
          <select
            value={nsig}
            onChange={(e) => setNsig(Number(e.target.value))}
            className="mt-1 w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm outline-none focus:border-sky-500/40"
          >
            <option value={1}>1 of 3</option>
            <option value={2}>2 of 3</option>
            <option value={3}>3 of 3</option>
          </select>
        </label>
      </div>

      <button
        onClick={send}
        disabled={busy}
        className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-violet-500 px-4 py-2.5 font-medium text-white shadow-lg shadow-sky-500/20 transition hover:opacity-90 disabled:opacity-60"
      >
        {busy ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Signing & submitting…
          </>
        ) : (
          <>
            <Send className="h-4 w-4" />
            Send gasless transfer
          </>
        )}
      </button>

      {result && <PayResultView result={result} />}
    </Card>
  );
}

function PayResultView({ result }: { result: NonNullable<PayResult> }) {
  const styles: Record<string, { color: "emerald" | "rose" | "amber"; text: string }> = {
    success: { color: "emerald", text: "Transfer settled (gasless)" },
    spending_limit: { color: "amber", text: "Rejected — spending limit exceeded (3221)" },
    threshold: { color: "amber", text: "Rejected — multisig threshold not met (3202)" },
    error: { color: "rose", text: "Failed" },
  };
  const s = styles[result.outcome];
  return (
    <div className="mt-4 rounded-xl border border-white/10 bg-black/30 p-4">
      <Badge color={s.color}>{s.text}</Badge>
      {result.txHash && (
        <a
          href={txUrl(result.txHash)}
          target="_blank"
          rel="noreferrer"
          className="mt-3 flex items-center gap-1.5 font-mono text-xs text-sky-300 hover:underline"
        >
          {shortId(result.txHash, 10, 10)}
          <ArrowUpRight className="h-3 w-3" />
        </a>
      )}
      {result.log?.length > 0 && (
        <pre className="mt-3 max-h-32 overflow-auto whitespace-pre-wrap break-all rounded-lg bg-black/40 p-2 font-mono text-[11px] leading-relaxed text-zinc-500">
          {result.log.join("\n")}
        </pre>
      )}
    </div>
  );
}

function PaymentsTable({ payments }: { payments: PaymentRow[] }) {
  return (
    <Card className="p-6">
      <h2 className="font-semibold">Recent payments</h2>
      <p className="mt-1 text-sm text-zinc-500">
        Settled SEP-41 transfers recorded in the on-chain registry.
      </p>
      <div className="mt-4 overflow-hidden rounded-xl border border-white/8">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-white/[0.03] text-left text-xs text-zinc-500">
              <th className="px-3 py-2 font-medium">Amount</th>
              <th className="px-3 py-2 font-medium">From → To</th>
              <th className="px-3 py-2 font-medium">Tx</th>
              <th className="px-3 py-2 font-medium text-right">Source</th>
            </tr>
          </thead>
          <tbody>
            {payments.length === 0 && (
              <tr>
                <td colSpan={4} className="px-3 py-6 text-center text-zinc-600">
                  No payments yet.
                </td>
              </tr>
            )}
            {payments.map((p, i) => (
              <tr key={`${p.txHash ?? "x"}-${i}`} className="border-t border-white/5">
                <td className="px-3 py-3 font-mono text-emerald-300">
                  {fmtUsdc(p.amount)} USDC
                </td>
                <td className="px-3 py-3 font-mono text-xs text-zinc-400">
                  {p.payer ? shortId(p.payer, 4, 4) : "—"}
                  <span className="mx-1 text-zinc-600">→</span>
                  {p.merchant ? shortId(p.merchant, 4, 4) : "—"}
                </td>
                <td className="px-3 py-3">
                  {p.txHash ? (
                    <a
                      href={txUrl(p.txHash)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-mono text-xs text-sky-300 hover:underline"
                    >
                      {shortId(p.txHash, 6, 6)}
                      <ArrowUpRight className="h-3 w-3" />
                    </a>
                  ) : (
                    <span className="text-zinc-600">—</span>
                  )}
                </td>
                <td className="px-3 py-3 text-right">
                  <Badge color={p.source === "event" ? "sky" : "zinc"}>{p.source}</Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function ArchitectureCard() {
  return (
    <Card className="p-6">
      <h2 className="font-semibold">How it works</h2>
      <div className="mt-4 space-y-3">
        <Step
          n={1}
          title="Direct SEP-41 transfer"
          body="USDC.transfer(corp → merchant). Stays a plain transfer so the x402 facilitator can settle it."
        />
        <Step
          n={2}
          title="__check_auth enforces policy"
          body="2-of-3 ed25519 multisig + per-period spending limit, via a CallContract(USDC) context rule."
        />
        <Step
          n={3}
          title="Facilitator pays the fee"
          body="The corporate account holds no XLM — the facilitator fee-bumps and submits. Fully gasless."
        />
        <Step
          n={4}
          title="Off-path audit record"
          body="A separate recorder-authorized tx writes the payment to the registry (count + cumulative totals)."
        />
      </div>
    </Card>
  );
}

function Step({ n, title, body }: { n: number; title: string; body: string }) {
  return (
    <div className="flex gap-3">
      <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-sky-500/15 text-xs font-semibold text-sky-300">
        {n}
      </div>
      <div>
        <div className="text-sm font-medium text-zinc-200">{title}</div>
        <div className="text-xs text-zinc-500">{body}</div>
      </div>
    </div>
  );
}

function ContractsCard({ recorder }: { recorder: string | null }) {
  return (
    <Card className="p-6">
      <h2 className="font-semibold">Deployed contracts</h2>
      <p className="mt-1 text-xs text-zinc-500">{NETWORK} · 2026-06-20</p>
      <div className="mt-3 divide-y divide-white/5">
        <AddressRow
          label="Corporate account"
          value={CONTRACTS.corporateAccount}
          short={shortId(CONTRACTS.corporateAccount)}
          href={contractUrl(CONTRACTS.corporateAccount)}
          accent="sky"
        />
        <AddressRow
          label="Payment registry"
          value={CONTRACTS.paymentRegistry}
          short={shortId(CONTRACTS.paymentRegistry)}
          href={contractUrl(CONTRACTS.paymentRegistry)}
          accent="emerald"
        />
        <AddressRow
          label="Threshold policy (2-of-3)"
          value={CONTRACTS.thresholdPolicy}
          short={shortId(CONTRACTS.thresholdPolicy)}
          href={contractUrl(CONTRACTS.thresholdPolicy)}
          accent="violet"
        />
        <AddressRow
          label="Spending-limit policy"
          value={CONTRACTS.spendingLimitPolicy}
          short={shortId(CONTRACTS.spendingLimitPolicy)}
          href={contractUrl(CONTRACTS.spendingLimitPolicy)}
          accent="amber"
        />
        <AddressRow
          label="ed25519 verifier"
          value={CONTRACTS.ed25519Verifier}
          short={shortId(CONTRACTS.ed25519Verifier)}
          href={contractUrl(CONTRACTS.ed25519Verifier)}
          accent="zinc"
        />
        <AddressRow
          label="USDC (SEP-41 SAC)"
          value={CONTRACTS.usdcSac}
          short={shortId(CONTRACTS.usdcSac)}
          href={contractUrl(CONTRACTS.usdcSac)}
          accent="zinc"
        />
        <AddressRow
          label="Merchant"
          value={ACCOUNTS.merchant}
          short={shortId(ACCOUNTS.merchant)}
          href={accountUrl(ACCOUNTS.merchant)}
          accent="zinc"
        />
        <AddressRow
          label="Recorder / facilitator"
          value={recorder ?? ACCOUNTS.adminFacilitator}
          short={shortId(recorder ?? ACCOUNTS.adminFacilitator)}
          href={accountUrl(recorder ?? ACCOUNTS.adminFacilitator)}
          accent="zinc"
        />
      </div>
    </Card>
  );
}
