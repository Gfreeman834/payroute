import { NextResponse } from "next/server";
import { spawn, execSync } from "node:child_process";
import path from "node:path";
import fs from "node:fs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Repo root → contracts-stellar/harness holds the proven gasless-transfer script.
const HARNESS_DIR = path.join(process.cwd(), "contracts-stellar", "harness");

function resolveAdminSecret(): string | null {
  if (process.env.ADMIN_SECRET) return process.env.ADMIN_SECRET.trim();
  try {
    // Reuse the stellar CLI identity used to deploy/fund on testnet.
    return execSync("stellar keys secret payroute-admin", { encoding: "utf8" }).trim();
  } catch {
    return null;
  }
}

export async function POST(req: Request) {
  let amount = "30000000"; // 3 USDC default
  let nsig = "2";
  try {
    const body = await req.json();
    if (body?.amount) amount = String(body.amount);
    if (body?.nsig) nsig = String(body.nsig);
  } catch {
    /* use defaults */
  }

  if (!fs.existsSync(path.join(HARNESS_DIR, "transfer.mjs"))) {
    return NextResponse.json(
      { ok: false, error: "harness not found", dir: HARNESS_DIR },
      { status: 500 },
    );
  }
  if (!fs.existsSync(path.join(HARNESS_DIR, "node_modules", "@stellar"))) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "harness dependencies not installed. Run: cd contracts-stellar/harness && npm install",
      },
      { status: 503 },
    );
  }

  const ADMIN_SECRET = resolveAdminSecret();
  if (!ADMIN_SECRET) {
    return NextResponse.json(
      { ok: false, error: "admin secret unavailable (set ADMIN_SECRET or configure stellar CLI key payroute-admin)" },
      { status: 503 },
    );
  }

  // Build the script path at runtime so the bundler does not try to resolve it as a module.
  const scriptPath = path.join(HARNESS_DIR, "transfer.mjs");

  const result = await new Promise<{ code: number; out: string; err: string }>((resolve) => {
    const child = spawn(process.execPath, [scriptPath], {
      cwd: HARNESS_DIR,
      env: { ...process.env, AMOUNT: amount, NSIG: nsig, ADMIN_SECRET },
    });
    let out = "";
    let err = "";
    child.stdout.on("data", (d) => (out += d.toString()));
    child.stderr.on("data", (d) => (err += d.toString()));
    child.on("close", (code) => resolve({ code: code ?? -1, out, err }));
  });

  const combined = `${result.out}\n${result.err}`;
  const txMatch = combined.match(/TRANSFER TX:\s*([0-9a-f]{64})/i);
  const txHash = txMatch?.[1] ?? null;

  // Map the contract enforcement errors to friendly outcomes.
  let outcome: "success" | "spending_limit" | "threshold" | "error" = "error";
  if (txHash) outcome = "success";
  else if (/3221|SpendingLimitExceeded/i.test(combined)) outcome = "spending_limit";
  else if (/3202|threshold not met/i.test(combined)) outcome = "threshold";

  return NextResponse.json({
    ok: outcome === "success",
    outcome,
    txHash,
    amount,
    nsig: Number(nsig),
    log: combined.trim().split("\n").slice(-12),
  });
}
