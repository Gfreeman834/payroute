// Contract addresses by chainId — no wallet SDK imports here
export const CONTRACTS: Record<number, {
  agentRegistry:  `0x${string}`;
  paymentRouter:  `0x${string}`;
  corporateVault: `0x${string}`;
}> = {
  // Base Sepolia testnet (fill after deploy)
  84532: {
    agentRegistry:  "0x0000000000000000000000000000000000000001",
    paymentRouter:  "0x0000000000000000000000000000000000000002",
    corporateVault: "0x0000000000000000000000000000000000000003",
  },
};

// Token addresses
export const TOKENS: Record<number, { USDC: `0x${string}`; EURC: `0x${string}` }> = {
  1:     { USDC: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48", EURC: "0x1aBaEA1f7C830bD89Acc67eC4af516284b1bC33c" },
  8453:  { USDC: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", EURC: "0x60a3E35Cc302bFA44Cb288Bc5a4F316Fdb1adb42" },
  42161: { USDC: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831", EURC: "0x000000000000000000000000000000000000dead" },
  84532: { USDC: "0x036CbD53842c5426634e7929541eC2318f3dCF7e", EURC: "0x000000000000000000000000000000000000dead" },
};
