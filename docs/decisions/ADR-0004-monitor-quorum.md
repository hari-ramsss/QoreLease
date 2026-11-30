# ADR-0004: Monitor evidence in Phase 1

- Date: 2026-11-25
- Status: Accepted for local milestone; trust model incomplete

## Context
The specification requires independent monitors but a full decentralized monitor
network is out of scope for the first milestone.

## Decision
The local EVM escrow accepts a canonical evidence digest from an authorized
monitor identity: `keccak256(jobId, termsHash, deliveredUnits, providerId, slotId)`.
A digest is one-use per job. The adapter's execution report supplies the measured
fields, and the TypeScript demo generates two independent local monitor reports.

## Consequences
Report authenticity and job binding are enforced; report truthfulness is not.
Local attestations are deterministic digests, not signatures. Quorum, staking or
challenge mechanisms, and PQC precompile verification are deferred and must be
documented before production claims.

## Phase 5 decision

The escrow accepts two EIP-712 signatures from distinct authorized EVM
addresses. Each monitor runs the same fixed workload through its own adapter
against the configured API and signs its job ID, terms hash, observation window,
attempt count, delivered count, p95 latency and result hash. Chain ID and escrow
address scope the signatures. The workload and endpoint are agreed in the
off-chain terms. Monitor operators use the same published terms and sample corpus.

A quorum agrees on attempt count, delivered count and result hash. The escrow
evaluates the success rate against reserved units and uses the worse of the two
p95 values. An SLA breach still pays for the agreed delivered units, refunds
undelivered units and passes `accepted_breach: true` to Native's collateral
rules. Evidence and settlement must reach EVM before the service deadline.
Use one atomic settlement call for the normal path. The buyer can cancel before
service starts. An unsettled job can be refunded after the deadline. If the
Native reservation was already released, the authorized escrow can retry that
release with no second change to balances or capacity.

The administrator authorizes monitor addresses. Signatures authenticate the
operators' observations and the model assumes two agreeing operators are
honest. The local demo uses two keys in one process and a fixed invoice API.
Independent operation, a deployed registry and escrow, and real bridge
settlement and collateral transfers still require Diana integration.
