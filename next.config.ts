import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Prevent Turbopack from compiling wallet/Web3 packages into the SSR bundle.
  // Turbopack's SSR worker simulates a browser environment with a broken
  // global.localStorage (--localstorage-file path is empty). These packages
  // check `typeof localStorage !== 'undefined'` and then call .getItem(),
  // crashing with "localStorage.getItem is not a function".
  // Marking them as external loads them via Node.js require() at runtime
  // (where typeof window === 'undefined'), so the localStorage guards work.
  serverExternalPackages: [
    "@rainbow-me/rainbowkit",
    "@reown/appkit",
    "@reown/appkit-common",
    "@reown/appkit-controllers",
    "@reown/appkit-ui",
    "@wagmi/core",
    "@wagmi/connectors",
    "wagmi",
    "@walletconnect/core",
    "@walletconnect/sign-client",
    "@walletconnect/universal-provider",
    "@walletconnect/keyvaluestorage",
    "@walletconnect/utils",
    "@metamask/sdk",
    "@base-org/account",
    "@coinbase/x402",
  ],
  // Keep webpack config for non-Turbopack builds (CI, production)
  webpack: (config) => {
    config.resolve.fallback = {
      ...config.resolve.fallback,
      fs: false,
      net: false,
      tls: false,
    };
    return config;
  },
  // Allow cross-origin requests for local dev
  async headers() {
    return [
      {
        source: "/api/:path*",
        headers: [
          { key: "Access-Control-Allow-Origin", value: "*" },
          { key: "Access-Control-Allow-Methods", value: "GET,POST,OPTIONS" },
          { key: "Access-Control-Allow-Headers", value: "Content-Type,X-Payment,X-Payment-Response" },
        ],
      },
    ];
  },
};

export default nextConfig;
