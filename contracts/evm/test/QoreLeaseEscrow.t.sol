// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {Vm} from "forge-std/Vm.sol";
import {console2} from "forge-std/console2.sol";
import {QoreLeaseEscrow} from "../src/QoreLeaseEscrow.sol";
import {QoreLeaseDelivery} from "../src/QoreLeaseDelivery.sol";
import {CrossVMBridgeService} from "../src/CrossVMBridgeService.sol";
import {CrossVMResponseCodec} from "../src/CrossVMResponseCodec.sol";
import {MockFUSD} from "./mocks/MockFUSD.sol";
import {MockCrossVMBridge} from "./mocks/MockCrossVMBridge.sol";
import {MockNativeTarget} from "./mocks/MockNativeTarget.sol";
import {RevertingAfterNativeCall} from "./mocks/RevertingAfterNativeCall.sol";

/// @notice LOCAL TESTS ONLY. The mock bridge/native pair is a stateful EVM model,
/// not Diana. No result here proves QoreChain precompile or rollback behaviour.
contract QoreLeaseEscrowTest is Test {
    MockFUSD internal fusd;
    MockCrossVMBridge internal bridge;
    MockNativeTarget internal nativeRegistry;
    QoreLeaseEscrow internal escrow;

    address internal constant ADMIN = address(0xA11);
    address internal constant BUYER_A = address(0xB1A);
    address internal constant BUYER_B = address(0xB2B);
    uint256 internal constant PROVIDER_KEY = 0xC1C;
    uint256 internal constant MONITOR_A_KEY = 0xA12;
    uint256 internal constant MONITOR_B_KEY = 0xB12;
    address internal provider;

    uint256 internal constant FUSD_UNIT = 1_000_000; // Mock fUSD has six decimals.
    uint256 internal constant PRICE = FUSD_UNIT;
    string internal constant PROVIDER_ID = "provider-a";
    string internal constant SLOT_ID = "slot-1";
    string internal constant NATIVE_TARGET = "qor1localnativeregistry";
    string internal constant ESCROW_IDENTITY = "qor1localescrow";

    bytes32 internal constant TERMS = keccak256("QoreLease terms v1");
    bytes32 internal constant SLOT_TERMS = keccak256("QoreLease slot terms v1");

    function setUp() public {
        provider = vm.addr(PROVIDER_KEY);
        fusd = new MockFUSD();
        bridge = new MockCrossVMBridge(address(0));
        escrow = new QoreLeaseEscrow(address(fusd), ADMIN, address(bridge), NATIVE_TARGET, ESCROW_IDENTITY);
        nativeRegistry = new MockNativeTarget(100, address(bridge), address(escrow));
        nativeRegistry.setProviderPayout(provider);
        bridge.setNativeTarget(address(nativeRegistry));
        vm.startPrank(ADMIN);
        escrow.authorizeMonitor(vm.addr(MONITOR_A_KEY), true);
        escrow.authorizeMonitor(vm.addr(MONITOR_B_KEY), true);
        vm.stopPrank();

        fusd.mint(BUYER_A, 1_000_000_000);
        fusd.mint(BUYER_B, 1_000_000_000);
        vm.prank(BUYER_A);
        fusd.approve(address(escrow), type(uint256).max);
        vm.prank(BUYER_B);
        fusd.approve(address(escrow), type(uint256).max);
    }

    function createJob(address buyer, bytes32 salt, uint32 units) internal returns (bytes32 jobId) {
        QoreLeaseEscrow.Request memory request = requestFor(salt, units, 0, type(uint32).max);
        QoreLeaseEscrow.ProviderOffer memory offer = offerFor(request, uint256(salt));
        bytes memory signature = signOffer(offer, PROVIDER_KEY);
        vm.prank(buyer);
        jobId = escrow.createRequest(request, offer, signature);
    }

    function requestFor(bytes32 salt, uint32 units, uint16 minSuccessBps, uint32 maxP95LatencyMs)
        internal
        view
        returns (QoreLeaseEscrow.Request memory request)
    {
        request = QoreLeaseEscrow.Request({
            salt: salt,
            termsHash: TERMS,
            slotTermsHash: SLOT_TERMS,
            providerId: PROVIDER_ID,
            slotId: SLOT_ID,
            startTime: uint64(block.timestamp),
            endTime: uint64(block.timestamp + 600),
            units: units,
            pricePerUnit: PRICE,
            minSuccessBps: minSuccessBps,
            maxP95LatencyMs: maxP95LatencyMs
        });
    }

    function offerFor(QoreLeaseEscrow.Request memory request, uint256 nonce)
        internal
        view
        returns (QoreLeaseEscrow.ProviderOffer memory offer)
    {
        offer = QoreLeaseEscrow.ProviderOffer({
            providerId: request.providerId,
            slotId: request.slotId,
            providerPayout: provider,
            pricePerUnit: request.pricePerUnit,
            maxUnits: 100,
            termsHash: request.termsHash,
            slotTermsHash: request.slotTermsHash,
            startTime: request.startTime,
            endTime: request.endTime,
            minSuccessBps: request.minSuccessBps,
            maxP95LatencyMs: request.maxP95LatencyMs,
            expiration: request.endTime,
            nonce: nonce
        });
    }

    function signOffer(QoreLeaseEscrow.ProviderOffer memory offer, uint256 privateKey)
        internal
        view
        returns (bytes memory signature)
    {
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(privateKey, escrow.offerDigest(offer));
        signature = abi.encodePacked(r, s, v);
    }

    function expectNativeRevert(bytes memory innerData) internal {
        vm.expectRevert(abi.encodeWithSelector(CrossVMBridgeService.BridgeCallFailed.selector, innerData));
    }

    // ------------------------------------------------------------ happy paths

    function test_successfulEscrowAndNativeReservation() public {
        bytes32 jobId = createJob(BUYER_A, keccak256("job-a"), 70);
        vm.prank(BUYER_A);
        escrow.acceptOffer(jobId);

        (QoreLeaseEscrow.JobState state, , , uint32 units, uint256 escrowed, , , ) = escrow.getJobStatus(jobId);
        assertEq(uint8(state), uint8(QoreLeaseEscrow.JobState.Reserved));
        assertEq(units, 70);
        assertEq(escrowed, 70 * PRICE);
        assertEq(fusd.balanceOf(address(escrow)), 70 * PRICE);
        assertEq(fusd.balanceOf(BUYER_A), 1_000_000_000 - 70 * PRICE);
        assertEq(nativeRegistry.totalReserved(), 70);
        (, , address payout, , , , , ) = escrow.getJobStatus(jobId);
        assertEq(payout, provider, "payout must come from the signed offer and Native provider record");
        assertEq(bridge.lastTargetVm(), 1);
        assertEq(bridge.lastTargetContract(), NATIVE_TARGET);
        assertEq(bridge.lastCaller(), address(escrow));

        // No caller identity is smuggled into the JSON payload.
        string memory payload = string(bridge.lastPayload());
        assertFalse(_contains(payload, "caller"));
        assertFalse(_contains(payload, "sender"));
        assertTrue(_contains(payload, string.concat('"start_time":', vm.toString(block.timestamp))));
        assertTrue(_contains(payload, string.concat('"end_time":', vm.toString(block.timestamp + 600))));
        assertFalse(_contains(payload, '"start_time":"'));
    }

    function test_zeroNativePayoutFailsClosedAndRollsBackBuyerFunding() public {
        bytes32 jobId = createJob(BUYER_A, keccak256("zero-payout"), 10);
        nativeRegistry.setProviderPayout(address(0));

        vm.prank(BUYER_A);
        vm.expectRevert(QoreLeaseEscrow.ProviderPayoutZero.selector);
        escrow.acceptOffer(jobId);

        assertEq(fusd.balanceOf(BUYER_A), 1_000_000_000);
        assertEq(fusd.balanceOf(address(escrow)), 0);
        assertEq(nativeRegistry.totalReserved(), 0);
        assertEq(uint8(_state(jobId)), uint8(QoreLeaseEscrow.JobState.Created));
    }

    function test_providerPayoutIsSnapshottedAndCannotBeRedirectedAfterReservation() public {
        bytes32 jobId = createJob(BUYER_A, keccak256("payout-snapshot"), 10);
        vm.prank(BUYER_A);
        escrow.acceptOffer(jobId);

        // The EVM has no payout update method; a changed later Native response
        // must not redirect an already accepted agreement.
        (bool updated,) = address(escrow).call(
            abi.encodeWithSignature("setProviderPayout(bytes32,address)", jobId, BUYER_A)
        );
        assertFalse(updated);
        nativeRegistry.setProviderPayout(BUYER_A);

        QoreLeaseDelivery.Report[2] memory reports = reportsFor(jobId, 10, 10);
        escrow.settleWithEvidence(reports, signReports(reports));
        assertEq(fusd.balanceOf(provider), 10 * PRICE);
        assertEq(fusd.balanceOf(BUYER_A), 1_000_000_000 - 10 * PRICE);
    }

    function test_buyerCannotSubstitutePayoutAfterProviderSignature() public {
        QoreLeaseEscrow.Request memory request = requestFor(keccak256("payout-substitution"), 10, 0, type(uint32).max);
        QoreLeaseEscrow.ProviderOffer memory signedOffer = offerFor(request, 101);
        bytes memory signature = signOffer(signedOffer, PROVIDER_KEY);
        signedOffer.providerPayout = BUYER_A;

        vm.prank(BUYER_A);
        vm.expectRevert(QoreLeaseEscrow.InvalidProviderOfferSignature.selector);
        escrow.createRequest(request, signedOffer, signature);
    }

    function test_thirdPartyPayoutCannotOverrideRegisteredNativeProvider() public {
        QoreLeaseEscrow.Request memory request = requestFor(keccak256("third-party-payout"), 10, 0, type(uint32).max);
        QoreLeaseEscrow.ProviderOffer memory offer = offerFor(request, 102);
        uint256 attackerKey = 0xBAD;
        offer.providerPayout = vm.addr(attackerKey);
        bytes memory signature = signOffer(offer, attackerKey);

        vm.prank(BUYER_A);
        bytes32 jobId = escrow.createRequest(request, offer, signature);
        vm.prank(BUYER_A);
        vm.expectRevert(
            abi.encodeWithSelector(QoreLeaseEscrow.ProviderPayoutMismatch.selector, vm.addr(attackerKey), provider)
        );
        escrow.acceptOffer(jobId);

        assertEq(fusd.balanceOf(BUYER_A), 1_000_000_000);
        assertEq(fusd.balanceOf(address(escrow)), 0);
        assertEq(nativeRegistry.totalReserved(), 0);
        assertEq(uint8(_state(jobId)), uint8(QoreLeaseEscrow.JobState.Created));
    }

    function test_invalidProviderOfferSignatureIsRejected() public {
        QoreLeaseEscrow.Request memory request = requestFor(keccak256("invalid-offer-signature"), 10, 0, type(uint32).max);
        QoreLeaseEscrow.ProviderOffer memory offer = offerFor(request, 103);
        vm.prank(BUYER_A);
        vm.expectRevert(QoreLeaseEscrow.InvalidProviderOfferSignature.selector);
        escrow.createRequest(request, offer, hex"01");
    }

    function test_providerOfferCannotBeAcceptedAfterExpiration() public {
        QoreLeaseEscrow.Request memory request = requestFor(keccak256("expired-offer"), 10, 0, type(uint32).max);
        QoreLeaseEscrow.ProviderOffer memory offer = offerFor(request, 104);
        offer.expiration = uint64(block.timestamp + 60);
        bytes memory signature = signOffer(offer, PROVIDER_KEY);

        vm.prank(BUYER_A);
        bytes32 jobId = escrow.createRequest(request, offer, signature);
        vm.warp(block.timestamp + 60);
        vm.prank(BUYER_A);
        vm.expectRevert(QoreLeaseEscrow.ProviderOfferExpired.selector);
        escrow.acceptOffer(jobId);
        assertEq(fusd.balanceOf(BUYER_A), 1_000_000_000);
    }

    function test_providerOfferIsBoundToChainAndVerifyingContract() public {
        QoreLeaseEscrow.Request memory request = requestFor(keccak256("offer-domain"), 10, 0, type(uint32).max);
        QoreLeaseEscrow.ProviderOffer memory offer = offerFor(request, 105);
        bytes memory signature = signOffer(offer, PROVIDER_KEY);

        vm.chainId(block.chainid + 1);
        vm.prank(BUYER_A);
        vm.expectRevert(QoreLeaseEscrow.InvalidProviderOfferSignature.selector);
        escrow.createRequest(request, offer, signature);
        vm.chainId(31_337);

        QoreLeaseEscrow otherEscrow =
            new QoreLeaseEscrow(address(fusd), ADMIN, address(bridge), NATIVE_TARGET, ESCROW_IDENTITY);
        vm.prank(BUYER_A);
        vm.expectRevert(QoreLeaseEscrow.InvalidProviderOfferSignature.selector);
        otherEscrow.createRequest(request, offer, signature);
    }

    function test_providerOfferTermsAndQuantityCannotBeChangedByBuyer() public {
        QoreLeaseEscrow.Request memory request = requestFor(keccak256("offer-terms"), 10, 0, type(uint32).max);
        QoreLeaseEscrow.ProviderOffer memory offer = offerFor(request, 106);
        bytes memory signature = signOffer(offer, PROVIDER_KEY);

        request.providerId = "provider-b";
        vm.prank(BUYER_A);
        vm.expectRevert(QoreLeaseEscrow.ProviderOfferTermsMismatch.selector);
        escrow.createRequest(request, offer, signature);

        request = requestFor(keccak256("offer-slot"), 10, 0, type(uint32).max);
        request.slotId = "slot-2";
        vm.prank(BUYER_A);
        vm.expectRevert(QoreLeaseEscrow.ProviderOfferTermsMismatch.selector);
        escrow.createRequest(request, offer, signature);

        request = requestFor(keccak256("offer-price"), 10, 0, type(uint32).max);
        request.pricePerUnit += 1;
        vm.prank(BUYER_A);
        vm.expectRevert(QoreLeaseEscrow.ProviderOfferTermsMismatch.selector);
        escrow.createRequest(request, offer, signature);

        request = requestFor(keccak256("offer-terms-hash"), 10, 0, type(uint32).max);
        request.termsHash = keccak256("buyer changed terms");
        vm.prank(BUYER_A);
        vm.expectRevert(QoreLeaseEscrow.ProviderOfferTermsMismatch.selector);
        escrow.createRequest(request, offer, signature);

        request = requestFor(keccak256("offer-quantity"), 10, 0, type(uint32).max);
        offer.maxUnits = 9;
        signature = signOffer(offer, PROVIDER_KEY);
        vm.prank(BUYER_A);
        vm.expectRevert(QoreLeaseEscrow.ProviderOfferTermsMismatch.selector);
        escrow.createRequest(request, offer, signature);
    }

    function test_providerOfferAuthorizationIsOneTime() public {
        QoreLeaseEscrow.Request memory requestA = requestFor(keccak256("offer-replay-a"), 10, 0, type(uint32).max);
        QoreLeaseEscrow.ProviderOffer memory offer = offerFor(requestA, 107);
        bytes memory signature = signOffer(offer, PROVIDER_KEY);
        vm.prank(BUYER_A);
        bytes32 jobA = escrow.createRequest(requestA, offer, signature);

        QoreLeaseEscrow.Request memory requestB = requestFor(keccak256("offer-replay-b"), 10, 0, type(uint32).max);
        vm.prank(BUYER_B);
        bytes32 jobB = escrow.createRequest(requestB, offer, signature);

        vm.prank(BUYER_A);
        escrow.acceptOffer(jobA);
        assertTrue(escrow.consumedOffers(escrow.offerDigest(offer)));
        vm.prank(BUYER_B);
        vm.expectRevert(QoreLeaseEscrow.ProviderOfferAlreadyConsumed.selector);
        escrow.acceptOffer(jobB);
        assertEq(fusd.balanceOf(BUYER_B), 1_000_000_000);
        assertEq(nativeRegistry.totalReserved(), 10);
    }

    function test_deliveryReportSignatureIsBoundToChainAndEscrow() public {
        bytes32 jobId = createJob(BUYER_A, keccak256("report-domain"), 10);
        vm.prank(BUYER_A);
        escrow.acceptOffer(jobId);
        QoreLeaseDelivery.Report[2] memory reports = reportsFor(jobId, 10, 10);
        bytes[2] memory signatures = signReports(reports);
        bytes32 originalDigest = escrow.reportDigest(reports[0]);

        vm.chainId(block.chainid + 1);
        assertNotEq(escrow.reportDigest(reports[0]), originalDigest);
        vm.expectPartialRevert(bytes4(keccak256("UnknownMonitor(address)")));
        escrow.submitEvidence(reports, signatures);
        vm.chainId(31_337);

        QoreLeaseEscrow otherEscrow =
            new QoreLeaseEscrow(address(fusd), ADMIN, address(bridge), NATIVE_TARGET, ESCROW_IDENTITY);
        assertNotEq(otherEscrow.reportDigest(reports[0]), originalDigest);
        escrow.submitEvidence(reports, signatures);
        (, , , , , , bool accepted, ) = escrow.getJobStatus(jobId);
        assertTrue(accepted);
    }

    function test_preExecutionCancellationRefundsWithoutPenaltyAndBlocksSettlement() public {
        QoreLeaseEscrow.Request memory request = requestFor(
            keccak256("pre-execution-cancel"), 10, 0, type(uint32).max
        );
        request.startTime = uint64(block.timestamp + 60);
        request.endTime = request.startTime + 600;
        QoreLeaseEscrow.ProviderOffer memory offer = offerFor(request, 108);
        bytes memory signature = signOffer(offer, PROVIDER_KEY);
        vm.prank(BUYER_A);
        bytes32 jobId = escrow.createRequest(request, offer, signature);
        vm.prank(BUYER_A);
        escrow.acceptOffer(jobId);

        vm.prank(BUYER_A);
        escrow.refund(jobId);
        assertEq(fusd.balanceOf(BUYER_A), 1_000_000_000);
        assertEq(fusd.balanceOf(address(escrow)), 0);
        assertEq(escrow.escrowedTotal(), 0);
        assertTrue(nativeRegistry.isReleased(jobId));
        assertEq(nativeRegistry.totalReserved(), 0);
        vm.expectRevert(abi.encodeWithSelector(QoreLeaseEscrow.InvalidState.selector, QoreLeaseEscrow.JobState.Refunded));
        escrow.settle(jobId);
    }

    function test_localOverbookingRejectionRollsBackBuyerBTransfer() public {
        bytes32 jobA = createJob(BUYER_A, keccak256("job-a"), 70);
        vm.prank(BUYER_A);
        escrow.acceptOffer(jobA);
        bytes32 jobB = createJob(BUYER_B, keccak256("job-b"), 50);
        uint256 before = fusd.balanceOf(BUYER_B);

        expectNativeRevert(abi.encodeWithSignature("Error(string)", "insufficient capacity"));
        vm.prank(BUYER_B);
        escrow.acceptOffer(jobB);

        uint256 afterRejection = fusd.balanceOf(BUYER_B);
        uint256 heldInEscrow = fusd.balanceOf(address(escrow));
        uint256 reserved = nativeRegistry.totalReserved();
        assertEq(afterRejection, before, "buyer B fUSD must be unchanged");
        assertEq(heldInEscrow, 70 * PRICE, "escrow must hold only job A funds");
        assertEq(reserved, 70, "native capacity must not overbook");
        (QoreLeaseEscrow.JobState stateB, , , , , , , ) = escrow.getJobStatus(jobB);
        assertEq(uint8(stateB), uint8(QoreLeaseEscrow.JobState.Created), "reverted acceptOffer must leave job Created");

        console2.log("Buyer A booked capacity units:", reserved);
        console2.log(
            "Buyer B's request for 50 units was rejected. Capacity remaining:", nativeRegistry.capacity() - reserved
        );
        console2.log("Buyer B's mock fUSD balance before and after:", before / FUSD_UNIT, afterRejection / FUSD_UNIT);
        console2.log("Mock fUSD held in escrow for Buyer A:", heldInEscrow / FUSD_UNIT);
    }

    // ------------------------------------------------------------ failure paths

    function test_nativeRejectionRevertsEscrow() public {
        bytes32 jobId = createJob(BUYER_A, keccak256("job-a"), 10);
        nativeRegistry.setBehaviour(true, false, false, false, false, false);
        expectNativeRevert(abi.encodeWithSignature("Error(string)", "Native reservation rejected"));
        vm.prank(BUYER_A);
        escrow.acceptOffer(jobId);
        assertEq(fusd.balanceOf(BUYER_A), 1_000_000_000);
        assertEq(fusd.balanceOf(address(escrow)), 0);
    }

    function test_emptyBridgeResponseIsRejected() public {
        bytes32 jobId = createJob(BUYER_A, keccak256("job-a"), 10);
        nativeRegistry.setBehaviour(false, true, false, false, false, false);
        vm.prank(BUYER_A);
        vm.expectRevert(CrossVMBridgeService.EmptyBridgeResponse.selector);
        escrow.acceptOffer(jobId);
        assertEq(fusd.balanceOf(BUYER_A), 1_000_000_000);
    }

    function test_malformedNativeResponseIsRejected() public {
        bytes32 jobId = createJob(BUYER_A, keccak256("job-a"), 10);
        nativeRegistry.setBehaviour(false, false, true, false, false, false);
        vm.prank(BUYER_A);
        vm.expectPartialRevert(CrossVMResponseCodec.MalformedBridgeResponse.selector);
        escrow.acceptOffer(jobId);
        assertEq(fusd.balanceOf(BUYER_A), 1_000_000_000);
    }

    function test_wrongJobOrTermsInResponseIsRejected() public {
        bytes32 jobA = createJob(BUYER_A, keccak256("job-a"), 10);
        nativeRegistry.setBehaviour(false, false, false, true, false, false);
        vm.prank(BUYER_A);
        vm.expectRevert(
            abi.encodeWithSelector(bytes4(keccak256("WrongJobInResponse(bytes32,bytes32)")), jobA, keccak256("wrong-job"))
        );
        escrow.acceptOffer(jobA);

        bytes32 jobB = createJob(BUYER_A, keccak256("job-b"), 10);
        nativeRegistry.setBehaviour(false, false, false, false, true, false);
        vm.prank(BUYER_A);
        vm.expectRevert(
            abi.encodeWithSelector(bytes4(keccak256("TermsMismatch(bytes32,bytes32)")), TERMS, keccak256("wrong-terms"))
        );
        escrow.acceptOffer(jobB);
    }

    function test_highBitsInNativeResponseHeaderAreRejected() public {
        bytes32 jobId = createJob(BUYER_A, keccak256("high-response-version"), 10);
        nativeRegistry.setResponseCorruption(false, true, false);
        vm.prank(BUYER_A);
        vm.expectPartialRevert(CrossVMResponseCodec.MalformedBridgeResponse.selector);
        escrow.acceptOffer(jobId);
        assertEq(fusd.balanceOf(BUYER_A), 1_000_000_000);

        jobId = createJob(BUYER_A, keccak256("high-response-operation"), 10);
        nativeRegistry.setResponseCorruption(false, false, true);
        vm.prank(BUYER_A);
        vm.expectPartialRevert(CrossVMResponseCodec.MalformedBridgeResponse.selector);
        escrow.acceptOffer(jobId);
        assertEq(fusd.balanceOf(address(escrow)), 0);
        assertEq(nativeRegistry.totalReserved(), 0);
    }

    function test_settlementRejectsNativeReservationUnitMismatch() public {
        bytes32 jobId = createJob(BUYER_A, keccak256("settlement-units-mismatch"), 10);
        vm.prank(BUYER_A);
        escrow.acceptOffer(jobId);
        QoreLeaseDelivery.Report[2] memory reports = reportsFor(jobId, 10, 10);
        escrow.submitEvidence(reports, signReports(reports));

        nativeRegistry.setResponseCorruption(true, false, false);
        vm.expectRevert(
            abi.encodeWithSelector(QoreLeaseEscrow.InvalidDeliveredUnits.selector, uint256(11), uint256(10))
        );
        escrow.settle(jobId);
        assertEq(fusd.balanceOf(address(escrow)), 10 * PRICE);
        assertFalse(nativeRegistry.isFinalized(jobId));
        assertEq(uint8(_state(jobId)), uint8(QoreLeaseEscrow.JobState.Reserved));
    }

    function test_duplicateReservationIsRejected() public {
        bytes32 jobId = createJob(BUYER_A, keccak256("job-a"), 10);
        vm.prank(BUYER_A);
        escrow.acceptOffer(jobId);
        vm.expectRevert(abi.encodeWithSelector(bytes4(keccak256("InvalidState(uint8)")), uint8(3)));
        escrow.reserveCapacity(jobId);
        assertEq(nativeRegistry.totalReserved(), 10);
    }

    function test_bridgeFailureIsHandled() public {
        bytes32 jobId = createJob(BUYER_A, keccak256("job-a"), 10);
        bridge.setForceRevert(true);
        expectNativeRevert(abi.encodeWithSignature("Error(string)", "bridge forced failure"));
        vm.prank(BUYER_A);
        escrow.acceptOffer(jobId);
        assertEq(fusd.balanceOf(BUYER_A), 1_000_000_000);
    }

    // ------------------------------------------------------------ evidence / settlement

    function reportsFor(bytes32 jobId, uint32 attempted, uint32 delivered)
        internal view returns (QoreLeaseDelivery.Report[2] memory reports)
    {
        for (uint256 i; i < reports.length; ++i) {
            reports[i] = QoreLeaseDelivery.Report(
                jobId, TERMS, uint64(block.timestamp), uint64(block.timestamp), attempted, delivered, 25, keccak256("results")
            );
        }
    }

    function signReport(QoreLeaseDelivery.Report memory report, uint256 key) internal view returns (bytes memory) {
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(key, escrow.reportDigest(report));
        return abi.encodePacked(r, s, v);
    }

    function signReports(QoreLeaseDelivery.Report[2] memory reports) internal view returns (bytes[2] memory) {
        return [signReport(reports[0], MONITOR_A_KEY), signReport(reports[1], MONITOR_B_KEY)];
    }

    function test_invalidEvidenceCannotTriggerPayment() public {
        bytes32 jobId = createJob(BUYER_A, keccak256("job-a"), 10);
        vm.prank(BUYER_A);
        escrow.acceptOffer(jobId);

        QoreLeaseDelivery.Report[2] memory reports = reportsFor(jobId, 10, 10);
        bytes[2] memory signatures = signReports(reports);
        signatures[1] = hex"01";
        vm.expectRevert(QoreLeaseEscrow.InvalidEvidenceSignature.selector);
        escrow.submitEvidence(reports, signatures);

        vm.expectRevert(abi.encodeWithSignature("EvidenceNotAccepted()"));
        escrow.settle(jobId);
        assertEq(fusd.balanceOf(address(escrow)), 10 * PRICE);
    }

    function test_validSettlementPaysProviderAndBlocksDuplicateSettlement() public {
        bytes32 jobId = createJob(BUYER_A, keccak256("job-a"), 70);
        vm.prank(BUYER_A);
        escrow.acceptOffer(jobId);

        QoreLeaseDelivery.Report[2] memory reports = reportsFor(jobId, 70, 60);
        escrow.settleWithEvidence(reports, signReports(reports));

        (QoreLeaseEscrow.JobState state, , , , , uint256 delivered, bool accepted, ) = escrow.getJobStatus(jobId);
        assertEq(uint8(state), uint8(QoreLeaseEscrow.JobState.Settled));
        assertEq(delivered, 60);
        assertTrue(accepted);
        assertEq(fusd.balanceOf(provider), 60 * PRICE);
        assertEq(fusd.balanceOf(BUYER_A), 1_000_000_000 - 70 * PRICE + 10 * PRICE);
        assertEq(fusd.balanceOf(address(escrow)), 0);
        assertEq(nativeRegistry.totalReserved(), 0);
        assertTrue(nativeRegistry.isFinalized(jobId));

        vm.expectRevert(abi.encodeWithSelector(bytes4(keccak256("InvalidState(uint8)")), uint8(4)));
        escrow.settle(jobId);
    }

    function test_failedSettlementLeavesFundsInEscrow() public {
        bytes32 jobId = createJob(BUYER_A, keccak256("job-a"), 10);
        vm.prank(BUYER_A);
        escrow.acceptOffer(jobId);
        QoreLeaseDelivery.Report[2] memory reports = reportsFor(jobId, 10, 10);
        bytes[2] memory signatures = signReports(reports);
        nativeRegistry.setBehaviour(true, false, false, false, false, false);
        expectNativeRevert(abi.encodeWithSignature("Error(string)", "Native reservation rejected"));
        escrow.settleWithEvidence(reports, signatures);

        assertEq(fusd.balanceOf(address(escrow)), 10 * PRICE);
        assertEq(fusd.balanceOf(provider), 0);
        (QoreLeaseEscrow.JobState state, , , , , , bool accepted, ) = escrow.getJobStatus(jobId);
        assertEq(uint8(state), uint8(QoreLeaseEscrow.JobState.Reserved));
        assertFalse(accepted);
    }

    function test_evidenceRequiresTwoDistinctAuthorizedMonitorsAndAgreement() public {
        bytes32 jobId = createJob(BUYER_A, keccak256("job-a"), 10);
        vm.prank(BUYER_A);
        escrow.acceptOffer(jobId);
        QoreLeaseDelivery.Report[2] memory reports = reportsFor(jobId, 10, 10);
        bytes[2] memory signatures = signReports(reports);
        signatures[1] = signatures[0];
        vm.expectRevert(QoreLeaseEscrow.DuplicateMonitor.selector);
        escrow.submitEvidence(reports, signatures);

        signatures[1] = signReport(reports[1], 0xBAD);
        vm.expectPartialRevert(bytes4(keccak256("UnknownMonitor(address)")));
        escrow.submitEvidence(reports, signatures);

        reports[1].resultsHash = keccak256("different results");
        signatures[1] = signReport(reports[1], MONITOR_B_KEY);
        vm.expectRevert(QoreLeaseEscrow.ConflictingReports.selector);
        escrow.submitEvidence(reports, signatures);
    }

    function test_evidenceCannotBeReplayedOrAcceptedAfterItsWindow() public {
        bytes32 jobA = createJob(BUYER_A, keccak256("job-a"), 10);
        bytes32 jobB = createJob(BUYER_A, keccak256("job-b"), 10);
        vm.startPrank(BUYER_A);
        escrow.acceptOffer(jobA);
        escrow.acceptOffer(jobB);
        vm.stopPrank();

        QoreLeaseDelivery.Report[2] memory reports = reportsFor(jobA, 10, 10);
        bytes[2] memory signatures = signReports(reports);
        escrow.submitEvidence(reports, signatures);
        vm.expectRevert(QoreLeaseEscrow.EvidenceAlreadyAccepted.selector);
        escrow.submitEvidence(reports, signatures);

        reports = reportsFor(jobB, 10, 10);
        vm.expectPartialRevert(bytes4(keccak256("UnknownMonitor(address)")));
        escrow.submitEvidence(reports, signatures);

        signatures = signReports(reports);
        vm.warp(block.timestamp + 600);
        vm.expectRevert(QoreLeaseEscrow.InvalidReportWindow.selector);
        escrow.submitEvidence(reports, signatures);
    }

    function test_failedSlaSetsNativeBreachAndRefundsUndeliveredUnits() public {
        QoreLeaseEscrow.Request memory request = requestFor(keccak256("job-a"), 10, 9_000, 100);
        QoreLeaseEscrow.ProviderOffer memory offer = offerFor(request, 0xA0);
        bytes memory signature = signOffer(offer, PROVIDER_KEY);
        vm.prank(BUYER_A);
        bytes32 jobId = escrow.createRequest(request, offer, signature);
        vm.prank(BUYER_A);
        escrow.acceptOffer(jobId);
        QoreLeaseDelivery.Report[2] memory reports = reportsFor(jobId, 10, 8);
        reports[1].p95LatencyMs = 101;
        escrow.settleWithEvidence(reports, signReports(reports));
        assertTrue(_contains(string(bridge.lastPayload()), '"accepted_breach":true'));
        assertEq(fusd.balanceOf(provider), 8 * PRICE);
        assertEq(fusd.balanceOf(BUYER_A), 1_000_000_000 - 8 * PRICE);
        assertEq(escrow.escrowedTotal(), 0);
    }

    function test_timeoutRefundPenalizesDefaultAndReturnsBuyerFunds() public {
        bytes32 jobId = createJob(BUYER_A, keccak256("job-a"), 20);
        vm.prank(BUYER_A);
        escrow.acceptOffer(jobId);
        vm.warp(block.timestamp + 600 + escrow.TIMEOUT_GRACE_PERIOD());
        escrow.refund(jobId);
        assertEq(fusd.balanceOf(BUYER_A), 1_000_000_000);
        assertEq(fusd.balanceOf(address(escrow)), 0);
        assertEq(nativeRegistry.totalReserved(), 0);
        assertTrue(nativeRegistry.isFinalized(jobId));
        assertFalse(nativeRegistry.isReleased(jobId));
    }

    function test_timeoutCannotFinalizeBeforeGracePeriodAndCannotRepeat() public {
        bytes32 jobId = createJob(BUYER_A, keccak256("job-timeout"), 10);
        vm.prank(BUYER_A);
        escrow.acceptOffer(jobId);
        vm.warp(block.timestamp + 600);
        vm.expectRevert(QoreLeaseEscrow.TimeoutNotReached.selector);
        escrow.finalizeTimeout(jobId);
        vm.warp(block.timestamp + escrow.TIMEOUT_GRACE_PERIOD());
        escrow.finalizeTimeout(jobId);
        vm.expectRevert(abi.encodeWithSelector(bytes4(keccak256("InvalidState(uint8)")), uint8(6)));
        escrow.finalizeTimeout(jobId);
        vm.expectRevert(abi.encodeWithSelector(bytes4(keccak256("InvalidState(uint8)")), uint8(6)));
        escrow.settle(jobId);
    }

    function test_acceptedEvidenceWinsAfterDeadlineAndTimeoutDoesNotSlash() public {
        bytes32 jobId = createJob(BUYER_A, keccak256("job-evidence-cutoff"), 10);
        vm.prank(BUYER_A);
        escrow.acceptOffer(jobId);
        QoreLeaseDelivery.Report[2] memory reports = reportsFor(jobId, 10, 10);
        escrow.submitEvidence(reports, signReports(reports));
        vm.warp(block.timestamp + 600 + escrow.TIMEOUT_GRACE_PERIOD());
        escrow.refund(jobId);
        assertTrue(nativeRegistry.isFinalized(jobId));
        assertFalse(nativeRegistry.isReleased(jobId));
        assertEq(fusd.balanceOf(provider), 10 * PRICE);
        assertEq(fusd.balanceOf(BUYER_A), 1_000_000_000 - 10 * PRICE);
        assertEq(uint8(_state(jobId)), uint8(QoreLeaseEscrow.JobState.Settled));
    }

    function test_timeoutBridgeFailureLeavesEscrowAndReservationActive() public {
        bytes32 jobId = createJob(BUYER_A, keccak256("job-timeout-failure"), 10);
        vm.prank(BUYER_A);
        escrow.acceptOffer(jobId);
        vm.warp(block.timestamp + 600 + escrow.TIMEOUT_GRACE_PERIOD());
        nativeRegistry.setBehaviour(true, false, false, false, false, false);
        expectNativeRevert(abi.encodeWithSignature("Error(string)", "Native reservation rejected"));
        escrow.finalizeTimeout(jobId);
        assertEq(fusd.balanceOf(address(escrow)), 10 * PRICE);
        assertEq(nativeRegistry.totalReserved(), 10);
        assertFalse(nativeRegistry.isFinalized(jobId));
    }

    function test_laterEvmRevertUndoesNativeTimeoutAndPenaltyCall() public {
        bytes32 jobId = createJob(BUYER_A, keccak256("job-timeout-revert"), 10);
        vm.prank(BUYER_A);
        escrow.acceptOffer(jobId);
        vm.warp(block.timestamp + 600 + escrow.TIMEOUT_GRACE_PERIOD());
        RevertingAfterNativeCall harness = new RevertingAfterNativeCall(escrow);
        vm.expectRevert("forced timeout revert");
        harness.timeoutThenRevert(jobId);
        assertEq(nativeRegistry.totalReserved(), 10);
        assertFalse(nativeRegistry.isFinalized(jobId));
        assertEq(fusd.balanceOf(address(escrow)), 10 * PRICE);
        assertEq(uint8(_state(jobId)), uint8(QoreLeaseEscrow.JobState.Reserved));
    }

    function _state(bytes32 jobId) internal view returns (QoreLeaseEscrow.JobState state) {
        (state, , , , , , , ) = escrow.getJobStatus(jobId);
    }

    function test_laterEvmRevertUndoesMockedNativeStateChange() public {
        RevertingAfterNativeCall harness = new RevertingAfterNativeCall(escrow);
        fusd.mint(address(harness), 1_000_000_000);
        vm.prank(address(harness));
        fusd.approve(address(escrow), type(uint256).max);
        bytes32 jobId = createJob(address(harness), keccak256("job-harness"), 30);

        vm.expectRevert("forced later EVM revert");
        harness.acceptThenRevert(jobId);

        assertEq(nativeRegistry.totalReserved(), 0, "native mock state must roll back with EVM revert");
        assertEq(fusd.balanceOf(address(escrow)), 0);
        (QoreLeaseEscrow.JobState state, , , , , , , ) = escrow.getJobStatus(jobId);
        assertEq(uint8(state), uint8(QoreLeaseEscrow.JobState.Created));
    }

    function test_reservePayloadHasValidJsonFormatting() public {
        bytes32 jobId = createJob(BUYER_A, keccak256("job-json-check"), 10);
        vm.recordLogs();
        vm.prank(BUYER_A);
        escrow.acceptOffer(jobId);

        Vm.Log[] memory logs = vm.getRecordedLogs();
        bytes32 dispatchSig = keccak256("Dispatch(string,bytes,address)");
        string memory reserveJson;
        bool found;
        for (uint256 i = 0; i < logs.length; i++) {
            if (logs[i].topics.length > 0 && logs[i].topics[0] == dispatchSig) {
                (string memory op, bytes memory payload, ) = abi.decode(logs[i].data, (string, bytes, address));
                if (keccak256(bytes(op)) == keccak256("reserve")) {
                    reserveJson = string(payload);
                    found = true;
                    break;
                }
            }
        }
        assertTrue(found, "reserve Dispatch log must be emitted");
        assertTrue(_contains(reserveJson, ',"start_time":'), "missing start_time key");
        assertTrue(_contains(reserveJson, ',"end_time":'), "missing end_time key");
        assertTrue(_contains(reserveJson, ',"units":"10"'), "missing valid units field");
        assertFalse(_contains(reserveJson, '","units"'), "stray quote before units corrupts JSON");
    }

    function _contains(string memory source, string memory needle) internal pure returns (bool) {
        bytes memory hay = bytes(source);
        bytes memory nn = bytes(needle);
        if (nn.length > hay.length) return false;
        for (uint256 i = 0; i + nn.length <= hay.length; i++) {
            bool hit = true;
            for (uint256 j = 0; j < nn.length; j++) {
                if (hay[i + j] != nn[j]) {
                    hit = false;
                    break;
                }
            }
            if (hit) return true;
        }
        return false;
    }
}
