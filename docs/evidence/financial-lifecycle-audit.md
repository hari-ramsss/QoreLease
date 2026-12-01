# QoreLease financial lifecycle audit

**Date:** 2026-12-01  
**Scope:** Local implementation review after payout authorization, timeout,
response validation, and reservation-window changes.  
**Chain status:** Local Rust and EVM mocks only. Diana G0-A through G0-E remain
unverified.

## Invariant review

| Invariant | Enforcement | Regression evidence |
|---|---|---|
| Provider payout is authorized by the provider. | Native registration stores the owner-selected EVM payout. The EVM requires an EIP-712 provider offer, checks its chain and escrow domain, and requires the Native reserve response to return the same registered payout. | providerRegistrationRequiresStakeAndStoresIdentity; buyerCannotSubstitutePayoutAfterProviderSignature; thirdPartyPayoutCannotOverrideRegisteredNativeProvider; providerPayoutIsSnapshottedAndCannotBeRedirectedAfterReservation |
| Buyer funds are not captured without Native reservation. | acceptOffer transfers fUSD and invokes Native Reserve in one EVM call; any response or bridge failure reverts the transfer. | nativeRejectionRevertsEscrow; localOverbookingRejectionRollsBackBuyerBTransfer; bridgeFailureIsHandled; zeroNativePayoutFailsClosedAndRollsBackBuyerFunding |
| Capacity cannot be double-booked. | Native reserve checks available units and uses checked arithmetic before recording the reservation. | local_e2e_no_overbooking_and_finalization; localOverbookingRejectionRollsBackBuyerBTransfer |
| Provider bond cannot be overcommitted. | Native reserve requires enough unlocked bond and moves the required amount to locked collateral. Zero bond-per-unit configuration is rejected. | rejects_insufficient_capacity_bond_duplicate_job_and_unauthorized_sender; zero_bond_or_penalty_cannot_be_configured |
| A reservation cannot be consumed by duplicate agreements. | Native job IDs are one-use; EVM provider-offer digests are consumed on successful acceptance. | rejects_insufficient_capacity_bond_duplicate_job_and_unauthorized_sender; duplicateReservationIsRejected; providerOfferAuthorizationIsOneTime |
| Invalid monitor signatures cannot trigger payment. | EIP-712 recovery, authorized-monitor checks, metric validation, and signature quorum precede settlement. | invalidEvidenceCannotTriggerPayment; evidenceRequiresTwoDistinctAuthorizedMonitorsAndAgreement |
| Monitor quorum is enforced. | Reports must be signed by two distinct authorized monitors and agree on attempted units, delivered units, and result hash. | evidenceRequiresTwoDistinctAuthorizedMonitorsAndAgreement |
| Evidence is bound to chain, escrow, job, and terms. | The report EIP-712 domain includes chain ID and escrow address; the signed report contains job ID and terms hash. | deliveryReportSignatureIsBoundToChainAndEscrow; evidenceCannotBeReplayedOrAcceptedAfterItsWindow |
| A job cannot be settled twice. | EVM and Native terminal state checks reject a second finalization. | validSettlementPaysProviderAndBlocksDuplicateSettlement; finalize_checks_state_and_accounts_breach_penalty_once |
| A refunded job cannot later settle. | Pre-execution cancellation transitions EVM and Native to terminal Refunded and Released states. | preExecutionCancellationRefundsWithoutPenaltyAndBlocksSettlement; successful_reservation_locks_bond_and_capacity_then_release_restores_both |
| Timeout and normal settlement are mutually exclusive. | Both Native paths require an active reservation. EVM timeout rejects accepted evidence; accepted evidence remains settleable after the evidence cutoff. | timeoutCannotFinalizeBeforeGracePeriodAndCannotRepeat; acceptedEvidenceWinsAfterDeadlineAndTimeoutDoesNotSlash; laterEvmRevertUndoesNativeTimeoutAndPenaltyCall |
| Bond accounting is conserved. | Reserve moves available to locked; release restores all locked value; finalize/timeout return the balance after the snapshotted penalty. Penalty is sent to the configured Native recipient. | successful_reservation_locks_bond_and_capacity_then_release_restores_both; finalize_checks_state_and_accounts_breach_penalty_once; timeout_requires_authorized_escrow_after_grace_and_penalizes_once |
| Escrow accounting is conserved. | Settlement pays delivered units and refunds the remainder; cancellation/timeout refund principal; failed bridge calls revert the entire EVM operation. | validSettlementPaysProviderAndBlocksDuplicateSettlement; failedSettlementLeavesFundsInEscrow; timeoutRefundPenalizesDefaultAndReturnsBuyerFunds; preExecutionCancellationRefundsWithoutPenaltyAndBlocksSettlement |
| Users cannot change settlement destinations. | There is no buyer payout field or EVM payout setter. Signed terms and payout are stored on job creation and must match Native registration at reservation. | buyerCannotSubstitutePayoutAfterProviderSignature; thirdPartyPayoutCannotOverrideRegisteredNativeProvider; providerPayoutIsSnapshottedAndCannotBeRedirectedAfterReservation |
| Successful EVM and Native transitions agree. | EVM validates operation, version, job, terms, reserved units, and delivery before transfer. Local stateful bridge tests cover rollback after later EVM failure. | wrongJobOrTermsInResponseIsRejected; settlementRejectsNativeReservationUnitMismatch; laterEvmRevertUndoesMockedNativeStateChange; laterEvmRevertUndoesNativeTimeoutAndPenaltyCall |

## Deadline and terminal-state rules

- The provider-signed offer includes the exact slot start/end time, terms,
  service thresholds, price, maximum units, expiry, and one-time nonce.
- Native Reserve requires the requested start/end to equal the published slot.
- Evidence must be accepted before endTime; already accepted evidence can settle
  after it.
- If evidence is absent, timeout is available at endTime + 1 hour. Native
  applies the penalty rate captured at reservation, consumes zero delivery
  units, and returns the remaining locked bond. EVM refunds buyer principal.
- Before service starts, the buyer can cancel and receive the full fUSD refund
  without a timeout penalty. Native Release is authorized only to the escrow.
- Zero bond-per-unit and zero penalty configurations are rejected. Timeout
  cutoff overflow fails during reservation instead of saturating to a different
  Native/EVM deadline.

## Local verification recorded

Fresh local results on 2026-12-01:

- Native Rust: 15 unit tests and 1 integration test passed.
- EVM Foundry: 33 tests passed.
- Provider adapter: 10 unit tests passed.
- Provider workload E2E: 70 invoice extractions, two distinct monitor
  signatures, 868-byte settlement calldata.
- Local Anvil booking flow: 70 of 100 units reserved; a 50-unit overbooking
  request was rejected with the buyer's balance and allowance unchanged; 70
  units settled to the authorized provider.

These results exercise local contract code, a stateful EVM Native mock, and a
mocked staking querier. They do not verify Diana precompile response encoding,
bank effects, mapped sender identity, cross-VM rollback, or governance access.

## Residual risks

- A monitor outage or inconclusive quorum still resolves to the configured
  timeout penalty after the grace period. There is no on-chain dispute resolver.
- The provider payout key must be the EVM address registered by the Native
  provider owner. This is explicit owner selection, not Native/EVM address
  derivation.
- Local bridge mocks do not establish that Diana rolls back Native storage and
  bank messages after an EVM revert. G0-B and G0-D remain open.
