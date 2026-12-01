# QoreLease threat model (Phase 1 implementation)

## Assets

Buyer fUSD in escrow; provider QOR service bond in the Native contract;
reservation capacity records; job/terms hashes; delivery evidence digests.

## Actors and trust boundaries

Buyer, provider, provider adapter, independently operated authorized monitors,
Native registry, EVM escrow, bridge, chain governance/admin.

## Mitigations implemented locally

| Threat | Mitigation in code |
|---|---|
| Buyer pays into a failed reservation | `acceptOffer` reserves within the same tx; any bridge/Native/response failure reverts the fUSD transfer (local test proves this) |
| Overbooking | Native capacity and bond checks with checked integers; duplicates rejected by persisted job id |
| Forged Native acceptance | Strict v2 256-byte response decode; operation/version/job/terms/units/payout checked; empty response rejected |
| Caller spoofing via JSON | Native compares `info.sender` to configured escrow; no caller field is sent or trusted |
| Double settlement / replay | EVM state machine + Native one-time finalization + persisted job ids |
| Invalid evidence payout | Two distinct authorized EIP-712 signers, matching counts and result hash, bounded delivery and observation window, one accepted quorum per job |
| Fee-on-transfer token surprises | Escrow checks post-transfer balance delta; no fee-on-transfer support claimed |
| Bond withdrawal with active jobs | `withdraw_bond` only lowers unlocked collateral; reservation locks first |
| Staking query failure | Error propagated; no fallback to a backend boolean |
| Buyer redirects provider payout | Buyer cannot submit a payout address; Native provider owner records the explicit EVM payout address and reserve response v2 binds it into the EVM job before reservation |
| Provider withholds evidence to recover bond | Permissionless full-bond expiry release removed; after endTime plus one-hour grace, escrow-only Native timeout finalization applies the penalty rate snapshotted at reservation and EVM refunds buyer principal |
| Reentrancy | External token/bridge calls occur after state checks; state updated before payout in `settle`; no callbacks can re-enter a valid state |

## Residual risks / NOT VERIFIED

- Diana actual `StakingQuery::AllDelegations` availability and bonded-vs-unbonding
  semantics (G0-A).
- The payout key is selected by the Native owner but is not cryptographically
  derived from or proven to map to that Native account. The owner-authorized
  registration transaction is the binding assumption. Payout response v2 has
  not been observed through the live Diana bridge (G0-D).
- Timeout treats missing accepted evidence after the grace period as the agreed
  default outcome. The contract cannot distinguish provider non-delivery from
  monitor outage or inconclusive quorum; the same default penalty can therefore
  apply during monitor failure. There is no on-chain dispute resolver in the MVP.
- Mapped `qor1...` identity of the deployed escrow and EVM window scope (G0-C).
- Real bridge atomicity, settle/revert journaling, and response encoding (G0-D).
- `BankMsg::Send` behaviour inside a bridge-invoked Native transaction (G0-B).
- Governance upload, allowlist and code pin (G0-E).
- The demo uses two real test signatures in one process. Operators must run
  monitors independently for Diana. Two colluding authorized monitors can
  attest to false measurements. Staking or challenge mechanisms are deferred.
- Provider-declared capacity cannot prove physical API/GPU inventory.
- fUSD address, decimals and transfer behaviour on Diana are not verified.
- Admin can change configuration; admin compromise mitigation and timelock are
  future work. Admin cannot rewrite an active job's terms or evidence.
