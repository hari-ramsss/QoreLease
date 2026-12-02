# AGENTS.md — QoreLease Multi-Agent Engineering & Verification Guide

This repository was developed using a coordinated **multi-agent engineering workflow** across protocol architecture, Cross-VM smart contracts (Solidity + CosmWasm), off-chain provider/monitor services, frontend dApp integration, live testnet operations, and technical documentary production.

## 1. Multi-Agent Roles & Reasoning Workflow
- **Protocol & Cross-VM Architect Agent:** Defines trust boundaries between EVM (`QoreLeaseEscrow.sol`) and Native CosmWasm (`qorelease-registry`), synchronous `0x0901` precompile calls (`CrossVMBridgeService.sol`), and the strict 8 × 32-byte (256-byte) v2 response codec (`CrossVMResponseCodec.sol`).
- **Contract & Adapter Engineer Agents:** Implement and test Solidity contracts (Foundry), CosmWasm registry (`cargo test`), and the TypeScript `services/provider-adapter` workload + 2-of-2 EIP-712 monitor pipeline.
- **Frontend & Live Testnet Debugger Agent:** Builds `apps/web` (`LiveDianaEscrowPanel.tsx`, `ProviderWorkspace.tsx`, `MonitorWorkspace.tsx`, `qorexNative.ts`), diagnoses on-chain reverts via `eth_getTransactionByHash` + `eth_call`, and verifies live `QoreChain Diana (EVM 9800)` execution.
- **Media & Documentary Production Agent:** Produces the 1080p hackathon demo video inside a local-only git-excluded `video-workspace/` using Remotion, synced to ElevenLabs voiceover via `ffmpeg silencedetect`.

## 2. Repository Map & Source of Truth
- **Newest Live Proof:** `docs/evidence/diana-live-e2e-2026-12-02.json` (Diana `9800`, Code ID `870`, Gov Props `#61` & `#67`, live Cross-VM reserve & settlement). Supersedes older 1 Dec pre-deployment prose.
- **Local Overbooking & Workload Proof:** `docs/evidence/local-anvil-offer-run-2026-12-01.json` (Anvil `31337`, 50-unit overbook rejection, 70 invoice extractions, 2 EIP-712 monitor signatures).
- **Reading Guide:** `docs/AGENT_READING_GUIDE.md`, `docs/ARCHITECTURE.md`, `docs/INTERFACES.md`.

## 3. Mandatory Agent Guardrails
1. **Strict Environment Separation:** Never mix `LIVE DIANA · EVM 9800` hashes, amounts, or block numbers with `LOCAL ANVIL · CHAIN 31337` or `LOCAL ADAPTER / E2E` figures.
2. **No Overclaiming:** Do not claim delegated staking (`StakingQuery`) is live-verified, do not claim physical GPU ownership or AI output correctness proofs, and do not present the demo co-verifier as a decentralized production monitoring network.
3. **Secrets & Key Hygiene:** Never read, print, commit, or expose `.env*`, private keys, seed phrases, or mnemonics in logs, UI, or video captures.
4. **Local-Only Video Assets:** Keep `video-workspace/` excluded via `.git/info/exclude` and never commit rendered MP4s or media binaries to the product branch.
