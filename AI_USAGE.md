# AI Usage & Multi-Agent Development (`AI_USAGE.md`)

QoreLease is an **AI-Native** project built with coordinated AI coding agents, reasoning workflows, and generative media tools, grounded by deterministic on-chain verification on **QoreChain Diana (`EVM 9800`)** and local test suites.

---

## 1. AI Tools & Platforms Used

### **Antigravity (Primary Agentic Engineering & Debugging Environment)**
- **Role:** End-to-end multi-step reasoning, codebase refactoring, live testnet debugging, and Remotion video engineering.
- **How it was used:**
  - Refined the `apps/web` Buyer, Provider, and Settlement workspaces (`LiveDianaEscrowPanel.tsx`, `BuyerWorkspace.tsx`, `ProviderWorkspace.tsx`, `MonitorWorkspace.tsx`, `qorexNative.ts`).
  - Diagnosed live Diana `9800` transaction reverts (`InvalidProviderOfferSignature`, `ConflictingReports`) using `eth_getTransactionByHash` + `eth_call` simulation and `RequestCreated` log lookups.
  - Built and rendered the 1080p technical documentary (`QoreLeaseDemo`) inside a git-excluded `video-workspace/` using Remotion, synchronizing all 9 scenes to the exact `ffmpeg silencedetect` pause timestamps of the voiceover.

### **OpenCode (Agentic Coding & Workflow Assistant)**
- **Role:** Parallel code exploration, contract/adapter iteration, and Remotion skill-assisted scene scaffolding.
- **How it was used:**
  - Assisted with repository inspection, structured handoff execution, and Remotion project setup (`video-workspace/`) alongside Remotion Agent Skills.

### **ChatGPT (Architecture Brainstorming & Narrative Framing)**
- **Role:** Early protocol framing, trade-off analysis, and editorial storytelling review.
- **How it was used:**
  - Explored the Cross-VM authority split (Native CosmWasm capacity/bond authority vs. EVM financial escrow/settlement) and refined problem-statement clarity for non-specialist judges.

### **ElevenLabs (Voiceover Synthesis)**
- **Role:** Documentary narration generation for the 2:46 hackathon demo video.
- **How it was used:**
  - Generated the single-narrator technical documentary audio track using **ElevenLabs Text to Speech (`Eleven v4`)** (`Alex Wright` voice) from a custom ~295-word script covering AI infrastructure context, the `0x0901` bridge, live Diana `9800` proof, local Anvil `31337` rollback, and settlement.

### **Remotion & Remotion Agent Skills (`remotion-dev/skills`)**
- **Role:** Programmatic React/TypeScript video composition and rendering.
- **How it was used:**
  - Built reusable deterministic components (`ContinuousCamera`, `PersistentStreamEnvironment`, `FootageSlot`, `CodeCallout`, `EnvironmentBadge`, `KineticTranscript`) and composited live screen recordings from `http://localhost:5173` into a 1920×1080 @ 30fps MP4.

### **GitHub (`hari-ramsss/chronolease`)**
- **Role:** Central version-control and evidence repository.
- **How it was used:**
  - Hosted all Solidity (`contracts/evm/`), CosmWasm (`contracts/qorelease-registry/`), provider-adapter (`services/provider-adapter/`), frontend (`apps/web/`), and verification artifacts (`docs/evidence/diana-live-e2e-2026-12-02.json`, `docs/evidence/local-anvil-offer-run-2026-12-01.json`) referenced by both the multi-agent coding workflow and the demo video.

---

## 2. Human Oversight & Deterministic Verification

AI tools accelerated implementation and presentation, while every core protocol claim was verified deterministically:
- **Live QoreChain Diana (`EVM 9800`):** Governance proposals `#61` (StoreWasm Code ID `870`) and `#67` (bridge allowlist), `acceptOfferCrossVmReserve` (`0xd2501732...1aa738d`), and `settleCrossVmFinalize` (`0x2b789452...1618a63`) recorded in `docs/evidence/diana-live-e2e-2026-12-02.json`, plus live UI-executed orders (`0x4d05c2c4...6fc3fe`).
- **Local Test Suites:** CosmWasm Rust unit tests, EVM Foundry tests, `services/provider-adapter` E2E invoice-extraction & 2-of-2 EIP-712 monitor run (`docs/evidence/local-anvil-offer-run-2026-12-01.json`), and `tsc` / `eslint` / `vite build` checks.
- **Truthfulness Guardrails:** All documentation and video scenes explicitly separate **Live Diana (`9800`)**, **Local Anvil (`31337`)**, **Local Adapter E2E**, and **Illustrative** flows, and keep all `.env*` secrets and private keys out of version control and media assets.
