# ADR-0009: Provider payout authorization and timeout resolution

- Date: 2026-12-01
- Status: Accepted for local implementation; Diana behavior NOT VERIFIED

## Context

The buyer previously supplied `providerPayout` in the EVM request, and the
escrow paid that address without proving that the Native provider owner selected
it. Also, the expired Native `release` path let any caller unlock a full bond,
so a provider could evade the expected penalty by withholding delivery evidence.

## Decision: payout identity

Use the Native registered payout approach. During `RegisterProvider`, the Native
owner must supply a non-zero 20-byte EVM payout address. The registry stores it
as part of that provider record; this implementation has no payout-update
operation. The buyer request no longer has a payout field. Native `Reserve`
returns the stored payout in response wire-format v2, and the EVM snapshots it
into the job before setting the job to `Reserved`.

This is an explicit provider-selected destination, not a derivation or proof that
the EVM key is cryptographically mapped to the Native account. It avoids assuming
QoreChain Native/EVM address strings are interchangeable. Existing reserved jobs
retain their EVM snapshot. A payout change would require a new provider record
or a future separately reviewed update mechanism.

## Decision: timeout/default

`endTime` is the evidence cutoff. Reports must be accepted before `endTime`, but
already accepted evidence remains settleable after the cutoff. If no evidence
was accepted, anyone may trigger `TimeoutReservation` after `endTime` plus a
one-hour grace period. Native marks the reservation `TimedOut`, consumes zero
units, applies the breach penalty rate snapshotted when the reservation was
created, and returns the remainder. Later admin changes apply to new
reservations only. EVM marks the job `TimedOut` and refunds all buyer principal
in the same synchronous bridge transaction.

Before execution starts, only the buyer may cancel through `Release`; Native
release is restricted to the configured escrow, including after expiry. There
is no permissionless full-bond expiry release. Normal `Finalize`, `Release`, and
`TimeoutReservation` are mutually exclusive terminal transitions.

The timeout penalty is an agreed default outcome based on missing accepted
evidence, not cryptographic proof of provider misconduct. A monitor outage or
inconclusive quorum can still cause a default penalty after the grace period.
The MVP has no dispute resolver that can distinguish provider non-delivery from
monitor failure. This residual fairness risk must be disclosed and independently
operated monitors remain necessary.

## Consequences

- Native wire response format changes from v1 (224 bytes) to v2 (256 bytes).
  Word 7 contains a left-padded provider EVM payout address on reserve and zero
  on other operations. Operation 4 identifies timeout.
- Existing EVM callers and local bridge mocks must use the new request ABI and
  response version. The actual Diana precompile encoding remains unverified.
- The timeout path requires bridge execution and Native bank-message rollback to
  work atomically; local mocks do not close G0-B/G0-D.
- This ADR does not authorize governance, deployment, or Diana transactions.
