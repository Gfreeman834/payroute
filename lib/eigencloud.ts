/**
 * EigenCloud integration
 *
 * EigenCloud provides verifiable AI compute for PayRoute:
 *   - Transaction risk scoring (is this payment anomalous?)
 *   - Contract address verification (is this a known dApp?)
 *   - Batch payment optimization
 *   - Fraud detection for corporate wallets
 *
 * Operator attestations flow back to CorporateAgent.recordTaskResult()
 * updating the corporate agent's reputation on-chain.
 */

export interface EigenCloudTask {
  taskType:  "risk_score" | "verify_contract" | "batch_optimize" | "fraud_detect";
  input:     Record<string, unknown>;
  agentAddr: string;
  chainId:   number;
}

export interface EigenCloudResult {
  taskId:     string;
  outputHash: string;      // keccak256 of JSON output — stored on-chain
  output:     Record<string, unknown>;
  verifier:   string;      // EigenCloud operator address
  signature:  string;      // For CorporateAgent.recordTaskResult()
  completedAt: number;
}

export interface RiskScoreResult {
  score:        number;    // 0–100 (100 = high risk)
  flags:        string[];
  recommendation: "allow" | "review" | "block";
}

export interface ContractVerification {
  verified:  boolean;
  name:      string;
  audited:   boolean;
  riskLevel: "low" | "medium" | "high";
  tags:      string[];
}

// ─────────────────────────────────────────────────────────────────────────────
// EigenCloud API client
// ─────────────────────────────────────────────────────────────────────────────

const EIGENCLOUD_ENDPOINT =
  process.env.EIGENCLOUD_API_URL ?? "https://api.eigencloud.xyz/v1";

export async function submitEigenCloudTask(task: EigenCloudTask): Promise<string> {
  const resp = await fetch(`${EIGENCLOUD_ENDPOINT}/tasks`, {
    method:  "POST",
    headers: { "Content-Type": "application/json" },
    body:    JSON.stringify(task),
  });

  if (!resp.ok) throw new Error(`EigenCloud task submit failed: ${resp.status}`);
  const data = await resp.json() as { taskId: string };
  return data.taskId;
}

export async function pollEigenCloudTask(
  taskId: string,
  maxRetries = 10,
  intervalMs = 2000
): Promise<EigenCloudResult> {
  for (let i = 0; i < maxRetries; i++) {
    const resp = await fetch(`${EIGENCLOUD_ENDPOINT}/tasks/${taskId}`);
    if (!resp.ok) throw new Error(`EigenCloud poll failed: ${resp.status}`);

    const data = await resp.json() as { status: string; result?: EigenCloudResult };
    if (data.status === "completed" && data.result) return data.result;
    if (data.status === "failed") throw new Error("EigenCloud task failed");

    await new Promise((r) => setTimeout(r, intervalMs));
  }
  throw new Error("EigenCloud task timed out");
}

// ─────────────────────────────────────────────────────────────────────────────
// High-level helpers
// ─────────────────────────────────────────────────────────────────────────────

/// Score a payment request for risk before routing
export async function scorePaymentRisk(params: {
  from:      string;
  to:        string;
  amount:    string;
  token:     string;
  dappName:  string;
  agentAddr: string;
  chainId:   number;
}): Promise<RiskScoreResult> {
  const taskId = await submitEigenCloudTask({
    taskType:  "risk_score",
    agentAddr: params.agentAddr,
    chainId:   params.chainId,
    input:     {
      from:      params.from,
      to:        params.to,
      amount:    params.amount,
      token:     params.token,
      dappName:  params.dappName,
    },
  });

  const result = await pollEigenCloudTask(taskId);
  return result.output as unknown as RiskScoreResult;
}

/// Verify a dApp contract address against EigenCloud's registry
export async function verifyContract(
  address: string,
  chainId: number,
  agentAddr: string
): Promise<ContractVerification> {
  const taskId = await submitEigenCloudTask({
    taskType:  "verify_contract",
    agentAddr,
    chainId,
    input: { address },
  });

  const result = await pollEigenCloudTask(taskId);
  return result.output as unknown as ContractVerification;
}

// Mock for hackathon demo (when EigenCloud API not available)
export function mockRiskScore(amount: number): RiskScoreResult {
  if (amount > 10_000 * 1e6) {
    return { score: 75, flags: ["large_amount"], recommendation: "review" };
  }
  if (amount > 1_000 * 1e6) {
    return { score: 30, flags: [], recommendation: "allow" };
  }
  return { score: 5, flags: [], recommendation: "allow" };
}
