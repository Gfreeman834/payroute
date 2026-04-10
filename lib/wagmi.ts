import { getDefaultConfig } from "@rainbow-me/rainbowkit";
import { mainnet, base, arbitrum, sepolia, baseSepolia } from "wagmi/chains";

export const wagmiConfig = getDefaultConfig({
  appName: "PayRoute",
  projectId: process.env.NEXT_PUBLIC_WALLETCONNECT_ID ?? "payroute-hackathon",
  chains: [base, mainnet, arbitrum, sepolia, baseSepolia],
  ssr: true,
});
