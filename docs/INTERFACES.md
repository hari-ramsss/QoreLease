# QoreLease interfaces (implemented Phase 1)

## Native CosmWasm `qorelease-registry`

Instantiate: `admin`, `authorized_escrow` (mapped Native identity of the EVM
escrow), `penalty_recipient`, `minimum_stake_uqor`, `bond_per_unit_uqor`,
`breach_penalty_bps` (<= 10000).

Execute messages:

| Message | Caller | Notes |
|---|---|---|
| `register_provider {provider_id, service_profile, endpoint_manifest_hash, evm_payout_address}` | provider | Validates stake and stores the explicit EVM payout address supplied by the Native owner; no Native/EVM address derivation is assumed |
| `deposit_bond {}` | provider | Exactly one non-zero `uqor` coin in Native `funds` |
| `withdraw_bond {amount}` | provider | Only unlocked collateral; emits `BankMsg::Send` |
| `publish_slot {slot_id, service_type, start_time, end_time, total_units, terms_hash}` | provider | Future, non-overlapping chronological slots; stake recheck |
| `reserve {job_id, provider_id, slot_id, start_time, end_time, units, terms_hash, slot_terms_hash}` | configured escrow only | `info.sender` check; exact Native slot-window match; duplicate job guard; locks bond and snapshots the configured penalty rate |
| `finalize {job_id, terms_hash, delivered_units, accepted_breach}` | configured escrow only | One-time; consumed units; penalty from bond |
| `timeout_reservation {job_id}` | configured escrow only | After slot end plus one-hour grace; resolves default with zero delivery and the penalty rate snapshotted at reservation |
| `release {job_id}` | configured escrow only | Cancellation path; unlocks bond and reserved capacity. Expiry is not permissionless. |
| `update_config {...}` | admin | Threshold, bond/unit, penalty, escrow identity, recipient |

Queries: `provider`, `slot`, `reservation`, `available_capacity`,
`provider_bond`, `config`. Amounts are `uqor` integer amounts; hashes are
0x-prefixed 32-byte hex strings. In EVM-generated Native execute JSON,
`start_time` and `end_time` are JSON numbers matching their Native `u64` types;
`Uint128` amounts remain decimal strings.

## EVM `QoreLeaseEscrow`

Operations include `createRequest`, `createRequestWithSla`, `acceptOffer`,
`reserveCapacity`, `settleWithEvidence`, `submitEvidence`, `settle`, `refund`,
and `getJobStatus`, plus admin configuration and monitor authorization.

- Buyer request fields do not include a provider payout address. Native registration stores the provider owner's explicit EVM payout address. The reserve response carries it; the EVM snapshots it into the job before marking the job `Reserved`.
- Job id: `keccak256(abi.encode(escrow, buyer, salt, termsHash, slotTermsHash,
  providerId, slotId, units, pricePerUnit))`.
- `acceptOffer` performs the fUSD transfer and Native reservation atomically;
  any Native/bridge failure reverts the transfer.
- `createRequestWithSla` locks a minimum success rate in basis points and a
  maximum p95 latency in milliseconds. The original `createRequest` uses
  permissive thresholds.
- `settleWithEvidence` accepts two independently signed reports and settles in
  one call. `submitEvidence` and `settle` support a two-step path. Evidence must
  be accepted before the job deadline; settlement may execute after it. The escrow validates Native's response,
  pays `deliveredUnits * pricePerUnit` fUSD, and refunds the remainder. An SLA
  breach sets the Native `accepted_breach` flag.
- Before execution starts, the buyer may cancel and `refund` calls Native `release` without a penalty. After service starts, a reserved job cannot be released through that path. If no valid evidence is accepted by `endTime`, anyone may trigger timeout resolution after a one-hour grace period; Native applies the configured penalty, and EVM refunds the buyer. If valid evidence was accepted, evidence settlement takes precedence over timeout.

## Bridge call shape

```solidity
executeCrossVMCall(uint8 targetVM, string targetContract, bytes payload)
```

- `targetVM = 1` (Native).
- `targetContract` is the configured `qor1...` registry address string.
- `payload` is the UTF-8 JSON CosmWasm execute message.
- Normal `CALL` with `msg.value == 0`. The low-level call failure reverts; empty
  return data is rejected; ABI-wrapped and raw return shapes are normalised.
- No caller identity is sent in JSON. The Native registry uses `info.sender`.

## Proposed Native response wire format (v2)

Eight 32-byte big-endian words, total 256 bytes, no dynamic offsets:

| Word | Field |
|---|---|
| 0 | version (`2`) |
| 1 | operation (`1` reserve, `2` finalize, `3` release, `4` timeout) |
| 2 | job id (32 bytes) |
| 3 | terms hash (32 bytes) |
| 4 | reserved units |
| 5 | delivered units |
| 6 | remaining available units |
| 7 | left-padded 20-byte provider EVM payout address (zero for non-reserve operations) |

Operation values: `1` reserve, `2` finalize, `3` release, `4` timeout.

This is implemented and locally tested in both Rust and Solidity, but the actual
Diana precompile passthrough encoding of `Response.data` has **not** been
verified. Until G0-D evidence exists, any non-256-byte response is rejected.

## Deployment configuration sources

Bridge address, Native target address, mapped escrow identity, and monitor roles
are kept in `QoreLeaseConfig.sol`, separate from product logic. Production values
must come from live Diana state and operator review; no address is invented here.
