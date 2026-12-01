# QoreLease — Final Implementation Report

**Project:** QoreLease (Cross-VM AI Capacity Reservation & Verified Settlement)  
**Target Network:** QoreChain Diana Testnet (`qorechain-diana`, EVM chain ID `9800`)  
**Status:** Local implementation, tests, reproducible Wasm build, and Phase 6 UI complete; **live Diana deployment and Cross-VM gates `G0-A` through `G0-E` remain open / unverified on-chain.**

---

## 1. Executive Summary

QoreLease implements a dual-VM procurement and settlement protocol for metered AI / API capacity:

1. **Native CosmWasm Registry (`contracts/qorelease-registry/`)** acts as the canonical provider inventory and QOR collateral authority (`register_provider`, `deposit_bond`, `withdraw_bond`, `publish_slot`, `reserve`, `finalize`, `timeout_reservation`, `release`).
2. **EVM Escrow & Settlement (`contracts/evm/src/QoreLeaseEscrow.sol`)** holds buyer `fUSD` escrow, enforces one-time provider-signed EIP-712 `ProviderOffer` authorizations, dispatches synchronous `0x0901` cross-VM calls, verifies 2-of-2 EIP-712 monitor delivery reports, derives `slaBreached` on-chain, and handles proportional payout/refund or post-grace timeout penalization (`TIMEOUT_GRACE_PERIOD = 1 hour`).
3. **Provider Adapter & Dual-Monitor Runner (`services/provider-adapter/`)** gates workload execution on Native reservation state, runs an invoice extraction workload (70 units in E2E), produces independent EIP-712 monitor signatures, and serves the local Anvil demo + read-only Diana telemetry proxy (`/api/demo`, `/api/diana`).
4. **Web Application (`apps/web/`)** built with React 19, Vite, Tailwind CSS v4, Uibrik components (`GrainGradient`, `StatusBadge`, `SplitBar`, `BarList`, `EventFeed`, `ThemeSwitch`), and Playwright smoke tests.

---

## 2. Independent Engineering Review & Remediation

During the independent senior review of the codebase:
- **Critical JSON Serialization Bug Fixed (`QoreLeaseEscrow.sol`)**: `_reservePayload()` emitted a stray double-quote after `end_time` (`"end_time":1800000000","units":"70"`), which would cause `cosmwasm_std::from_json` to reject every real Cross-VM `reserve` call. Removed the stray quote (`,"units":"`), added a structural guard in `MockNativeTarget.sol`, and added `test_reservePayloadHasValidJsonFormatting()` in `QoreLeaseEscrow.t.sol`.
- **EIP-712 Offer & Payout Binding Verified**: `ProviderOffer` binds `providerId`, `slotId`, `providerPayout`, `pricePerUnit`, `maxUnits`, `termsHash`, `slotTermsHash`, `startTime`, `endTime`, `minSuccessBps`, `maxP95LatencyMs`, `expiration`, and `nonce` to `EIP712Domain(name="QoreLease", version="1", chainId, verifyingContract)`. `_reserveCapacity()` cross-checks `result.providerPayout` returned by Native `WireResponse` v2 (256 bytes / 8 words) against `job.providerPayout`, preventing payout substitution and one-time replay (`consumedOffers`).
- **Collateral & Timeout Protection Verified**: Locked QOR bond cannot be withdrawn via `withdraw_bond`, `release` is restricted to `authorized_escrow`, and `timeout_reservation` slashes `penalty_bps` (snapshotted at reservation time) only after `slot.end_time + 3600s`.

---

## 3. Verified Local Test Results

All local suites passed after the final contract fix (using local mocks/Anvil — **not** live Diana):

| Component | Command | Result |
|---|---|---|
| **Native CosmWasm** | `cargo test --locked --manifest-path contracts/qorelease-registry/Cargo.toml` | **16 passed** (15 unit + 1 `e2e_native`) |
| **EVM Escrow (Foundry)** | `forge test -vv --root contracts/evm` | **34 passed, 0 failed** |
| **Provider Adapter & Telemetry** | `npm test --prefix services/provider-adapter` | **13 passed, 0 failed** |
| **Adapter Workload E2E** | `npm run e2e --prefix services/provider-adapter` | **Passed** (70 extractions, 2 EIP-712 sigs, 868-byte calldata) |
| **Frontend Build** | `npm run build --prefix apps/web` | **Passed** (`tsc -b && vite build`, 0 errors) |
| **Browser Smoke (Playwright)** | `npm run test:smoke --prefix apps/web` | **2 passed** (Chromium, mocked `/api/diana` & `/api/demo`) |

Reproducible Native Wasm artifact (`cosmwasm/optimizer@sha256:b9c92b2900b7ebaab3499203615c1b8589592bc557355ed3432e48851ffde69e`):
- File: `artifacts/contracts/qorelease_registry.wasm`
- Size: **280,841 bytes**
- SHA-256: `d51f1659939935a595b22fe06bc58d86af5c278ec99062bdf8114561fb0b9fe8`

---

## 4. Live Diana Observations & Gate Status (`G0-A`..`G0-E`)

Read-only telemetry (`node scripts/diana-preflight.mjs`, observed at `2026-12-01T04:27:00.270Z`, block `11067558`):
- **Chain**: `qorechain-diana`, EVM chain ID `9800`
- **Cross-VM Bridge**: `enabled = true`, 7 allowlisted targets, 6 CosmWasm target pins, active precompile `0x...0901`
- **Wasm & Circuit Breaker**: `code_upload_access = Nobody`, `instantiate_default_permission = Everybody`, `/cosmwasm.wasm.v1.MsgStoreCode` in `circuit.disabled_list`
- **Proposal #58 (historical staking-probe)**: `PROPOSAL_STATUS_REJECTED` ("proposal did not get enough votes to pass", ended `2026-11-30T13:30:44Z`)

| Gate | Status | Evidence / Blocker |
|---|---|---|
| **G0-A** Staking Query (`AllDelegations`) | **BLOCKED_ON_GOV** | Proposal #58 rejected; no CosmWasm staking query executed on Diana yet. |
| **G0-B** Native `BankMsg::Send` via `0x0901` | **NOT_VERIFIED** | Verified locally in `qorelease-registry`; requires live bridge tx on Diana. |
| **G0-C** Mapped `qor1...` Escrow & PQC Window | **NOT_VERIFIED** | Requires deployed `QoreLeaseEscrow` + `/qorechain/pqc/v1/evm_window/<addr>` check. |
| **G0-D** Cross-VM Atomicity & `Response.data` | **NOT_VERIFIED** | 256-byte v2 layout tested with `MockCrossVMBridge`; needs real `0x0901` capture. |
| **G0-E** Governance Upload, Instantiate & Allowlist | **BLOCKED_ON_GOV** | Reproducible Wasm built (`280,841` B); awaiting governance `MsgStoreCode` + allowlist. |
