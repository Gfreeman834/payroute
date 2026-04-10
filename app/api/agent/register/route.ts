/**
 * ERC-8004 Agent registration helper
 * Builds and returns the transaction data for registering a corporate agent on-chain.
 * The actual tx is signed and sent by the client (Safe or EOA).
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { encodeFunctionData } from "viem";
import { CORPORATE_AGENT_ABI, AgentType, type AgentMetadata } from "@/lib/erc8004";
import { CONTRACTS } from "@/lib/contracts";

const RegisterSchema = z.object({
  chainId:      z.number(),
  agentAddress: z.string().regex(/^0x[0-9a-fA-F]{40}$/),
  metadata: z.object({
    name:         z.string().min(1).max(64),
    description:  z.string().max(512),
    organization: z.string().min(1),
    capabilities: z.array(z.string()),
    contact:      z.string().optional(),
    logoURI:      z.string().optional(),
    website:      z.string().optional(),
  }),
  agentType: z.enum(["Corporate", "AI", "Hybrid"]),
});

export async function POST(req: NextRequest) {
  try {
    const body   = await req.json();
    const parsed = RegisterSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid request", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { chainId, agentAddress, metadata, agentType } = parsed.data;

    const contracts = CONTRACTS[chainId];
    if (!contracts) {
      return NextResponse.json(
        { error: `Unsupported chain: ${chainId}` },
        { status: 400 }
      );
    }

    // Build IPFS metadata (in production: upload to IPFS/Arweave first)
    const metadataJSON: AgentMetadata = {
      name:         metadata.name,
      description:  metadata.description,
      organization: metadata.organization,
      capabilities: metadata.capabilities,
      contact:      metadata.contact,
      logoURI:      metadata.logoURI,
      website:      metadata.website,
    };

    // For hackathon: use data URI (production: upload to IPFS)
    const metadataURI = `data:application/json;base64,${btoa(JSON.stringify(metadataJSON))}`;

    // Encode registerAgent call
    const calldata = encodeFunctionData({
      abi:          CORPORATE_AGENT_ABI,
      functionName: "registerAgent",
      args:         [metadataURI, AgentType[agentType]],
    });

    return NextResponse.json({
      to:       contracts.agentRegistry,
      data:     calldata,
      value:    "0",
      chainId,
      agentAddress,
      metadataURI,
      description: `Register ${metadata.name} as ERC-8004 Corporate Agent`,
    });
  } catch (err) {
    console.error("Agent register error:", err);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  const chainId = parseInt(req.nextUrl.searchParams.get("chainId") ?? "84532");
  return NextResponse.json({
    contractAddress: CONTRACTS[chainId]?.agentRegistry ?? null,
    supportedChains: Object.keys(CONTRACTS).map(Number),
    agentTypes:      ["Corporate", "AI", "Hybrid"],
  });
}
