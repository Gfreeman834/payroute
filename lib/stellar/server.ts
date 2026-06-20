// Server-only: read live state from the PayRoute contracts on Stellar testnet.
// (Imported only by route handlers / server components.)
import {
  rpc,
  TransactionBuilder,
  Account,
  Contract,
  Address,
  scValToNative,
  nativeToScVal,
  xdr,
} from "@stellar/stellar-sdk";
import { RPC_URL, NETWORK_PASSPHRASE, CONTRACTS, ACCOUNTS, PROOFS } from "./config";

const server = new rpc.Server(RPC_URL, { allowHttp: false });

// A throwaway source account for read-only simulation (never submitted).
function simSource() {
  return new Account(ACCOUNTS.adminFacilitator, "0");
}

async function readView(contractId: string, method: string, args: xdr.ScVal[] = []) {
  const contract = new Contract(contractId);
  const tx = new TransactionBuilder(simSource(), {
    fee: "100",
    networkPassphrase: NETWORK_PASSPHRASE,
  })
    .addOperation(contract.call(method, ...args))
    .setTimeout(30)
    .build();

  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) throw new Error(sim.error);
  if (!sim.result?.retval) throw new Error(`no retval for ${method}`);
  return scValToNative(sim.result.retval);
}

export type PaymentRow = {
  ledger: number | null;
  txHash: string | null;
  payer: string | null;
  merchant: string | null;
  amount: string; // stroops
  source: "event" | "proof";
};

export type DashboardData = {
  ok: boolean;
  network: string;
  latestLedger: number | null;
  paymentCount: number;
  totalPaidCorp: string; // stroops
  recorder: string | null;
  admin: string | null;
  payments: PaymentRow[];
  error?: string;
};

async function readRecentEvents(): Promise<PaymentRow[]> {
  const latest = await server.getLatestLedger();
  // testnet keeps ~ up to 120k ledgers of events; stay inside the window.
  const startLedger = Math.max(latest.sequence - 60_000, 1);
  const res = await server.getEvents({
    startLedger,
    filters: [{ type: "contract", contractIds: [CONTRACTS.paymentRegistry] }],
    limit: 50,
  });

  const rows: PaymentRow[] = [];
  for (const ev of res.events ?? []) {
    try {
      // PaymentRecorded topics: [symbol, payer, merchant]; value carries amount.
      const topics = ev.topic.map((t) => {
        try {
          return scValToNative(t);
        } catch {
          return null;
        }
      });
      const value = scValToNative(ev.value);
      // value may be a struct/map { token, amount, reference } or a scalar.
      let amount = "0";
      if (value && typeof value === "object" && "amount" in value) {
        amount = String((value as Record<string, unknown>).amount);
      } else if (typeof value === "bigint") {
        amount = value.toString();
      }
      rows.push({
        ledger: ev.ledger ?? null,
        txHash: ev.txHash ?? null,
        payer: topics[1] ? String(topics[1]) : null,
        merchant: topics[2] ? String(topics[2]) : null,
        amount,
        source: "event",
      });
    } catch {
      // skip unparseable event
    }
  }
  return rows.reverse(); // newest first
}

// Verifiable fallback from the documented FAZ 3 proofs (real on-chain tx).
function proofPayments(): PaymentRow[] {
  return [
    {
      ledger: null,
      txHash: PROOFS.gaslessTransfer,
      payer: CONTRACTS.corporateAccount,
      merchant: ACCOUNTS.merchant,
      amount: "30000000",
      source: "proof",
    },
    {
      ledger: null,
      txHash: PROOFS.registryRecordV1,
      payer: ACCOUNTS.adminFacilitator,
      merchant: ACCOUNTS.merchant,
      amount: "10000000",
      source: "proof",
    },
  ];
}

export async function getDashboardData(): Promise<DashboardData> {
  try {
    const corpScVal = new Address(CONTRACTS.corporateAccount).toScVal();

    const [latest, count, total, recorder, admin] = await Promise.all([
      server.getLatestLedger().then((l) => l.sequence).catch(() => null),
      readView(CONTRACTS.paymentRegistry, "payment_count").catch(() => 0),
      readView(CONTRACTS.paymentRegistry, "total_paid", [corpScVal]).catch(() => 0n),
      readView(CONTRACTS.paymentRegistry, "recorder").catch(() => null),
      readView(CONTRACTS.paymentRegistry, "admin").catch(() => null),
    ]);

    let payments = await readRecentEvents().catch(() => [] as PaymentRow[]);
    if (payments.length === 0) payments = proofPayments();

    return {
      ok: true,
      network: NETWORK_PASSPHRASE,
      latestLedger: latest,
      paymentCount: Number(count ?? 0),
      totalPaidCorp: (total ?? 0n).toString(),
      recorder: recorder ? String(recorder) : null,
      admin: admin ? String(admin) : null,
      payments,
    };
  } catch (e) {
    return {
      ok: false,
      network: NETWORK_PASSPHRASE,
      latestLedger: null,
      paymentCount: 0,
      totalPaidCorp: "0",
      recorder: null,
      admin: null,
      payments: proofPayments(),
      error: e instanceof Error ? e.message : String(e),
    };
  }
}

// Unused but kept for symmetry / future signer reads.
export const _scvU32 = (n: number) => nativeToScVal(n, { type: "u32" });
