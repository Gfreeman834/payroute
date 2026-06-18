---
title: PayRoute on Stellar - Session Handoff
created: 2026-06-18
tags: [payroute, stellar, soroban, x402, handoff]
---

# PayRoute on Stellar - Session Handoff

Handoff so a fresh Claude Code session (running inside WSL Ubuntu) can resume the
Stellar port exactly where the Windows session stopped. The Windows native build
is blocked by Smart App Control; WSL is the path forward.

## Goal

Port the EVM PayRoute payment gateway to Stellar/Soroban. Core: gasless,
multisig-gated x402 USDC payments from a corporate treasury. Target a Stellar
Turkiye Instaward (30-day SOW) and ETHGlobal Lisbon 2026.

## Hard rules (do not break)

- Ground every Soroban API in the cloned reference repos, never from memory.
- Gasless = facilitator (OpenZeppelin Relayer) sponsors the fee via fee-bump.
  No EIP-3009. Use Soroban authorization entries.
- Multisig = OpenZeppelin Smart Account (multisig + spending limit + scoped
  permission). No Safe.
- USDC = SEP-41 token interface. No ERC-20 assumptions.
- Contracts = Rust + soroban-sdk. No Foundry/Solidity.
- No em dash in any user-facing artifact (SOW, presentation).
- User paces the work: stops with "duralim", resumes with "devam". Ask before
  installing system software (see memory: no-system-installs).

## Architecture decision (CONFIRMED by user: off-path router)

The canonical "Built on Stellar" x402 facilitator only settles a DIRECT SEP-41
`transfer` and rejects sub-invocations / facilitator-in-auth. So:

- Payer = the OpenZeppelin Smart Account (a contract address).
- Payment = `USDC.transfer(from = SmartAccount, to = merchant, amount)`.
- `require_auth` on the transfer triggers the Smart Account `__check_auth`,
  which runs multisig threshold + spending-limit policies.
- Facilitator fee-bumps and submits. Gasless + multisig + limits, no router in
  the payment path.
- `payment_registry` is OFF-PATH: the backend records each settled payment in a
  separate, recorder-authorized tx (audit trail). It is NOT in the transfer.

## What is DONE

- FAZ 1A: Instawards SOW filled (Node zip/XML edit, structure preserved, section
  2 Overview and 6.2 checklist untouched). Output:
  `payroute/docs/Instawards-SOW-PayRoute.docx` + `.pdf`.
- FAZ 1B: `payroute/presentation.html` rewritten for Stellar (10 slides, dark
  theme, arrow-key deck, Save as PDF, no mocks, no em dash). On branch `stellar`.
- Reference repos cloned to `Desktop/stellar-ref/`:
  - `x402-stellar` (stellar/x402-stellar)
  - `relayer-plugin-x402-facilitator` (OpenZeppelin) = the "stellar-plugin"
  - `stellar-contracts` (OpenZeppelin) = OZ Smart Account + policies
- FAZ 2 skeleton in `payroute/contracts-stellar/` (branch `stellar`):
  - workspace `Cargo.toml`, `rust-toolchain.toml`
  - `contracts/corporate_account` (payer Smart Account, mirrors OZ
    multisig-smart-account example)
  - `contracts/payment_registry` (off-path audit, OZ conventions, 2 passing-by-
    design unit tests)
  - `README.md`
- Toolchain installed on Windows: Rust 1.96 (switched to GNU host
  `x86_64-pc-windows-gnu`, target `wasm32v1-none`), stellar CLI 26.1.0, testnet
  network added. NOTE: these are Windows installs; WSL needs its own.

## BLOCKER (why WSL)

Windows 11 Smart App Control is ON (`VerifiedAndReputablePolicyState = 1`). It
blocks cargo from running freshly built, unsigned build-script `.exe` files
(`os error 4551`), so native Rust builds fail. WSL Ubuntu (already installed,
WSL2) has no SAC. Build there.

## Verified APIs (from the cloned repos, file:line)

Versions: `soroban-sdk = 26.1.0` (feature `experimental_spec_shaking_v2`),
`stellar-accounts = 0.7.1`, `stellar-contract-utils = 0.7.1`. Toolchain: stable,
target `wasm32v1-none`.

Smart Account (stellar-contracts/examples/multisig-smart-account/account/src/contract.rs):
- `__constructor(e, signers: Vec<Signer>, policies: Map<Address, Val>)`
- `__check_auth(e, signature_payload: Hash<32>, signatures: AuthPayload, auth_contexts: Vec<Context>) -> Result<(), SmartAccountError>`
  delegates to `smart_account::do_check_auth`
- `add_context_rule(e, ContextRuleType::Default, name, valid_until, &signers, &policies)`
- policies are SEPARATE deployed contracts referenced by Address: ed25519
  verifier, threshold (simple/weighted), spending_limit
  (`SpendingLimitAccountParams { spending_limit: i128, period_ledgers: u32 }`).

x402 wire (x402-stellar): payment payload is a base64 Stellar tx containing a
SEP-41 `transfer` invokeHostFunction signed via auth entries
(`ExactStellarPayloadV2 { transaction }`). Facilitator exposes `/verify`,
`/settle`, `/supported`; settles with fee-bump (`areFeesSponsored: true`).
Client uses `@x402/*` packages: `x402Client`, `ExactStellarScheme`,
`createEd25519Signer`, `createPaymentPayload`, `encodePaymentSignatureHeader`,
`getPaymentSettleResponse`.

## NEXT STEPS in WSL (pending tasks 3-6)

1. In WSL, install Rust (rustup, stable, `rustup target add wasm32v1-none`) and
   the stellar CLI (e.g. `cargo install --locked stellar-cli` or the official
   install script).
2. For build speed, copy the contracts into the Linux home (cargo on `/mnt/c` is
   slow): `cp -r /mnt/c/Users/Özgür/Desktop/payroute/contracts-stellar ~/payroute-contracts`
   (or work on a git checkout). Reference repos stay at
   `/mnt/c/Users/Özgür/Desktop/stellar-ref`.
3. `cargo test` (payment_registry tests should pass), then
   `cargo build --target wasm32v1-none --release` for both contracts.
4. `stellar keys generate` + fund via friendbot on testnet.
5. Deploy `payment_registry` to testnet -> real contract ID + tx hash; invoke
   `record_payment` for a real tx hash (first verifiable milestone).
6. Gasless multisig SEP-41 transfer slice: build/deploy the OZ ed25519 verifier
   + threshold + spending-limit policy wasms (from stellar-contracts) + the
   corporate_account, do a fee-sponsored multisig USDC transfer on testnet,
   record it in the registry, capture the real tx hash.

## Key paths

- Project: `/mnt/c/Users/Özgür/Desktop/payroute` (branch `stellar`, NOT committed yet)
- Soroban: `payroute/contracts-stellar`
- Reference: `/mnt/c/Users/Özgür/Desktop/stellar-ref/{x402-stellar, relayer-plugin-x402-facilitator, stellar-contracts}`
- SOW: `payroute/docs/Instawards-SOW-PayRoute.{docx,pdf}`
- Deck: `payroute/presentation.html`
- The OZ stellar-contracts repo has a CLAUDE.md with Soroban conventions; read it.

## Open items

- `contracts-stellar` and `presentation.html` are on branch `stellar`, UNCOMMITTED.
- SOW has `[...]` placeholders the user will fill (name, date, budget).
- Obsidian MCP was not connected this session (Obsidian app closed), so this note
  was written directly to the vault file.
