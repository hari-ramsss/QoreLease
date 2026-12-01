# QoreLease — Final Submission Checklist

## 1. Local Code & Verification
- [x] Native CosmWasm registry (`contracts/qorelease-registry/`): `cargo test --locked` — **16/16 passing**
- [x] Reproducible Wasm artifact (`artifacts/contracts/qorelease_registry.wasm`): **280,841 bytes**, SHA-256 `d51f1659939935a595b22fe06bc58d86af5c278ec99062bdf8114561fb0b9fe8`
- [x] EVM Escrow (`contracts/evm/src/QoreLeaseEscrow.sol`): `forge test -vv` — **34/34 passing** (including `_reservePayload` JSON fix & regression test)
- [x] Provider Adapter & Telemetry (`services/provider-adapter/`): `npm test` — **13/13 passing**; `npm run e2e` — **passed** (70 invoice extractions, 2 EIP-712 sigs, 868-byte calldata)
- [x] Web Frontend (`apps/web/`): `npm run build` — **0 errors**; `npm run test:smoke` (Playwright Chromium) — **2/2 passing**
- [x] GitHub Actions CI (`.github/workflows/ci.yml`) added for Native, EVM, Adapter, and Frontend

## 2. Historical & Preserved Artifacts
- [x] `contracts/staking-probe/`, `artifacts/contracts/qorelease_staking_probe.wasm`, `artifacts/proposals/`, and `docs/evidence/proposal-a-diana-final-58.json` preserved unchanged
- [x] Read-only Diana telemetry verified (`node scripts/diana-preflight.mjs` at block `11067558`)

## 3. Documentation & Evidence
- [x] `docs/FINAL_IMPLEMENTATION_REPORT.md`
- [x] `docs/FINAL_DEMO_SCRIPT.md`
- [x] `docs/FINAL_SUBMISSION_CHECKLIST.md`
- [x] `README.md`, `docs/INTERFACES.md`, `docs/STATE_MACHINES.md`, `docs/THREAT_MODEL.md`, `docs/TEST_PLAN.md`, `docs/SECURITY_RISK_ACCEPTANCE.md` synchronized

## 4. Remaining Operator Actions Before Final Hackathon Submission
- [ ] **Git Commit & Push**: Review `git status` / `git diff` and commit/push changes to the public repository (not performed by agent without explicit instruction)
- [ ] **Record Demo Video**: Record < 3 minute walkthrough following `docs/FINAL_DEMO_SCRIPT.md`
- [ ] **Diana Testnet Deployment (If Pursued)**:
  - Install official `qorechaind` binary with operator signing setup
  - Submit governance proposal to lift `MsgStoreCode` circuit breaker / store `qorelease_registry.wasm` (G0-E) and test `StakingQuery::AllDelegations` (G0-A)
  - Instantiate registry, submit Proposal B (`MsgUpdateParams`) to allowlist the registry in `qorechain/crossvm/v1/params`, and deploy `QoreLeaseEscrow.sol` on Diana 9800 via `DeployQoreLease.s.sol`
  - Capture live `0x0901` tx hashes & `Response.data` in `docs/evidence/` to close `G0-B`, `G0-C`, `G0-D`
