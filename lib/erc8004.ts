/**
 * ERC-8004 agent registry client
 * Interacts with CorporateAgent.sol
 */

import { createPublicClient, http, type Address } from "viem";
import { base, baseSepolia } from "wagmi/chains";

// ABI — minimal subset needed by the frontend
export const CORPORATE_AGENT_ABI = [
  {
    name: "registerAgent",
    type: "function",
    stateMutability: "nonpayable",
    inputs: [
      { name: "metadataURI", type: "string" },
      { name: "agentType",   type: "uint8"  },
    ],
    outputs: [],
  },
  {
    name: "addDelegate",
    type: "function",
    stateMutability: "nonpayable",
    inputs: [
      { name: "agent",    type: "address" },
      { name: "delegate", type: "address" },
    ],
    outputs: [],
  },
  {
    name: "removeDelegate",
    type: "function",
    stateMutability: "nonpayable",
    inputs: [
      { name: "agent",    type: "address" },
      { name: "delegate", type: "address" },
    ],
    outputs: [],
  },
  {
    name: "identityOf",
    type: "function",
    stateMutability: "view",
    inputs:  [{ name: "agent", type: "address" }],
    outputs: [
      {
        type: "tuple",
        components: [
          { name: "owner",        type: "address" },
          { name: "metadataURI",  type: "string"  },
          { name: "registeredAt", type: "uint64"  },
          { name: "updatedAt",    type: "uint64"  },
          { name: "active",       type: "bool"    },
          { name: "agentType",    type: "uint8"   },
        ],
      },
    ],
  },
  {
    name: "reputationOf",
    type: "function",
    stateMutability: "view",
    inputs:  [{ name: "agent", type: "address" }],
    outputs: [{ name: "", type: "uint32" }],
  },
  {
    name: "reputationRecord",
    type: "function",
    stateMutability: "view",
    inputs:  [{ name: "agent", type: "address" }],
    outputs: [
      {
        type: "tuple",
        components: [
          { name: "totalPayments",    type: "uint64"  },
          { name: "totalVolumeUSDC",  type: "uint128" },
          { name: "successfulTasks",  type: "uint64"  },
          { name: "failedTasks",      type: "uint64"  },
          { name: "score",            type: "uint32"  },
          { name: "lastUpdated",      type: "uint64"  },
        ],
      },
    ],
  },
  {
    name: "isRegistered",
    type: "function",
    stateMutability: "view",
    inputs:  [{ name: "agent", type: "address" }],
    outputs: [{ name: "", type: "bool" }],
  },
  {
    name: "isDelegate",
    type: "function",
    stateMutability: "view",
    inputs:  [{ name: "agent", type: "address" }, { name: "delegate", type: "address" }],
    outputs: [{ name: "", type: "bool" }],
  },
  {
    name: "AgentRegistered",
    type: "event",
    inputs: [
      { name: "agent",     type: "address", indexed: true  },
      { name: "owner",     type: "address", indexed: true  },
      { name: "agentType", type: "uint8",   indexed: false },
    ],
  },
] as const;

// Agent type enum
export const AgentType = { Corporate: 0, AI: 1, Hybrid: 2 } as const;

export interface AgentIdentity {
  owner:        Address;
  metadataURI:  string;
  registeredAt: bigint;
  updatedAt:    bigint;
  active:       boolean;
  agentType:    number;
}

export interface ReputationRecord {
  totalPayments:   bigint;
  totalVolumeUSDC: bigint;
  successfulTasks: bigint;
  failedTasks:     bigint;
  score:           number;
  lastUpdated:     bigint;
}

// Score to label mapping
export function reputationLabel(score: number): string {
  if (score >= 9_000) return "Excellent";
  if (score >= 7_500) return "Good";
  if (score >= 5_000) return "Neutral";
  if (score >= 2_500) return "Poor";
  return "Critical";
}

export function reputationColor(score: number): string {
  if (score >= 9_000) return "text-emerald-400";
  if (score >= 7_500) return "text-green-400";
  if (score >= 5_000) return "text-yellow-400";
  if (score >= 2_500) return "text-orange-400";
  return "text-red-400";
}

// IPFS metadata schema for ERC-8004 agents
export interface AgentMetadata {
  name:         string;
  description:  string;
  organization: string;
  capabilities: string[];
  contact?:     string;
  logoURI?:     string;
  website?:     string;
}
