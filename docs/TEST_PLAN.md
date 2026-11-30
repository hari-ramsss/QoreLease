# QoreLease test plan and actual Phase 1 results

All results below are **local**. Status labels: `TESTED LOCALLY`, `NOT VERIFIED ON DIANA`.

## Run the local booking demo

From the repo root in Linux or WSL, run:

```sh
bash scripts/local-e2e.sh
```

The runner needs Rust/Cargo, Foundry, Solidity 0.8.24, and Node.js 22.6 or later.
On a fresh checkout, install the pinned Foundry test dependency once:

```sh
git clone --depth 1 --branch v1.9.6 https://github.com/foundry-rs/forge-std.git contracts/evm/lib/forge-std
git -C contracts/evm/lib/forge-std rev-parse HEAD
```

The expected revision is `3b20d60d14b343ee4f908cb8079495c07f5e8981`.
The first run may download Rust dependencies and the configured Solidity compiler.
From Windows PowerShell, run `powershell -ExecutionPolicy Bypass -File scripts/local-e2e.ps1`.
Use `-Distribution <name>` if your WSL distribution is called something other than `Ubuntu`.

## Native Rust — `TESTED LOCALLY` (12 passed)

Registration with valid/insufficient stake; `uqor`-only checked aggregation;
staking query error propagation via controlled mock; bond deposit with correct
and wrong denomination; bond lock/release/withdraw; slot publication and
overlap rejection; successful reservation; insufficient capacity; insufficient
bond; duplicate job; unauthorized escrow caller; expired slot; permissionless
expiry release; double finalization; breach penalty accounting; strict response
layout; config authorization. `tests/e2e_native.rs` drives the real entry points
for the 100/70/50 overbooking scenario.

These tests use `MockQuerier` staking entries. They are not Diana verification.

## Solidity / Foundry — `TESTED LOCALLY` (13 passed)

Successful escrow + Native reservation; overbooking rejection with buyer B fUSD
rollback; Native rejection revert; empty bridge response; malformed response;
wrong job/terms in response; duplicate reservation; bridge failure; invalid
evidence cannot pay; valid settlement with duplicate rejection; failed
settlement leaves funds in escrow; refund releases Native state; forced later
EVM revert undoes the stateful native mock's change.

Foundry 1.5.1-stable, solc 0.8.24, forge-std v1.9.6 pinned. Atomicity tests use
stateful mocked bridge/native contracts. They do not prove Diana bridge behaviour.

## Provider adapter — `TESTED LOCALLY` (7 passed)

Valid reservation permits execution; missing reservation rejects before any
workload call; expired reservation rejects; request exceeding reserved units
rejected; terms mismatch rejected; released reservation and invalid job id
rejected; evidence contains correct job id/terms hash and monitor bindings.

## Local E2E — `TESTED LOCALLY`

The runner exercises three local stages. Rust tests the Native registry with
mocked staking. Solidity exercises the escrow with a stateful local bridge and
mock fUSD, showing that Buyer A books 70 of 100 units while Buyer B's rejected
request for 50 leaves their balance unchanged. The adapter then runs 70 requests
against a local OpenAI-compatible HTTP mock and produces mock monitor reports.
The [original run](evidence/local-e2e.log) is preserved as historical evidence.

## Still required on Diana (all `NOT VERIFIED`)

G0-A staking query semantics; G0-B bank-message effects through bridge; G0-C
sender mapping/window; G0-D all bridge atomicity and response cases; G0-E
governance. Do not mark any of these passed from local mocks.
