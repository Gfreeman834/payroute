/**
 * x402 client — handles HTTP 402 Payment Required responses
 *
 * Flow:
 *   1. Client sends request to a dApp endpoint
 *   2. Server responds with 402 + payment requirements JSON
 *   3. This lib builds the EIP-3009 TransferWithAuthorization payload
 *   4. Signer (Safe or delegate) signs off-chain
 *   5. Retry request with X-Payment header
 *   6. Server verifies and fulfills
 */

import { createPublicClient, createWalletClient, http, parseUnits, type Address } from "viem";
import { base, baseSepolia } from "wagmi/chains";

// ─────────────────────────────────────────────────────────────────────────────
// Types (aligned with x402 V2 spec)
// ─────────────────────────────────────────────────────────────────────────────

export interface X402PaymentRequirement {
  scheme:         "exact";          // x402 V2 uses "exact" scheme
  network:        string;           // e.g. "base", "ethereum"
  maxAmountRequired: string;        // token amount as string (e.g. "1000000" = 1 USDC)
  resource:       string;           // The resource URL
  description:    string;
  mimeType:       string;
  payTo:          Address;          // Recipient address
  maxTimeoutSeconds: number;
  asset:          Address;          // Token contract address
  extra?: {
    name:    string;
    version: string;
  };
}

export interface X402PaymentPayload {
  scheme:   "exact";
  network:  string;
  payload: {
    signature:    string;
    authorization: EIP3009Authorization;
  };
  x402Version: 1;
}

export interface EIP3009Authorization {
  from:        Address;
  to:          Address;
  value:       string;
  validAfter:  string;
  validBefore: string;
  nonce:       string;
}

// ─────────────────────────────────────────────────────────────────────────────
// EIP-712 domain & type data for EIP-3009 TransferWithAuthorization
// ─────────────────────────────────────────────────────────────────────────────

export function buildEIP3009TypeData(
  tokenName:    string,
  tokenVersion: string,
  tokenAddress: Address,
  chainId:      number,
  auth:         EIP3009Authorization
) {
  return {
    domain: {
      name:              tokenName,
      version:           tokenVersion,
      chainId:           BigInt(chainId),
      verifyingContract: tokenAddress,
    },
    types: {
      TransferWithAuthorization: [
        { name: "from",        type: "address" },
        { name: "to",          type: "address" },
        { name: "value",       type: "uint256" },
        { name: "validAfter",  type: "uint256" },
        { name: "validBefore", type: "uint256" },
        { name: "nonce",       type: "bytes32" },
      ],
    },
    primaryType: "TransferWithAuthorization" as const,
    message: {
      from:        auth.from,
      to:          auth.to,
      value:       BigInt(auth.value),
      validAfter:  BigInt(auth.validAfter),
      validBefore: BigInt(auth.validBefore),
      nonce:       auth.nonce as `0x${string}`,
    },
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Build a payment payload from a 402 requirement
// ─────────────────────────────────────────────────────────────────────────────

export function buildPaymentAuthorization(
  requirement: X402PaymentRequirement,
  from: Address,
  ttlSeconds: number = 300
): EIP3009Authorization {
  const now = Math.floor(Date.now() / 1000);
  // Random nonce: 32 bytes hex
  const nonce = `0x${[...Array(32)]
    .map(() => Math.floor(Math.random() * 256).toString(16).padStart(2, "0"))
    .join("")}`;

  return {
    from,
    to:          requirement.payTo,
    value:       requirement.maxAmountRequired,
    validAfter:  String(now - 10),           // allow 10s clock skew
    validBefore: String(now + ttlSeconds),
    nonce,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// x402 fetch wrapper — intercepts 402, pays, retries
// ─────────────────────────────────────────────────────────────────────────────

export async function x402Fetch(
  url:     string,
  options: RequestInit,
  signer: {
    address: Address;
    signTypedData: (params: Parameters<typeof buildEIP3009TypeData>[5 & any]) => Promise<`0x${string}`>;
  },
  chainId: number
): Promise<Response> {
  // First attempt
  const firstResp = await fetch(url, options);

  if (firstResp.status !== 402) return firstResp;

  // Parse payment requirement
  const requirement: X402PaymentRequirement = await firstResp.json();

  // Build authorization
  const auth = buildPaymentAuthorization(requirement, signer.address);

  // Get token metadata for EIP-712 domain
  const tokenMeta = requirement.extra ?? { name: "USD Coin", version: "2" };

  // Sign with EIP-712
  const typeData = buildEIP3009TypeData(
    tokenMeta.name,
    tokenMeta.version,
    requirement.asset,
    chainId,
    auth
  );

  const signature = await signer.signTypedData(typeData as any);

  // Build payment header
  const payment: X402PaymentPayload = {
    scheme:      "exact",
    network:     requirement.network,
    payload:     { signature, authorization: auth },
    x402Version: 1,
  };

  const encodedPayment = btoa(JSON.stringify(payment));

  // Retry with payment
  return fetch(url, {
    ...options,
    headers: {
      ...(options.headers ?? {}),
      "X-Payment":        encodedPayment,
      "X-Payment-Version": "2",
    },
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Server-side: verify incoming X-Payment header (for dApp servers)
// ─────────────────────────────────────────────────────────────────────────────

export function decodePaymentHeader(header: string): X402PaymentPayload | null {
  try {
    return JSON.parse(atob(header)) as X402PaymentPayload;
  } catch {
    return null;
  }
}

export function buildPaymentResponse(success: boolean, txHash?: string) {
  return {
    success,
    txHash:    txHash ?? null,
    timestamp: Date.now(),
  };
}
