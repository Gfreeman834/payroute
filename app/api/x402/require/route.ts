/**
 * x402 demo endpoint — returns HTTP 402 to demonstrate the protocol
 *
 * Any dApp can use this pattern:
 *   1. Return 402 with payment requirement
 *   2. Client pays via PayRoute
 *   3. Client retries with X-Payment header
 *   4. Server verifies and returns protected resource
 *
 * This endpoint serves as a testbed for the PayRoute x402 flow.
 */

import { NextRequest, NextResponse } from "next/server";
import { decodePaymentHeader } from "@/lib/x402";

// Registered paid resources (in production: from DB)
const PAID_RESOURCES: Record<string, {
  price:    number;   // USDC, 6 decimals
  name:     string;
  payTo:    string;
  token:    string;   // USDC on Base
}> = {
  "game-item-sword": {
    price:  5_000_000,   // 5 USDC
    name:   "Dragon Sword NFT",
    payTo:  "0x742d35Cc6634C0532925a3b8D430E5E5a1E8Cfc4",
    token:  "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
  },
  "api-access-1h": {
    price:  500_000,     // 0.50 USDC
    name:   "API Access (1 hour)",
    payTo:  "0x742d35Cc6634C0532925a3b8D430E5E5a1E8Cfc4",
    token:  "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
  },
  "eigencloud-compute": {
    price:  2_000_000,   // 2 USDC
    name:   "EigenCloud AI Compute Unit",
    payTo:  "0x742d35Cc6634C0532925a3b8D430E5E5a1E8Cfc4",
    token:  "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
  },
};

export async function GET(req: NextRequest) {
  const resourceId = req.nextUrl.searchParams.get("resource") ?? "api-access-1h";
  const resource   = PAID_RESOURCES[resourceId];

  if (!resource) {
    return NextResponse.json({ error: "Unknown resource" }, { status: 404 });
  }

  // Check for X-Payment header
  const paymentHeader = req.headers.get("X-Payment");

  if (paymentHeader) {
    const payment = decodePaymentHeader(paymentHeader);

    if (payment && verifyPayment(payment, resource.price, resource.payTo)) {
      // Payment verified — return the protected resource
      return NextResponse.json({
        success:    true,
        resource:   resourceId,
        data:       getResourceData(resourceId),
        paidAmount: resource.price,
        message:    `Access granted to: ${resource.name}`,
      });
    }

    return NextResponse.json({ error: "Invalid payment" }, { status: 402 });
  }

  // No payment — return 402 with requirements
  const requirement = {
    scheme:             "exact",
    network:            "base",
    maxAmountRequired:  String(resource.price),
    resource:           req.url,
    description:        resource.name,
    mimeType:           "application/json",
    payTo:              resource.payTo,
    maxTimeoutSeconds:  300,
    asset:              resource.token,
    extra: {
      name:    "USD Coin",
      version: "2",
    },
  };

  return NextResponse.json(requirement, { status: 402 });
}

function verifyPayment(
  payment: ReturnType<typeof decodePaymentHeader>,
  requiredAmount: number,
  requiredPayTo: string
): boolean {
  if (!payment) return false;
  const { authorization } = payment.payload;
  return (
    authorization.to.toLowerCase()  === requiredPayTo.toLowerCase() &&
    parseInt(authorization.value)   >= requiredAmount
  );
}

function getResourceData(resourceId: string): Record<string, unknown> {
  const data: Record<string, Record<string, unknown>> = {
    "game-item-sword":      { tokenId: 42,    name: "Dragon Sword", rarity: "Legendary", attack: 250 },
    "api-access-1h":        { apiKey: `pr_${Math.random().toString(36).slice(2)}`, expiresIn: 3600 },
    "eigencloud-compute":   { computeUnits: 100, jobId: `ec_${Date.now()}` },
  };
  return data[resourceId] ?? {};
}
