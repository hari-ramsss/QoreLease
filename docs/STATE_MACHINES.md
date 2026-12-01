# QoreLease state machines (implemented Phase 1)

## Provider

`UNREGISTERED -> ACTIVE` via `register_provider` with a passing staking query and an explicit non-zero EVM payout address. The address is selected by the Native provider owner; no cross-runtime address derivation is claimed. It is immutable for this provider record.
`ACTIVE` providers can deposit/withdraw unlocked bond and publish slots. There is
no implemented `pause_provider`/`CLOSED` transition in Phase 1; adding one is a
later protocol decision. Duplicate registration by id or owner is rejected.

## Slot

`PUBLISHED(active, end_time in future) -> PARTIALLY_RESERVED -> SETTLED/RELEASED`.

Invariant: `total_units >= reserved_units + consumed_units` at every transition,
using checked arithmetic. Slots must be published in chronological order and may
not overlap an unexpired slot. Reservation against a slot whose `end_time` has
passed fails with `SlotExpired`.

## Bond

`available_uqor + locked_uqor` equals current deposited collateral minus
withdrawals and penalties. `reserve` moves `bond_per_unit * units` from available
to locked and snapshots the configured penalty rate for that reservation.
`finalize` returns all locked bond minus the optional penalty; the penalty is
sent to `penalty_recipient` as a `BankMsg::Send`. Later config changes affect new
reservations only. `release` returns all locked bond. `withdraw_bond` only
decreases unlocked available bond.

## Reservation (Native)

`ACTIVE -> FINALIZED` (one-time, accepted delivery units consumed)
`ACTIVE -> TIMED_OUT` (one-time, after slot end plus one-hour grace; zero delivered units and timeout penalty)
`ACTIVE -> RELEASED` (authorized escrow cancellation before service starts).
Only the authorized escrow can release a reservation. There is no permissionless
expiry release that returns the full bond before timeout resolution. An authorized
escrow retry can read an already-released response without changing balances or
capacity again.

The persisted presence of a job id is the replay guard across all transitions.

## EVM job

`None -> Created -> Funded -> Reserved -> Settled`
`Funded -> Refunded` (pre-execution cancellation)
`Reserved -> TimedOut` only through successful timeout resolution after the
end-time plus one-hour grace period; Native penalty and buyer refund execute
atomically through the bridge.

- `Created`: terms immutable, no funds committed.
- `Funded`: fUSD held; Native reservation not yet accepted.
- `Reserved`: Native response validated; evidence may be submitted.
- `Settled`: evidence accepted, Native finalize succeeded, payout complete.
- `Refunded`: pre-execution Native release succeeded; buyer refunded without penalty.
- `TimedOut`: no accepted evidence by the timeout cutoff; Native timeout penalty
  succeeded and buyer principal was refunded. If evidence was already accepted,
  settlement wins and timeout is rejected.

Any failure in a transition reverts the whole EVM transaction. The state machine
never permits a second settle or refund.

## Evidence

The escrow accepts one agreeing pair of signed delivery reports per job.
Reports are bound to the EVM chain, escrow, job, and terms and are accepted
only before the evidence deadline. A reserved job can be cancelled by the buyer
before service starts. Without accepted evidence, anyone can trigger default
resolution after the end-time plus one-hour grace period. This is an agreed
timeout outcome, not cryptographic proof that the provider caused the evidence
failure; monitor outage remains a residual fairness risk. Evidence accepted
before end-time remains settleable after the evidence cutoff and takes precedence
over timeout.
See [the monitoring decision](decisions/ADR-0004-monitor-quorum.md) for quorum
and service-level rules.
