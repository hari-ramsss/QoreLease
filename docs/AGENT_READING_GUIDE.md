# QoreLease agent reading guide

Use this guide to understand the project accurately without reading every file. It is a reading path and project briefing, not a replacement for the linked specifications or code. Allow roughly 20–30 minutes for the core path, then inspect only the code area relevant to the task.

## 1. Working brief

QoreLease is a Cross-VM capacity reservation and service settlement prototype targeting QoreChain Diana. A provider registers and declares API or inference capacity in a Native CosmWasm registry. A buyer locks fUSD in an EVM escrow, which synchronously asks Native to reserve the same capacity. An off-chain adapter runs a fixed workload only after checking the reservation. Two authorized monitors sign measured delivery reports; EVM rules pay for accepted delivered units, refund the rest, and tell Native whether to apply the service-bond penalty.

The demo workload is structured invoice extraction. The project is not proof of physical GPU ownership or inference-answer correctness. It relies on declared capacity and measured service-level observations; authorized monitors can still collude or lie.

### Current state as represented by repository evidence (30 Nov 2026)

- Phase 1 product code exists in `contracts/qorelease-registry/`, `contracts/evm/`, and `services/provider-adapter/`. Phase 5 added a Native REST client and signed monitor settlement path. Phase 6 is a local browser judging demo, not a deployed product UI.
- Local Rust, Foundry, adapter, and combined demo evidence exists. Those tests use mocked staking, bridge, Native state, token, or in-memory reservation services. They establish local logic only.
- Diana feasibility gates G0-A through G0-E remain open. In particular, staking query availability/semantics, bank-message behavior through the bridge, mapped escrow identity and authorization window, bridge response bytes/rollback, and governance target setup are not proven for QoreLease.
- Proposal A, the staking-probe upload proposal, **was submitted and rejected**: proposal #58. `docs/evidence/proposal-a-diana-submission-58.json` records the successful submission transaction at height 11,020,887 on 2026-11-30. The newer `docs/evidence/proposal-a-diana-final-58.json` records `PROPOSAL_STATUS_REJECTED` because it did not receive enough votes. The proposal was not approved; no probe code upload, instantiation, G0-A result, or product deployment follows from its submission. Refresh chain state before any new governance action.
- The reproducible optimized staking-probe Wasm and checksum are preserved. The product registry is a different contract; do not conflate the probe artifact with the registry.
- A reproducible optimized product-registry Wasm was also built locally on 30 Nov; `docs/evidence/qorelease-registry-wasm-build.json` records its SHA-256 and build inputs. This is an artifact build, not a deployment or Diana compatibility result.
- No product contract deployment or completed Diana integration is evidenced here. Never promote a local test into a Diana claim.

## 2. Read only this core path first

1. `AGENTS.md` — operating rules, repository map, safety boundaries, gate criteria.
2. `README.md` — §§0, 1–5, 14, 19 for product, runtime split, scope, gates, status, and authorization boundaries. Treat the detailed README as primary project context, but verify dated/live facts against newer evidence.
3. `docs/ARCHITECTURE.md` — trust and runtime boundaries and what is locally implemented.
4. `docs/INTERFACES.md` — Native messages, EVM operations, bridge call shape, response wire format.
5. `docs/STATE_MACHINES.md` — lifecycle and invariants for providers, slots, bonds, reservations, jobs, evidence.
6. `docs/decisions/ADR-0001-runtime-boundary.md` through `ADR-0008-local-mocks.md` — why key boundaries and unresolved assumptions exist. Read ADR-0004 especially for the evolution from the early local digest to Phase 5 EIP-712 monitor reports.
7. `docs/TEST_PLAN.md` and `docs/evidence/local-e2e.log` — exact local coverage and its limits. The log is stronger evidence for run counts than older prose summaries.
8. `docs/FEASIBILITY_SPIKES.md` and `docs/DEPLOYMENT_RUNBOOK.md` — Diana-specific unknowns, historical snapshots, and gated procedure.

Then read `docs/THREAT_MODEL.md` for trust assumptions and residual risks. Consult `SOURCES.md` only when a technical claim needs its upstream source or live query route. `docs/uiux/` is design intent, not implemented UI behavior.

## 3. Trace one booking end to end

Use this sequence to build an implementation-level model, rather than scanning every file:

1. Native state and authorization: `contracts/qorelease-registry/src/lib.rs`; then its `README.md` and `tests/e2e_native.rs`. Track provider eligibility, service bond, slot capacity, reservation, finalization, release, and the one isolated staking helper. Stake is eligibility; liquid QOR bond is job collateral.
2. EVM transaction and wire boundary: `contracts/evm/src/QoreLeaseEscrow.sol`; then `CrossVMBridgeService.sol`, `CrossVMResponseCodec.sol`, `QoreLeaseDelivery.sol`, and `QoreLeaseConfig.sol`. Follow `acceptOffer` (fUSD transfer + Native reserve), response validation, evidence-based settle/refund, then inspect relevant cases in `contracts/evm/test/QoreLeaseEscrow.t.sol` and `test/mocks/`.
3. Workload and evidence: `services/provider-adapter/src/adapter.ts`, `nativeClient.ts`, `workload.ts`, `monitor.ts`, and `monitor-job.ts`. Follow reservation validation before workload execution, then independent observations, EIP-712 signing, and settlement calldata. The demo wiring is in `booking-demo.ts`, `demo-workload.ts`, and `e2e.ts`.
4. Browser demo: `docs/DEMO.md`, then `services/provider-adapter/demo/` and `demo-server.ts`. This is a local demonstration with mock fUSD and Native state.

Do not start by reading generated artifacts, lockfiles, the full evidence directory, or every UI design page. Open those only when the task needs provenance, reproducibility, or the specific visual flow.

## 4. Core invariants and reasoning

- Native is canonical for provider profile, capacity, reservation, service bond, and bond lock. EVM is canonical for buyer fUSD escrow, evidence acceptance, payout, and refund. The adapter is off-chain and cannot override either chain's state.
- A reservation must not exceed slot capacity or bond coverage. Duplicate job IDs are rejected. Capacity and bond arithmetic is checked.
- Buyer funds and the Native reservation are intended to be atomic in one EVM transaction: Native rejection must unwind fUSD transfer; a later EVM revert must unwind Native changes. Local stateful mocks test this shape, but Diana must prove it.
- Native identifies the EVM escrow through bridge-mapped `info.sender`; JSON must not assert identity. The actual mapped identity remains unverified.
- Native response wire format v2 is a strict 256-byte, eight-word format carrying the reserved provider payout. Both sides implement it locally; actual bridge passthrough encoding is unverified.
- Phase 5 evidence uses two distinct authorized EIP-712 monitor identities, bound to chain, escrow, job and terms. The reports must agree on the required fields. SLA breach changes collateral treatment; the design does not certify semantic output correctness.
- Fail closed on staking query errors. Never substitute a backend-provided stake boolean while claiming on-chain staking admission.

## 5. Status and evidence discipline

Use this precedence when repository records disagree:

1. Newer transaction-specific evidence under `docs/evidence/` for what happened on chain.
2. Current code and tests for implemented behavior.
3. Current architecture/interface docs and accepted ADRs.
4. Older narrative/status text, which may be stale.

Important known drift to resolve mentally (do not silently copy):

- Several README/runbook paragraphs predate 30 Nov and say Proposal A was not submitted or still awaiting a gas dry run. `proposal-a-diana-simulation-2026-11-27.json` records exact simulation and gas; `proposal-a-diana-submission-58.json` records the actual submission; the newer `proposal-a-diana-final-58.json` records rejection. These newer records supersede the older narrative for proposal #58. Check current chain state before any new action.
- Test count summaries differ by revision. `docs/evidence/local-e2e.log` records 12 Native tests (11 unit + 1 integration), 13 Foundry tests, and 7 adapter tests. Some sections in `TEST_PLAN.md` describe later counts (including 16/9) but also contain older counts elsewhere. Cite the captured run and date instead of repeating a conflicting aggregate.
- `docs/DEMO.md` correctly points to #58 but describes the live test as future work. Read it as a demo walkthrough, not the latest proposal status.
- `docs/HACKATHON_REQUIREMENTS.md` is referenced by an IDE tab but is not present in the checked repository file list; do not assume its contents.

For each claim, label it **documented**, **implemented**, **tested locally**, **tested on Diana**, or **not verified**. A local mock never satisfies a live gate. Record real network results with height, timestamp, contract/code identity, transaction hashes, and retained response data.

## 6. When to open deeper records

| Task | Read next |
|---|---|
| Native logic, stake, bond, or capacity | `ADR-0002`, `ADR-0003`, `contracts/qorelease-registry/src/lib.rs`, Native tests |
| Escrow, payments, evidence, or bridge encoding | `ADR-0004`–`ADR-0007`, EVM sources, Foundry tests |
| Adapter, workload, monitors | `services/provider-adapter/README.md`, relevant `src/` files, adapter tests |
| Diana feasibility/deployment | `docs/FEASIBILITY_SPIKES.md`, `docs/DEPLOYMENT_RUNBOOK.md`, `docs/SOURCE_PROVENANCE_G0A.md`, `artifacts/proposals/`, relevant evidence; refresh live parameters before any live action |
| Security/dependency question | `docs/THREAT_MODEL.md`, `docs/SECURITY_RISK_ACCEPTANCE.md`, `docs/WASM_DEPENDENCY_SECURITY_AUDIT.md`, `docs/WASM_ARTIFACT_AUDIT.md`, then exact lock/build evidence |
| Product presentation | `docs/DEMO.md`, `docs/uiux/README.md`, then the specific design handoff file |

## 7. Short handoff prompt for another agent

> Read `AGENTS.md` and `docs/AGENT_READING_GUIDE.md` first. Follow the guide's core reading path and booking trace; do not read every artifact or UI document. Build a concise model of the product, runtime trust boundaries, booking/settlement flow, invariants, local test coverage, and Diana unknowns. Reconcile status using the newest transaction-specific evidence. The recorded 30 Nov evidence says proposal #58 was submitted and rejected; do not infer upload, instantiation, or G0-A success. Clearly separate implemented, tested locally, tested on Diana, and not verified. Before editing, inspect the files directly relevant to your task and the governing ADRs. Never assume live chain settings from a historical snapshot.
