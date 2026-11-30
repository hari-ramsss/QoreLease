# QoreLease repository guide

## Product and current baseline

QoreLease is a Cross-VM hackathon project for booking API or AI-inference capacity and settling payment against measured delivery. The first workload is document extraction or structured inference. The target is QoreChain’s Diana testnet (`qorechain-diana`, expected EVM chain ID `9800`). Confirm chain settings before live work.

The README’s **Phase 1 local implementation** covers the core protocol design, Native registry, EVM escrow and bridge wrapper, and the first provider adapter. The Phase 5 implementation adds a Native REST client, fixed workload, and signed monitor settlement, verified locally. The [Phase 6 judging demo](docs/DEMO.md) runs the local booking flow in a browser. Phase 0 produced a reproducible staking probe and Proposal A, submitted on Diana as proposal #58. Diana feasibility, live Phase 5 verification, and the live wallet interface remain open. Check the latest code and evidence before updating these statuses.

## Where to work

| Path | Responsibility |
| --- | --- |
| `contracts/qorelease-registry/` | Rust/CosmWasm provider registration and staking eligibility, QOR service bonds, capacity slots, and reservations. |
| `contracts/evm/` | Solidity buyer fUSD escrow, EVM-to-Native bridge calls, evidence submission, settlement, and refunds. |
| `services/provider-adapter/` | TypeScript reservation checks, Native REST client, fixed invoice workload, signed monitor reports and escrow calldata. The local demo uses in-memory reservation state. |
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

Foundry uses Solidity `0.8.24` and the tests require `forge-std` pinned to `v1.9.6` (`3b20d60d14b343ee4f908cb8079495c07f5e8981`). The adapter expects Node `>=22.6` and the HTTP demo needs permission to bind localhost. Run `bash scripts/local-e2e.sh` for the combined demo. See the [test plan](docs/TEST_PLAN.md) for the dependency setup and Windows launcher.

The [test plan](docs/TEST_PLAN.md) records the current local suites and links to the historical combined run. The Rust and EVM stages use mocked staking, bridge and token behavior. The browser demo runs the invoice workload and settles on a local EVM. Report fresh results separately from recorded results and distinguish local evidence from Diana evidence.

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
| G0-E · Governance | Verify the upload and instantiation path, target allowlist, and code pin. The probe upload was submitted as Diana proposal #58. See the [deployment runbook](docs/DEPLOYMENT_RUNBOOK.md) for the recorded status. |

## Implementation and evidence rules

- Keep Native authoritative for capacity, reservations, and service bonds, and EVM authoritative for fUSD escrow and settlement. Off-chain services may cache state and perform work. Delegated stake determines eligibility, while the separate QOR service bond is collateral for jobs.
- Keep the staking query isolated and fail closed on errors. Use Native `info.sender` to authorize bridge calls. Validate bridge responses and shared job IDs and terms hashes before advancing reservation or settlement state.
- The EVM evidence path requires two authorized EIP-712 monitor signatures and derives the SLA breach flag. Diana bridge settlement and independent monitor operations require live verification. Product claims should reflect declared capacity and measured service metrics. Physical GPU ownership and inference-answer correctness are outside the MVP.
- Before an authorized live deployment or integration test, refresh the chain ID, fUSD address and decimals, bridge configuration, allowlist and pin, circuit breakers, gas and governance parameters, and authorization windows. Do not request keys or seed phrases. Proposal submission and transaction broadcasting require explicit authorization in accordance with README §19.
- Record actual Diana results under `docs/evidence/`, including the applicable contract addresses, code IDs, artifact checksums, proposal IDs, transaction hashes, and block heights. Close a gate only when its real-chain criteria are met. Update or add an ADR when changing a runtime boundary, trust assumption, state transition, or security property.
