// PayRoute on Stellar — public testnet configuration.
// All values here are public (contract IDs, G-addresses). No secrets.
// Source of truth: contracts-stellar/deployments/testnet.json + harness/addresses.json

export const NETWORK = "Stellar Testnet";
export const NETWORK_PASSPHRASE = "Test SDF Network ; September 2015";
export const RPC_URL = "https://soroban-testnet.stellar.org";
export const HORIZON_URL = "https://horizon-testnet.stellar.org";
export const EXPLORER = "https://stellar.expert/explorer/testnet";

export const USDC_DECIMALS = 7;

// Deployed contracts (testnet, 2026-06-20)
export const CONTRACTS = {
  paymentRegistry: "CAJPPM6KTENCIKCTUOKEBN3TJZBYRJTRQMCWYTMITOW4EXBXQ3LVCKEP",
  corporateAccount: "CDJZRXQOI7YJAITMT5PCPZ3YML33BOLH4BMVRW5AO27C73EOIKLXNXPA",
  ed25519Verifier: "CB4E7WQT5F4QIXSGD6KIQQ767PR5YHKPUKRVSOA23A37744LHD4U5LAP",
  thresholdPolicy: "CAVNQICYSCB3OYESODZUIAP5VMU7JNIHELIX4HMTTGX5BDRY4LW7BINO",
  spendingLimitPolicy: "CCCLVKYNKT3W4H3VAANQ6TP6JPZFB4LLJ4IFC5X5ETPA7I6XPB764LWL",
  usdcSac: "CACRX5HSM6STJ3GH7CCCWUMI636E2ZH4FPWD7UAWJOIOMD3GJRGY4GNF",
} as const;

export const ACCOUNTS = {
  adminFacilitator: "GCAJGZOAVUFRZX34JUPMXQMJYEKDKGJW5PDK4VGCYF4GI23UFJWGOGMT",
  merchant: "GCUD75MLIHRQK3PAT3YAA7ZUXUPV5HBITHB3CO2AKXGPCIDWFA6AH43P",
  usdcIssuer: "GBR7MCSCSXPWQIA2HKIJEVEJG3LF6EDUH75R5HZ6DH7UOCAMS4LP52MM",
} as const;

// Policy parameters (as deployed)
export const POLICY = {
  multisigThreshold: 2,
  multisigSigners: 3,
  spendingLimitStroops: 50_000_000, // 5 USDC
  periodLedgers: 17_280, // ~1 day
} as const;

// Known on-chain proofs (real testnet tx hashes from the FAZ 3 milestone).
// Used as a verifiable fallback when the RPC event window has rolled past them.
export const PROOFS = {
  gaslessTransfer:
    "6c6beb30a532bc18015b40131f0b3e65df3306d0931ad5d3ae35bbc9a3113dc2",
  registryRecordV2:
    "7894668e884e6973272793d5d3e2d0ed1b11a5ed95622b3d924710afbe061399",
  registryRecordV1:
    "c0fa38b29d3c78f76fd2a057f3633b41e5dc5bd756f3c13f329e00bd4dffd478",
} as const;

export function fmtUsdc(stroops: bigint | number | string): string {
  const v = typeof stroops === "bigint" ? stroops : BigInt(Math.trunc(Number(stroops)));
  const whole = v / 10n ** BigInt(USDC_DECIMALS);
  const frac = v % 10n ** BigInt(USDC_DECIMALS);
  const fracStr = frac.toString().padStart(USDC_DECIMALS, "0").replace(/0+$/, "");
  return fracStr ? `${whole}.${fracStr}` : `${whole}`;
}

export function shortId(id: string, head = 6, tail = 6): string {
  if (id.length <= head + tail + 1) return id;
  return `${id.slice(0, head)}…${id.slice(-tail)}`;
}

export function txUrl(hash: string): string {
  return `${EXPLORER}/tx/${hash}`;
}

export function contractUrl(id: string): string {
  return `${EXPLORER}/contract/${id}`;
}

export function accountUrl(g: string): string {
  return `${EXPLORER}/account/${g}`;
}
