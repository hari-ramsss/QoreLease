# QoreLease repository guide

## Product and current baseline

QoreLease is a Cross-VM hackathon project for booking API or AI-inference capacity and settling payment against measured delivery. The first workload is document extraction or structured inference. The target is QoreChain’s Diana testnet (`qorechain-diana`, expected EVM chain ID `9800`). Confirm chain settings before live work.

The README’s newer **Phase 1 local implementation** covers the core protocol design, Native registry, EVM escrow and bridge wrapper, and the mock-backed portion of the provider adapter. In the historical roadmap in README §14, that corresponds to Phases 1–3 and part of Phase 5. Phase 0 produced a reproducible staking probe and an unsigned Proposal A review bundle. Diana feasibility and deployment, signed monitor evidence, and the UI remain open in the recorded baseline. Check the latest code and evidence before updating these statuses.

## Where to work

| Path | Responsibility |
| --- | --- |
| `contracts/qorelease-registry/` | Rust/CosmWasm provider registration and staking eligibility, QOR service bonds, capacity slots, and reservations. |
| `contracts/evm/` | Solidity buyer fUSD escrow, EVM-to-Native bridge calls, evidence submission, settlement, and refunds. |
| `services/provider-adapter/` | TypeScript reservation checks, off-chain workload execution, and local delivery reports. The current Native client and monitor attestations are local fixtures. |
| `contracts/staking-probe/`, `artifacts/contracts/`, `artifacts/proposals/` | Phase 0 feasibility source, verified build artifacts, and unsigned governance review bundle. Preserve these and their historical evidence when working on product code. |
| `docs/uiux/` | Design handoff for buyer and provider flows. Competitive provider offers are the planned product language. A marketplace offer service and an on-chain auction are outside the current implementation. |

Start with [README.md](README.md) §§0, 4, 14, and 19 and [SOURCES.md](SOURCES.md). For implementation work, use [architecture](docs/ARCHITECTURE.md), [interfaces](docs/INTERFACES.md), [state machines](docs/STATE_MACHINES.md), the [test plan](docs/TEST_PLAN.md), and [decision records](docs/decisions/). For Diana work, read the [feasibility record](docs/FEASIBILITY_SPIKES.md) and [deployment runbook](docs/DEPLOYMENT_RUNBOOK.md). Use official QoreChain docs and fresh network parameters for live configuration.

## Local verification

Run these from the repository root. Establish the relevant baseline before changing contract logic.

```sh
(cd contracts/qorelease-registry && cargo test --locked)
(cd contracts/evm && forge test)
(cd services/provider-adapter && npm test)
(cd services/provider-adapter && npm run e2e)
```

Foundry uses Solidity `0.8.24` and the tests require `forge-std` pinned to `v1.9.6` (`3b20d60d14b343ee4f908cb8079495c07f5e8981`). The adapter expects Node `>=22.6` and the HTTP demo needs permission to bind localhost. The combined runners in `scripts/` and the Foundry runner in `docs/evidence/` contain checkout-specific Windows/WSL paths. Use the per-component commands on other checkouts.

The [committed baseline](docs/TEST_PLAN.md) records 12 Rust, 13 Foundry, and 7 adapter tests passing, plus a [combined local demo](docs/evidence/local-e2e.log). The demo runs separate Rust, Solidity, and adapter stages with mocked staking, bridge, token, or workload behavior. Report fresh results separately from recorded results and distinguish local evidence from Diana evidence.

## Next milestones

1. **Phases 0 and 4 — prove Diana feasibility and deploy.** Start with the existing staking probe and coordinate the necessary governance access. Use the gate criteria below before deploying the product. Build a reproducible optimized registry Wasm and checksum, verify its deployment and bridge access, and run booking and rollback cases against real contracts.
2. **Phase 5 — connect real service delivery.** Query the live Native reservation from the adapter and run one real API workload. Add signed evidence from two independent monitors, verify it in settlement, and test missing or conflicting reports and failed service terms.
3. **Phase 6 — build the judging demo.** Use the UI design pack for a minimal buyer and provider flow with evidence and receipts. Show a successful booking and payout, a rejected overbooking, and a forced rollback. The reference scenario starts with 100 units, books 70, then rejects a second request for 50 without retaining the second buyer’s funds.

| Diana gate | Evidence required |
| --- | --- |
| G0-A · Staking | Test `AllDelegations` on Diana, including bonded versus unbonding amounts and behavior during bridge execution. |
| G0-B · Native bank effects | Verify Native balance changes initiated through the bridge and their rollback. |
| G0-C · Authorization | Verify the actual escrow’s mapped `qor1…` caller identity and the EVM authorization window. |
| G0-D · Atomicity | Capture real bridge response encoding. Prove Native rejection rolls back the EVM payment hold and a later EVM revert rolls back Native state. Cover the response cases in the feasibility record. |
| G0-E · Governance | Verify the upload and instantiation path, target allowlist, and code pin. Proposal A is an unsigned probe-only review bundle. The runbook records the outstanding gas simulation and fee review. |

## Implementation and evidence rules

- Keep Native authoritative for capacity, reservations, and service bonds, and EVM authoritative for fUSD escrow and settlement. Off-chain services may cache state and perform work. Delegated stake determines eligibility, while the separate QOR service bond is collateral for jobs.
- Keep the staking query isolated and fail closed on errors. Use Native `info.sender` to authorize bridge calls. Validate bridge responses and shared job IDs and terms hashes before advancing reservation or settlement state.
- The current EVM evidence path accepts a digest from an authorized monitor. Real report signatures, quorum, and the end-to-end service-breach decision are follow-up work. Product claims should reflect declared capacity and measured service metrics. Physical GPU ownership and inference-answer correctness are outside the MVP.
- Before an authorized live deployment or integration test, refresh the chain ID, fUSD address and decimals, bridge configuration, allowlist and pin, circuit breakers, gas and governance parameters, and authorization windows. Do not request keys or seed phrases. Proposal submission and transaction broadcasting require explicit authorization in accordance with README §19.
- Record actual Diana results under `docs/evidence/`, including the applicable contract addresses, code IDs, artifact checksums, proposal IDs, transaction hashes, and block heights. Close a gate only when its real-chain criteria are met. Update or add an ADR when changing a runtime boundary, trust assumption, state transition, or security property.
