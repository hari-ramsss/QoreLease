# QoreLease

**A Cross-VM protocol for reserving AI service capacity and settling verified delivery.**

**Capacity reserved on Native. Delivery settled on EVM.**

- **Hackathon Track:** Cross-VM
- **Network:** QoreChain Diana Testnet (`qorechain-diana`, EVM Chain ID `9800`)
- **Project Status:** Live Diana deployment and verified Cross-VM execution evidence (`2 Dec 2026`)
- **License:** MIT

---

## Table of Contents

- [1. The Problem](#1-the-problem)
- [2. What is QoreLease?](#2-what-is-qorelease)
- [3. Why Cross-VM?](#3-why-cross-vm)
- [4. The Product Experience](#4-the-product-experience)
- [5. System Architecture & Diagrams](#5-system-architecture--diagrams)
- [6. Architecture and Engineering](#6-architecture-and-engineering)
- [7. Governance: From Chain Restrictions to a Live Cross-VM Deployment](#7-governance-from-chain-restrictions-to-a-live-cross-vm-deployment)
- [8. Deployed on QoreChain Diana](#8-deployed-on-qorechain-diana)
- [9. Run QoreLease Locally](#9-run-qorelease-locally)
- [10. Testing and Verification](#10-testing-and-verification)
- [11. Security, Trust Assumptions, and Limitations](#11-security-trust-assumptions-and-limitations)
- [12. Future Implications and Roadmap](#12-future-implications-and-roadmap)
- [13. Technology Stack & Repository Structure](#13-technology-stack--repository-structure)

---

## 1. The Problem

AI applications, autonomous agents, and software workflows increasingly depend on metered external APIs: LLM inference endpoints, document-extraction pipelines, embedding APIs, and batch model-serving services. When a buyer needs guaranteed throughput during a specific time window, simple token payment is not enough:

- **Can the provider actually commit the requested capacity?** Paying an API key does not create an enforceable capacity lock on the provider's inventory.
- **Can the same capacity be overcommitted?** Without a shared inventory authority, a provider can accept overlapping commitments across multiple buyers or applications.
- **Are buyer funds protected on failure?** If a slot no longer has enough remaining capacity, buyer funds should not remain stranded in an unfulfilled order.
- **Is delivery verified against agreed terms?** Buyers need deterministic recourse when success rates or p95 latency fall below the agreed service-level agreement (SLA).

Payment alone does not establish a verifiable provider-side capacity commitment. QoreLease addresses this specific procurement, reservation, and SLA-settlement gap for metered API and AI-inference services.

---

## 2. What is QoreLease?

QoreLease is a shared Cross-VM commitment and settlement protocol on QoreChain:

- **Providers** register on Native CosmWasm, deposit liquid `QOR` (`uQOR`) service collateral, and publish time-bounded capacity slots.
- **Buyers** discover listings, select provider-authorized EIP-712 offers, and commit `fUSD` into EVM escrow.
- **The `0x0901` Cross-VM bridge** coordinates EVM escrow locking with Native capacity reservation in the same transaction.
- **The off-chain provider adapter** verifies Native reservation state before dispatching the workload (demonstrated locally via an OpenAI-compatible invoice-extraction API).
- **Authorized monitors** sign EIP-712 delivery reports that drive deterministic payout, refund, or collateral penalty rules.

QoreLease is an API and inference **capacity-commitment and settlement layer** — not a general-purpose GPU marketplace, sealed-bid auction, or cryptographic proof of AI output semantics.

---

## 3. Why Cross-VM?

A capacity mapping, escrow, and settlement contract could all be written in Solidity alone. Moving a mapping from Solidity to CosmWasm does not justify Cross-VM. QoreLease uses both QoreChain runtimes because they hold **distinct canonical authorities** that must agree on each job:

| Responsibility | Runtime | Why It Lives Here |
|---|---|---|
| Provider registration & service profile | **Native / CosmWasm** | Native-lane provider identity (`qor1...`) and post-quantum (`ML-DSA-87`) operational flow |
| Capacity slots & reservation accounting | **Native / CosmWasm** | Shared canonical provider inventory consumed by EVM procurement contracts and Native clients |
| Liquid `QOR` (`uQOR`) service bond | **Native / CosmWasm** | Native token custody (`BankMsg::Send`) for bond locking, release, and breach/timeout penalties |
| `fUSD` buyer escrow & financial math | **EVM / Solidity** | ERC-20 `fUSD` custody, EIP-712 offer verification, and payout/refund arithmetic |
| `2-of-2` monitor evidence & SLA settlement | **EVM / Solidity** | EIP-712 `DeliveryReport` verification and settlement state machine |
| Atomic coordination | **EVM → Native `0x0901` Bridge** | Synchronous `executeCrossVMCall` (`targetVM = 1`) ensures a rejected Native reservation reverts EVM escrow, and later finalization updates both VMs together |

**Why not EVM alone?** Provider-side inventory, Native `QOR` service bonds, and Native-lane operations belong on QoreChain Native so capacity is canonical across Native and EVM consumers.  
**Why not Native alone?** Buyer-facing `fUSD` ERC-20 escrow, EIP-712 typed-data offer/delivery verification, and EVM wallet UX live on Solidity.  
**Why Cross-VM?** Neither runtime duplicates the other: `0x0901` synchronizes money on EVM with capacity and collateral on Native.

---

## 4. The Product Experience

QoreLease connects three primary actors (plus a protocol administrator for initial configuration and monitor authorization):

1. **Provider** — registers on Native CosmWasm via QoreX, deposits liquid `QOR` collateral, publishes bounded capacity slots, and signs EIP-712 `ProviderOffer` quotes.
2. **Buyer** — browses available offers in the marketplace, configures units and SLA thresholds, approves `fUSD`, creates a request, and triggers `acceptOffer` (which locks `fUSD` and reserves Native capacity via `0x0901`).
3. **Monitor** — observes workload execution off-chain and signs EIP-712 `DeliveryReport`s used to settle or refund escrow.

### User Flow 1: Provider Onboarding

1. Provider connects a QoreChain Native wallet (`QoreX`, `ML-DSA-87`).
2. Provider registers a `provider_id`, endpoint manifest hash, and explicit EVM payout address (`0x...`).
3. Provider satisfies the configured admission check (`min_stake_uqor`) — note that **delegated network staking** (`StakingQuery`) is distinct from the **application-level liquid `uQOR` service bond** deposited into the registry contract.
4. Provider deposits liquid `uQOR` bond (`deposit_bond`) and publishes a time-bounded capacity slot (`publish_slot`).
5. Provider signs an EIP-712 `ProviderOffer` binding price, max units, terms hashes, time window, SLA thresholds, expiry, and nonce.

```mermaid
flowchart LR
    P["Provider (QoreX Native)"] -->|"1. register_provider"| REG["Native Registry (qorelease-registry)"]
    P -->|"2. deposit_bond (uQOR)"| REG
    P -->|"3. publish_slot (units, window, terms)"| REG
    P -->|"4. Sign EIP-712 ProviderOffer"| MKT["Marketplace / Buyer UI"]
```

### User Flow 2: Buyer Procurement & Reservation

1. Buyer opens the **Buyer** workspace, compares slot capacity, price (`fUSD/unit`), and SLA limits.
2. Buyer selects a provider listing with a signed EIP-712 quote and enters requested units.
3. Buyer approves `fUSD` allowance for `QoreLeaseEscrow`.
4. Buyer calls `createRequest(...)` (immutable terms) and `acceptOffer(jobId)`.
5. `QoreLeaseEscrow` marks the offer consumed, transfers `fUSD` into escrow, and calls `0x0901` (`targetVM = 1`) to reserve units on Native CosmWasm.
6. `CrossVMResponseCodec` validates the 256-byte v2 Native response; only if all checks pass does the job enter `Reserved`. If Native rejects (e.g., insufficient capacity), the entire EVM transaction reverts and buyer `fUSD` stays untouched.

```mermaid
sequenceDiagram
    autonumber
    actor Buyer
    participant Escrow as QoreLeaseEscrow (EVM)
    participant fUSD as fUSD ERC-20
    participant Bridge as 0x0901 Bridge
    participant Native as qorelease-registry (CosmWasm)

    Buyer->>Escrow: createRequest(req, offer, sig)
    Escrow-->>Buyer: jobId (Created)
    Buyer->>Escrow: acceptOffer(jobId)
    Note over Escrow,Native: Synchronous Cross-VM Transaction
    Escrow->>fUSD: transferFrom(buyer, escrow, totalEscrow)
    Escrow->>Bridge: executeCrossVMCall(1, nativeAddr, reserve_capacity)
    Bridge->>Native: reserve_capacity(jobId, units, termsHash)
    alt Capacity Available & Bond Sufficient
        Native-->>Bridge: 256-byte v2 response (OP_RESERVE)
        Bridge-->>Escrow: raw bytes
        Escrow->>Escrow: CrossVMResponseCodec.decodeOperation(OP_RESERVE)
        Escrow-->>Buyer: State = Reserved
    else Insufficient Capacity / Bridge Failure
        Native-->>Bridge: Revert (InsufficientCapacity)
        Bridge-->>Escrow: Revert
        Escrow-->>Buyer: Full EVM tx revert (fUSD untouched)
    end
```

### User Flow 3: Provider Execution & Evidence

1. Before running any workload, `ProviderAdapter` queries Native state for the reservation (`job_id`, `terms_hash`, `slot_id`, time window, and `units`).
2. Only if the reservation is `Active` and valid does the adapter dispatch requests to the OpenAI-compatible workload endpoint (demonstrated locally with invoice extraction).
3. Execution counts (`attemptedUnits`, `deliveredUnits`, `p95LatencyMs`, `resultsHash`) are recorded.
4. Two authorized monitor addresses independently observe/verify the run and sign identical EIP-712 `DeliveryReport` structs (`jobId`, `termsHash`, `observedFrom`, `observedTo`, `attemptedUnits`, `deliveredUnits`, `p95LatencyMs`, `resultsHash`).

### User Flow 4: Settlement, Refund, and Timeout

- **Settlement:** `submitEvidence` verifies two distinct authorized monitors (`monitorA != monitorB`), matching `jobId`/`termsHash`/`attemptedUnits`/`deliveredUnits`/`resultsHash`, valid observation window, and SLA compliance (`deliveredUnits * 10_000 >= minSuccessBps * units` and `p95LatencyMs <= maxP95LatencyMs`). `settle(jobId)` then invokes Native `finalize` via `0x0901`, unlocks/penalizes the provider's `uQOR` bond, pays earned `fUSD` to `providerPayout`, and refunds any unused `fUSD` to the buyer.
- **Pre-Execution Cancellation:** Before service `startTime`, the buyer can call `cancelBeforeStart(jobId)` (`Funded` or `Reserved`), releasing Native capacity/bond without penalty and refunding `fUSD` (`State = Refunded`).
- **Post-End Timeout:** If no evidence is accepted by `endTime + 1 hour` grace, anyone can trigger `timeout(jobId)`, invoking Native timeout penalty and refunding buyer principal (`State = TimedOut`).

---

## 5. System Architecture & Diagrams

### Diagram A: System Architecture

```mermaid
flowchart LR
    subgraph OffChain["Off-Chain Actors & Services"]
        BUI["Buyer Browser (MetaMask / QoreX EVM)"]
        PUI["Provider Browser (QoreX PQC Native)"]
        ADP["Provider Adapter (services/provider-adapter)"]
        API["Workload API (Invoice Extraction)"]
        MON["Monitors A & B (EIP-712 Signers)"]
    end

    subgraph EVM["QoreChain EVM (Chain ID 9800)"]
        ESC["QoreLeaseEscrow.sol"]
        FUSD["fUSD ERC-20"]
        CODEC["CrossVMResponseCodec.sol"]
    end

    subgraph Bridge["Synchronous Precompile"]
        BRG["0x0000...0901 (executeCrossVMCall)"]
    end

    subgraph Native["QoreChain Native (CosmWasm)"]
        REG["qorelease-registry (Code ID 870)"]
        BOND["Liquid uQOR Service Bond"]
    end

    PUI -->|"register, bond, publish_slot"| REG
    BUI -->|"approve, createRequest, acceptOffer"| ESC
    ESC <-->|"fUSD custody & payout"| FUSD
    ESC -->|"callNative(targetVM=1)"| BRG
    BRG -->|"reserve / finalize / release / timeout"| REG
    REG -->|"256-byte v2 wire"| CODEC
    CODEC --> ESC
    REG <--> BOND
    ADP -->|"Check reservation"| REG
    ADP -->|"Dispatch work"| API
    MON -->|"Observe & sign DeliveryReport"| ESC
```

### Diagram B: Provider Onboarding & Workload Execution

```mermaid
flowchart LR
    P["Provider"] -->|"QoreX Native Tx"| REG["Native Registry"]
    REG -->|"Slot + Bond State"| ADP["ProviderAdapter"]
    ADP -->|"1. Verify Active Reservation"| REG
    ADP -->|"2. Dispatch Units"| W["OpenAI-Compatible API"]
    W -->|"3. Extraction Results & Latency"| M["Monitor Observation (EIP-712)"]
```

### Diagram C: Settlement Lifecycle

```mermaid
sequenceDiagram
    autonumber
    participant Adapter as Provider Adapter
    participant Mon as Monitors A & B
    participant Escrow as QoreLeaseEscrow (EVM)
    participant Bridge as 0x0901 Bridge
    participant Native as qorelease-registry (Native)

    Adapter-->>Mon: Workload metrics + resultsHash
    Mon->>Escrow: submitEvidence([reportA, reportB], [sigA, sigB])
    Escrow->>Escrow: Verify distinct monitors, matching fields, SLA
    Escrow->>Bridge: finalize(jobId, deliveredUnits, slaBreached)
    Bridge->>Native: Execute finalize (consume units, unlock/slash bond)
    Native-->>Bridge: 256-byte v2 response (OP_FINALIZE)
    Bridge-->>Escrow: Validated NativeResult
    Escrow->>Escrow: Pay fUSD to providerPayout & refund unused to buyer
```

### Diagram D: State Machines (EVM Job & Native Reservation)

```mermaid
stateDiagram-v2
    [*] --> None
    None --> Created: createRequest
    Created --> Funded: fUSD transferred
    Funded --> Reserved: 0x0901 reserve + v2 codec valid
    Funded --> Refunded: cancelBeforeStart
    Reserved --> Refunded: cancelBeforeStart + 0x0901 release
    Reserved --> Settled: submitEvidence + settle + 0x0901 finalize
    Reserved --> TimedOut: endTime + 1h grace + 0x0901 timeout
```

```mermaid
stateDiagram-v2
    [*] --> Active: reserve (from authorized escrow)
    Active --> Finalized: finalize (units consumed, bond unlocked or penalized)
    Active --> Released: release (pre-start cancel, full bond unlocked)
    Active --> TimedOut: timeout (after endTime + 1h grace, penalty applied)
```

### Diagram E: Runtime Responsibility Split

```mermaid
flowchart TB
    subgraph EVM_State["EVM State (Solidity)"]
        E1["Job lifecycle & buyer escrow balances"]
        E2["Consumed ProviderOffer nonces"]
        E3["2-of-2 DeliveryReport hashes & SLA breach flag"]
    end
    subgraph Native_State["Native State (CosmWasm)"]
        N1["Registered providers & payout addresses"]
        N2["Time-bounded slots (total / reserved / consumed)"]
        N3["Liquid uQOR bond (available / locked)"]
    end
    subgraph OffChain_State["Off-Chain Execution"]
        O1["Invoice extraction / inference HTTP workload"]
        O2["Latency & success-rate measurement"]
    end
    EVM_State <-->|"0x0901 Synchronous Bridge"| Native_State
    Native_State -->|"Read-only reservation gate"| OffChain_State
```

---

## 6. Architecture and Engineering

### 1. Native CosmWasm Registry (`contracts/qorelease-registry/`)
Written in Rust (`cosmwasm-std 1.5.11`, `cw-storage-plus 1.2.0`), the Native registry is authoritative for:
- **Provider Registration:** `register_provider` stores `provider_id`, `owner` (`qor1...`), `evm_payout_address`, and `endpoint_manifest_hash`. Duplicate IDs or owners are rejected.
- **Staking-Admission Helper:** `has_minimum_stake` queries `StakingQuery::AllDelegations` in an isolated helper (`lib.rs`); note that live Diana runtime availability of `AllDelegations` remains unverified (see [Governance](#7-governance-from-chain-restrictions-to-a-live-cross-vm-deployment)).
- **Liquid `uQOR` Service Bond:** `deposit_bond` and `withdraw_bond` manage `available_uqor` and `locked_uqor`. Locked bond cannot be withdrawn.
- **Capacity Slots & Reservations:** `publish_slot` enforces non-overlapping chronological slots and checked arithmetic (`total_units >= reserved_units + consumed_units`). Only `authorized_escrow` (the EVM escrow's mapped `qor1...` identity) can invoke `reserve`, `finalize`, `release`, and `timeout`.

### 2. EVM Escrow & Settlement (`contracts/evm/`)
Written in Solidity `^0.8.24`:
- `QoreLeaseEscrow.sol`: Manages `createRequest`, `acceptOffer`, `submitEvidence`, `settle`, `settleWithEvidence`, `cancelBeforeStart`, and `timeout`.
- **EIP-712 `ProviderOffer`:** Binds `providerId`, `slotId`, `providerPayout`, `pricePerUnit`, `maxUnits`, `termsHash`, `slotTermsHash`, `startTime`, `endTime`, `minSuccessBps`, `maxP95LatencyMs`, `expiration`, and `nonce` to `chainId` and `verifyingContract`. Replay-protected via `consumedOffers`.
- **EIP-712 `DeliveryReport`:** Requires two distinct authorized monitors (`authorizedMonitor[m] == true`, `monitorA != monitorB`) signing matching `jobId`, `termsHash`, `attemptedUnits`, `deliveredUnits`, and `resultsHash`.

### 3. Cross-VM Bridge & Strict 256-Byte Response Codec
`CrossVMBridgeService.sol` invokes `0x0000000000000000000000000000000000000901` (`executeCrossVMCall`) with `TARGET_VM_NATIVE = 1`, zero ETH value, the target `qor1...` address, and a UTF-8 JSON execute payload. It fails closed on `!ok` (`BridgeCallFailed`) or empty return data (`EmptyBridgeResponse`).

`CrossVMResponseCodec.sol` enforces a strict **8 × 32-byte (256-byte) v2 response** layout before EVM commits any state:

| Word | Field | Type | Meaning |
|---:|---|---|---|
| 0 | `version` | `uint8` | Wire format version (`2`) |
| 1 | `operation` | `uint8` | `1=RESERVE`, `2=FINALIZE`, `3=RELEASE`, `4=TIMEOUT` |
| 2 | `jobId` | `bytes32` | Must match EVM `jobId` |
| 3 | `termsHash` | `bytes32` | Must match EVM `termsHash` |
| 4 | `reservedUnits` | `uint256` | Units reserved/checked on Native |
| 5 | `deliveredUnits` | `uint256` | Delivered units finalized on Native |
| 6 | `availableUnits` | `uint256` | Remaining available units in slot |
| 7 | `providerPayout` | `address` | Must match EVM `job.providerPayout` |

### 4. Provider Adapter (`services/provider-adapter/`)
Node.js/TypeScript service (`viem`) that gates workload execution on Native reservation queries (`ProviderAdapter`), dispatches requests to an OpenAI-compatible `/v1/chat/completions` invoice-extraction server (`HttpWorkloadClient`), measures latency/failures, and produces EIP-712 `DeliveryReport` signatures (`monitor.ts`, `e2e.ts`). Workload execution runs off-chain, never inside contracts.

### 5. Frontend (`apps/web/`)
Built with **React 19, TypeScript, Vite 6, Tailwind CSS 4, viem, and Motion**:
- **Overview:** Architecture visual (`CrossVMStage.tsx`, explanatory animation) and network telemetry.
- **Buyer (`BuyerWorkspace.tsx` + `LiveDianaEscrowPanel.tsx`):** Marketplace listing selection, order configuration, `fUSD` approval, `createRequest`, and `acceptOffer` Cross-VM execution on Diana `9800` (with a `Go to Settlement →` handoff once reserved).
- **Provider (`ProviderWorkspace.tsx`):** Native QoreX (`ML-DSA-87`) registration, `uQOR` bond deposit, slot publishing, and EIP-712 quote signing. *(Note: Local-fixture fallback states are separated from live Diana actions.)*
- **Settlement (`MonitorWorkspace.tsx`):** Reads on-chain orders and `RequestCreated` event logs to submit 2-of-2 EIP-712 `DeliveryReport`s and trigger `settle`. *(Note: Includes a deterministic test co-verifier identity for the demo flow; see [Security & Limitations](#11-security-trust-assumptions-and-limitations).)*

---

## 7. Governance: From Chain Restrictions to a Live Cross-VM Deployment

Deploying QoreLease on QoreChain Diana required navigating network-level governance controls — the contracts were ready locally, but Diana's permissions gated what could be uploaded and called over `0x0901`.

### 1. Original Network Blockers (Resolved)
As recorded in [`docs/evidence/proposal-a-live-state.json`](docs/evidence/proposal-a-live-state.json):
- `/cosmwasm.wasm.v1.MsgStoreCode` was in Cosmos circuit-breaker `disabled_list`.
- CosmWasm `code_upload_access` was restricted to `Nobody`.
- The `0x0901` Cross-VM bridge enforces an allowlist (`bridge_allowed_targets` / `bridge_target_pins`).

### 2. Diana Governance Parameters
Confirmed in `docs/evidence/proposal-a-live-state.json`:
- **Minimum proposal deposit:** `10,000,000 uqor` (`10 QOR`)
- **Voting period:** `14,400s` (`4 hours`)
- **Quorum:** `0.334` (`33.4%`)
- **Pass threshold:** `0.5` (`50%`)

### 3. Chronological Proposal History

| Proposal | Purpose | Outcome | Significance |
|---|---|---|---|
| **#58** — `Diana: store QoreLease staking feasibility probe` | Separate staking-probe upload to test `StakingQuery::AllDelegations` | `PROPOSAL_STATUS_REJECTED` (`0` votes; insufficient quorum) | Recorded in [`proposal-a-diana-final-58.json`](docs/evidence/proposal-a-diana-final-58.json). A single `100 QOR` operator wallet could not satisfy network-wide `33.4%` quorum; this reflects governance quorum, not proof that `AllDelegations` fails or succeeds at runtime. |
| **#61** — StoreWasm | Governance approval to store the `qorelease-registry` CosmWasm bytecode | `PROPOSAL_STATUS_PASSED` | Stored product Wasm on Diana as **Code ID `870`** (SHA-256 `D51F1659939935A595B22FE06BC58D86AF5C278EC99062BDF8114561FB0B9FE8`). |
| **#67** — Contract Allowlist | Governance approval to allowlist and pin the instantiated Native registry on `0x0901` | `PROPOSAL_STATUS_PASSED` | Pinned `cosmwasm:qor15y6jsaha7ehetf2fwr8fvgxpa98w2a3m0q4rva09tfrtqlk33ffq8csaaz` to Code ID `870` (`history_len: "1"`). |

### 4. Governance-to-Execution Lifecycle

```mermaid
flowchart LR
    B["Initial Diana Restrictions (MsgStoreCode disabled, upload = Nobody)"] --> P58["Prop #58: Staking Probe (Rejected: 0 votes / <33.4% quorum)"]
    B --> P61["Prop #61: StoreWasm (PASSED -> Code ID 870)"]
    P61 --> INST["Instantiate Native Registry (qor15y6j...csaaz)"]
    INST --> P67["Prop #67: 0x0901 Allowlist Pin (PASSED)"]
    P67 --> EVM["Deploy & Configure QoreLeaseEscrow (0x78d8...6938)"]
    EVM --> LIVE["Live Cross-VM Reserve (0xd250...738d) & Finalize (0x2b78...8a63)"]
```

*Precision note:* Governance approval enabled storage and allowlisting; it is distinct from contract execution. Live `reserve` and `finalize` transactions prove the happy-path Cross-VM execution, not every possible failure branch or `StakingQuery::AllDelegations` runtime support.

---

## 8. Deployed on QoreChain Diana

All live values below come directly from [`docs/evidence/diana-live-e2e-2026-12-02.json`](docs/evidence/diana-live-e2e-2026-12-02.json) (verified `2026-12-02T06:41:46Z`).

| Item | Verified Live Diana Value |
|---|---|
| **Network / EVM Chain ID** | `qorechain-diana` · `9800` |
| **Native Code ID / SHA-256** | `870` · `D51F1659939935A595B22FE06BC58D86AF5C278EC99062BDF8114561FB0B9FE8` |
| **Native Registry** | `qor15y6jsaha7ehetf2fwr8fvgxpa98w2a3m0q4rva09tfrtqlk33ffq8csaaz` |
| **EVM Escrow (`QoreLeaseEscrow`)** | `0x78d87D3818226f37892F0AEa3fd8F871DE796938` |
| **Escrow Native Identity** | `qor10rv86wqcyfhn0zf0pt4rlk8cw808j6fcasrrl5` |
| **fUSD Token** | `0x97143B771D34ddb9130b807b135Ae675A5a963CA` |
| **Cross-VM Bridge** | `0x0000000000000000000000000000000000000901` |
| **Gov Props** | `#61` (`StoreWasm` PASSED) · `#67` (`Allowlist` PASSED, pinned to Code `870`) |
| **Deploy Escrow (EVM)** | `0x2750e7a137c167b8e71f39d8e7ffbcbf870c66d0dce4061ccc62d8f463350322` |
| **Set Escrow Native Identity** | `0x2e567d8ed3919c9f8d6e428e947af8cddafb499c7d181e2a81e8bbf68e7a7474` |
| **Authorize Escrow on Native** | `FB408B338D891265529F9694B3E3289477886C415D4B1F80360951F5D791E9A3` |
| **Register Provider / Deposit Bond / Publish Slot** | `592B6EB6...15842D` · `E98E90BA...33F8F3` · `D20CCCF3...B41444` |
| **Create Request (EVM)** | `0x19e58447607d6cdc54e560f6c708988385c85c8aa987c755fa2a273910f1738d` |
| **`acceptOfferCrossVmReserve`** | `0xd2501732fec54c5e307f15a0db864cda3802cd31de8db0eeb7eb2ac951aa738d` |
| **`settleCrossVmFinalize`** | `0x2b78945221f0535bcc78eff3453d36d31ee23561ec8aa394aa512d30e1618a63` |
| **Settlement Block / Gas Used** | Block `11132157` · `752156` gas |
| **Order ID** | `0x8e424c908fbdfad0499689032f48c3922306761e9ccdede8ae50bf1d561a1399` |
| **Final Live State** | **`70` units consumed · `30` remaining · `23.80 fUSD` paid · `10,000,000 uQOR` available / `0 uQOR` locked** |

---

## 9. Run QoreLease Locally

### Prerequisites
- **Node.js:** `>= 22.6.0` (tested on `v22+` / `v24.22.0`)
- **Rust & Cargo:** stable toolchain with `wasm32-unknown-unknown` (Docker required only for reproducible `cosmwasm/optimizer` Wasm builds)
- **Foundry (`forge`, `anvil`):** `1.5.1-stable` (`solc 0.8.24`, `forge-std v1.9.6`)
- **Linux / WSL** for shell scripts (`scripts/local-e2e.sh`)

### Commands by Component

```sh
# 1. Native CosmWasm Registry Tests
cargo test --locked --manifest-path contracts/qorelease-registry/Cargo.toml

# 2. EVM Foundry Tests (install forge-std v1.9.6 first on fresh clone)
git clone --depth 1 --branch v1.9.6 https://github.com/foundry-rs/forge-std.git contracts/evm/lib/forge-std
forge test --root contracts/evm -vv

# 3. Provider Adapter Tests & E2E Invoice Workload
npm ci --prefix services/provider-adapter
npm test --prefix services/provider-adapter
npm run e2e --prefix services/provider-adapter

# 4. Frontend App & Playwright Smoke Tests
npm ci --prefix apps/web
npm run dev --prefix apps/web      # http://localhost:5173
npm run build --prefix apps/web    # tsc -b && vite build
npm run test:smoke --prefix apps/web
```

### Local Judging Demo (`docs/DEMO.md`)
```sh
npm run demo --prefix services/provider-adapter
```
Open **`http://127.0.0.1:4173`** (or pass `-- 4174` if port `4173` is busy). Click **Run local demo** to step through the `100`-unit slot, `70`-unit reservation, `50`-unit overbook revert, `70`-invoice extraction, `2-of-2` signatures, and settlement. Press `Ctrl+C` in the terminal to stop.

### Environment Configuration (`.env.diana.example`)
Copy `.env.diana.example` to `.env.diana` (gitignored) only if broadcasting live testnet operations:
- Network endpoints: `QORE_CHAIN_ID`, `QORE_REST_URL`, `QORE_EVM_RPC_URL`, `EVM_CHAIN_ID`, `BRIDGE_ADDRESS`.
- Operator keys (`EVM_PRIVATE_KEY`, `NATIVE_OPERATOR_ADDR`) must stay local-only and never be committed. Live broadcasts require explicit operator approval and an open QoreX PQC EVM window.

---

## 10. Testing and Verification

| Suite / Proof | Command / Source | Confirmed Result | Environment | Scope |
|---|---|---|---|---|
| **Native CosmWasm** | `cargo test --locked --manifest-path contracts/qorelease-registry/Cargo.toml` | `16` passed (1 Dec baseline) | Local Rust (`MockQuerier`) | Local only |
| **EVM Foundry** | `forge test --root contracts/evm -vv` | `34` passed, `0` failed (1 Dec baseline) | Local Foundry (`solc 0.8.24`) | Local mock bridge |
| **Anvil Overbook & Rollback** | `docs/evidence/local-anvil-offer-run-2026-12-01.json` | `50`-unit overbook reverted (`0xe56045c5...`), `1000 → 1000` balance, `allowanceUnchanged: true`, `forcedRollback: true` | Local Anvil (`chainId: 31337`) | Local only |
| **Provider Adapter & E2E** | `npm test` & `npm run e2e --prefix services/provider-adapter` | `13` tests passed; `70` invoice extractions (`0` failed, `5.01 ms` p95), 2 EIP-712 monitor signatures | Local Node.js + In-Memory Native | Local only |
| **Frontend Build & Smoke** | `npm run build` & `npm run test:smoke --prefix apps/web` | `tsc -b && vite build` passed (`0` errors); `2` Playwright smoke tests passed (1 Dec baseline) | Local Vite / Chromium | Local UI |
| **Live Diana Cross-VM E2E** | `docs/evidence/diana-live-e2e-2026-12-02.json` | Gov `#61` & `#67` passed, Code ID `870`, live `acceptOfferCrossVmReserve` & `settleCrossVmFinalize`, Block `11132157`, `23.80 fUSD` paid, `0 uQOR` locked | `qorechain-diana` (`EVM 9800`) | **Live Testnet** |

---

## 11. Security, Trust Assumptions, and Limitations

- **Declared Capacity ≠ Physical GPU Proof:** Native slot registration enforces on-chain capacity accounting and bond collateral; it does not cryptographically prove physical GPU hardware ownership.
- **SLA Metrics ≠ Semantic Correctness:** Monitor reports attest to unit counts, HTTP success rate, `p95LatencyMs`, and `resultsHash` — not whether an AI model's response is factually correct.
- **Monitor Trust & Quorum Model:** The current escrow trusts `2-of-2` distinct authorized monitor addresses. Two colluding monitors could sign false reports, and monitor unavailability beyond `endTime + 1 hour` routes to timeout resolution. In `apps/web` (`MonitorWorkspace.tsx`), the second co-verifier is a deterministic demo identity, not an independent production monitor network.
- **Staking Query Status:** `StakingQuery::AllDelegations` is isolated in `contracts/qorelease-registry/src/lib.rs` and tested via `MockQuerier`; live Diana runtime delegation-query semantics were not proven (Proposal `#58` was rejected for quorum).
- **Identity Mapping & Admin Assumptions:** The Native registry explicitly trusts `authorized_escrow` (`qor10rv86wqcyfhn0zf0pt4rlk8cw808j6fcasrrl5`) and admin/governance parameters. Testnet `fUSD` (`0x9714...63CA`) is a test ERC-20, not a production stablecoin.

---

## 12. Future Implications and Roadmap

All items below are **future engineering directions**, not currently implemented features:

- **Agent-Driven Procurement:** Autonomous buyer agents discovering providers, comparing EIP-712 quotes against latency/price constraints, and preparing `createRequest` payloads while contracts enforce settlement. *(Requires off-chain discovery indexing and agent wallet policy guardrails.)*
- **Shared Multi-Provider Marketplace & Routing:** Expanding beyond single-slot demo listings to multi-provider capacity discovery and failover routing. *(Requires standardized service-type schemas and reputation indexing.)*
- **Additional Measurable Service Classes:** Supporting LLM token-throughput, embedding batches, and deterministic verification tasks using the existing `termsHash` / `slotTermsHash` / `minSuccessBps` / `maxP95LatencyMs` primitives.
- **Decentralized Monitor Network & Dispute Windows:** Replacing the demo `2-of-2` authorized quorum with staked independent monitor operators, challenge windows, and slashing for conflicting or withheld reports.

---

## 13. Technology Stack & Repository Structure

- **Smart Contracts:** Solidity `0.8.24` (Foundry), Rust / CosmWasm `1.5.11` (`cosmwasm-std`, `cw-storage-plus`)
- **Services:** Node.js `>= 22.6`, TypeScript, `viem`
- **Frontend:** React `19`, TypeScript, Vite `6`, Tailwind CSS `4`, `viem`, Motion, Playwright

```text
.
├── apps/web/                     # React/Vite dApp (Overview, Buyer, Provider, Settlement)
├── contracts/
│   ├── evm/                      # QoreLeaseEscrow, CrossVMBridgeService, CrossVMResponseCodec
│   ├── qorelease-registry/       # Native CosmWasm registry (Code ID 870)
│   └── staking-probe/            # Preserved Prop #58 feasibility probe artifact
├── docs/
│   ├── evidence/                 # Diana 9800 (2 Dec) & Anvil 31337 (1 Dec) JSON proofs
│   ├── decisions/                # ADR-0001..0008
│   └── ARCHITECTURE.md, INTERFACES.md, STATE_MACHINES.md, TEST_PLAN.md, DEMO.md
├── scripts/                      # Local E2E & Diana operational scripts
├── services/provider-adapter/    # Reservation-gated workload adapter & 2-of-2 monitor E2E
├── AGENTS.md                     # Multi-agent engineering & verification guide
├── AI_USAGE.md                   # AI-Native tools & verification disclosure
└── SOURCES.md                    # Technical source index
```

---

## Acknowledgements & License

Built on **QoreChain** (`qorechain-diana`, EVM `9800` + Native CosmWasm). Released under the **MIT License**.
