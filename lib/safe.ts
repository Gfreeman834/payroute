/**
 * Safe (Gnosis Safe) multisig integration
 *
 * PayRoute uses Safe as the corporate wallet — the Safe address is both:
 *   - The ERC-8004 agent identity
 *   - The EIP-3009 payment authorizer
 *
 * For payments below per-tx limit: any authorised delegate can sign alone
 * For payments above: full Safe threshold required (M-of-N)
 */

export interface SafeInfo {
  address:     string;
  threshold:   number;
  owners:      string[];
  chainId:     number;
  nonce:       number;
  version:     string;
}

export interface SafeTransaction {
  to:        string;
  value:     string;
  data:      string;
  operation: 0 | 1;  // 0 = Call, 1 = DelegateCall
  safeTxHash: string;
  confirmations: SafeConfirmation[];
  isExecuted: boolean;
}

export interface SafeConfirmation {
  owner:       string;
  signature:   string;
  submittedAt: string;
}

// Safe Transaction Service API (official Gnosis endpoint)
const SAFE_API: Record<number, string> = {
  1:      "https://safe-transaction-mainnet.safe.global",
  8453:   "https://safe-transaction-base.safe.global",
  42161:  "https://safe-transaction-arbitrum.safe.global",
  84532:  "https://safe-transaction-base-sepolia.safe.global",
  11155111: "https://safe-transaction-sepolia.safe.global",
};

function safeApiBase(chainId: number): string {
  return SAFE_API[chainId] ?? SAFE_API[84532];
}

export async function getSafeInfo(address: string, chainId: number): Promise<SafeInfo> {
  const url = `${safeApiBase(chainId)}/api/v1/safes/${address}/`;
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`Safe API error: ${resp.status}`);
  const data = await resp.json();
  return {
    address:   data.address,
    threshold: data.threshold,
    owners:    data.owners,
    chainId,
    nonce:     data.nonce,
    version:   data.version,
  };
}

export async function getPendingTransactions(
  safeAddress: string,
  chainId: number
): Promise<SafeTransaction[]> {
  const url = `${safeApiBase(chainId)}/api/v1/safes/${safeAddress}/multisig-transactions/?executed=false`;
  const resp = await fetch(url);
  if (!resp.ok) return [];
  const data = await resp.json();
  return data.results ?? [];
}

export async function proposeTransaction(
  safeAddress: string,
  chainId: number,
  tx: Omit<SafeTransaction, "safeTxHash" | "confirmations" | "isExecuted">,
  senderAddress: string,
  senderSignature: string
): Promise<string> {
  const url = `${safeApiBase(chainId)}/api/v1/safes/${safeAddress}/multisig-transactions/`;
  const resp = await fetch(url, {
    method:  "POST",
    headers: { "Content-Type": "application/json" },
    body:    JSON.stringify({
      ...tx,
      sender:    senderAddress,
      signature: senderSignature,
    }),
  });
  if (!resp.ok) throw new Error(`Safe propose error: ${resp.status}`);
  const data = await resp.json();
  return data.safeTxHash;
}

// Check if an address is an owner of the Safe
export function isSafeOwner(safeInfo: SafeInfo, address: string): boolean {
  return safeInfo.owners.some(
    (o) => o.toLowerCase() === address.toLowerCase()
  );
}

// Format Safe address for display
export function shortAddress(addr: string): string {
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}

// Determine if a payment can be done by delegate or needs full multisig
export function requiresFullMultisig(
  amountUSDC: bigint,
  perTxLimitUSDC: bigint
): boolean {
  return amountUSDC > perTxLimitUSDC;
}
