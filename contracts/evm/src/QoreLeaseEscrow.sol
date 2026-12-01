// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20Like} from "./interfaces/IERC20Like.sol";
import {CrossVMBridgeService} from "./CrossVMBridgeService.sol";
import {CrossVMResponseCodec} from "./CrossVMResponseCodec.sol";
import {QoreLeaseDelivery} from "./QoreLeaseDelivery.sol";
import {QoreLeaseConfig, QoreLeaseMonitorRoles} from "./QoreLeaseConfig.sol";

/// @title QoreLeaseEscrow
/// @notice Buyer-side fUSD escrow with Native capacity reservation and verified
///         delivery settlement through the QoreChain synchronous cross-VM bridge.
///
/// @dev Product invariant enforced here:
///      buyer fUSD can only be committed after the Native registry has accepted the
///      matching capacity commitment, and payout always references the same job id,
///      terms hash and accepted delivery evidence.
///
///      Asset separation: fUSD (buyer payment) lives in this contract only. Provider
///      QOR collateral is deposited into and locked by the Native registry through
///      Native transactions. The EVM side never holds or moves QOR.
///
///      Explicit machine:
///      None -> Created -> Funded -> Reserved -> Settled
///                                        \-> Refunded
contract QoreLeaseEscrow is QoreLeaseConfig, QoreLeaseMonitorRoles {
    using CrossVMBridgeService for address;

    enum JobState {
        None, // 0 unknown job
        Created, // 1 buyer signed terms; no funds committed
        Funded, // 2 fUSD is escrowed; Native capacity not yet accepted
        Reserved, // 3 Native accepted the capacity commitment
        Settled, // 4 evidence accepted, provider paid
        Refunded, // 5 reservation released, buyer refunded
        TimedOut // 6 default failure penalized and buyer refunded
    }

    struct Job {
        bytes32 jobId;
        address buyer;
        address providerPayout;
        bytes32 termsHash;
        bytes32 slotTermsHash; // hash of the published Native slot terms
        string providerId; // Native provider reference
        string slotId; // Native slot reference
        uint64 startTime;
        uint64 endTime;
        uint32 units;
        uint256 pricePerUnit;
        uint256 totalEscrow; // fUSD held for this job
        uint256 escrowPaidOut;
        uint256 escrowRefunded;
        uint256 deliveredUnits;
        bytes32 evidenceHash;
        bool evidenceAccepted;
        bool slaBreached;
        uint16 minSuccessBps;
        uint32 maxP95LatencyMs;
        JobState state;
        uint64 createdAt;
        bytes32 offerHash;
        uint64 offerExpiration;
        uint256 offerChainId;
    }

    struct Request {
        bytes32 salt;
        bytes32 termsHash;
        bytes32 slotTermsHash;
        string providerId;
        string slotId;
        uint64 startTime;
        uint64 endTime;
        uint32 units;
        uint256 pricePerUnit;
        uint16 minSuccessBps;
        uint32 maxP95LatencyMs;
    }

    struct ProviderOffer {
        string providerId;
        string slotId;
        address providerPayout;
        uint256 pricePerUnit;
        uint32 maxUnits;
        bytes32 termsHash;
        bytes32 slotTermsHash;
        uint64 startTime;
        uint64 endTime;
        uint16 minSuccessBps;
        uint32 maxP95LatencyMs;
        uint64 expiration;
        uint256 nonce;
    }

    IERC20Like public immutable fusd;
    uint256 public escrowedTotal;
    bytes32[] public jobIds;

    mapping(bytes32 => Job) internal _jobs;
    mapping(bytes32 => bool) public consumedOffers;
    event RequestCreated(bytes32 indexed jobId, address indexed buyer, bytes32 termsHash, uint32 units);
    event FundsEscrowed(bytes32 indexed jobId, address indexed buyer, uint256 amount);
    event CapacityReserved(bytes32 indexed jobId, uint256 reservedUnits, uint256 availableUnits);
    event EvidenceSubmitted(bytes32 indexed jobId, address monitorA, address monitorB, bytes32 evidenceHash, uint256 deliveredUnits, bool slaBreached);
    event JobSettled(bytes32 indexed jobId, address indexed providerPayout, uint256 providerPaid, uint256 buyerRefunded, uint256 deliveredUnits);
    event JobRefunded(bytes32 indexed jobId, uint256 buyerRefunded);
    event JobTimedOut(bytes32 indexed jobId, uint256 buyerRefunded);
    event MonitorAuthorized(address indexed monitor, bool allowed);

    error InvalidJobId();
    error UnknownJob();
    error NotBuyer();
    error InvalidState(JobState current);
    error SlotWindowInvalid();
    error UnitsZero();
    error PriceZero();
    error ProviderPayoutZero();
    error ProviderPayoutMismatch(address expected, address actual);
    error InvalidProviderOfferSignature();
    error ProviderOfferTermsMismatch();
    error ProviderOfferExpired();
    error ProviderOfferAlreadyConsumed();
    error ProviderOfferWrongChain();
    error TimeoutNotReached();
    error NativeRegistryNotConfigured();
    error BridgeNotConfigured();
    error EscrowBalanceShortfall();
    error WrongJobInResponse(bytes32 expected, bytes32 actual);
    error TermsMismatch(bytes32 expected, bytes32 actual);
    error InvalidDeliveredUnits(uint256 delivered, uint256 reserved);
    error EvidenceAlreadyAccepted();
    error InvalidEvidenceSignature();
    error DuplicateMonitor();
    error ConflictingReports();
    error InvalidReportWindow();
    error InvalidReportMetrics();
    error InvalidServiceLevel();
    error RefundWindowClosed();
    error EvidenceNotAccepted();
    error ZeroAmount();

    uint64 public constant TIMEOUT_GRACE_PERIOD = 1 hours;
    bytes32 private constant EIP712_DOMAIN_TYPEHASH =
        keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)");
    bytes32 private constant PROVIDER_OFFER_TYPEHASH = keccak256(
        "ProviderOffer(string providerId,string slotId,address providerPayout,uint256 pricePerUnit,uint32 maxUnits,bytes32 termsHash,bytes32 slotTermsHash,uint64 startTime,uint64 endTime,uint16 minSuccessBps,uint32 maxP95LatencyMs,uint64 expiration,uint256 nonce)"
    );

    constructor(
        address fusd_,
        address admin_,
        address bridge_,
        string memory nativeRegistry_,
        string memory escrowNativeIdentity_
    ) QoreLeaseConfig(admin_) {
        if (fusd_ == address(0)) revert ZeroAddress();
        if (bridge_ == address(0)) revert ZeroAddress();
        fusd = IERC20Like(fusd_);
        bridgeAddress = bridge_;
        nativeRegistryAddress = nativeRegistry_;
        escrowNativeIdentity = escrowNativeIdentity_;
    }

    // ---------------------------------------------------------------- admin

    function authorizeMonitor(address monitor, bool allowed) external onlyAdmin {
        if (monitor == address(0)) revert ZeroAddress();
        _authorizeMonitor(monitor, allowed);
        emit MonitorAuthorized(monitor, allowed);
    }

    function _authorizeMonitor(address monitor, bool allowed) internal override {
        authorizedMonitor[monitor] = allowed;
    }

    // ---------------------------------------------------------------- request / escrow

    /// @notice Buyer creates a request from a provider-signed, one-time EIP-712 offer.
    function createRequest(
        Request calldata request,
        ProviderOffer calldata offer,
        bytes calldata providerSignature
    ) external returns (bytes32 jobId) {
        if (request.endTime <= request.startTime || request.endTime <= block.timestamp) revert SlotWindowInvalid();
        if (request.units == 0) revert UnitsZero();
        if (request.pricePerUnit == 0) revert PriceZero();
        if (request.minSuccessBps > 10_000) revert InvalidServiceLevel();
        if (offer.expiration <= block.timestamp) revert ProviderOfferExpired();
        if (offer.providerPayout == address(0)) revert ProviderPayoutZero();
        if (
            keccak256(bytes(request.providerId)) != keccak256(bytes(offer.providerId))
                || keccak256(bytes(request.slotId)) != keccak256(bytes(offer.slotId))
                || request.pricePerUnit != offer.pricePerUnit || request.units > offer.maxUnits
                || request.termsHash != offer.termsHash || request.slotTermsHash != offer.slotTermsHash
                || request.startTime != offer.startTime || request.endTime != offer.endTime
                || request.minSuccessBps != offer.minSuccessBps
                || request.maxP95LatencyMs != offer.maxP95LatencyMs
        ) revert ProviderOfferTermsMismatch();

        bytes32 signedOfferHash = _offerDigest(offer);
        address offerSigner = QoreLeaseDelivery.recover(signedOfferHash, providerSignature);
        if (offerSigner == address(0) || offerSigner != offer.providerPayout) {
            revert InvalidProviderOfferSignature();
        }

        jobId = keccak256(abi.encode(address(this), msg.sender, request.salt, signedOfferHash, request.units));
        if (_jobs[jobId].state != JobState.None) revert InvalidJobId();

        Job storage job = _jobs[jobId];
        job.jobId = jobId;
        job.buyer = msg.sender;
        job.providerPayout = offer.providerPayout;
        job.termsHash = request.termsHash;
        job.slotTermsHash = request.slotTermsHash;
        job.providerId = request.providerId;
        job.slotId = request.slotId;
        job.startTime = request.startTime;
        job.endTime = request.endTime;
        job.units = request.units;
        job.pricePerUnit = request.pricePerUnit;
        job.minSuccessBps = request.minSuccessBps;
        job.maxP95LatencyMs = request.maxP95LatencyMs;
        job.state = JobState.Created;
        job.createdAt = uint64(block.timestamp);
        job.offerHash = signedOfferHash;
        job.offerExpiration = offer.expiration;
        job.offerChainId = block.chainid;

        jobIds.push(jobId);
        emit RequestCreated(jobId, msg.sender, request.termsHash, request.units);
    }

    /// @notice Buyer accepts the offer: fUSD is escrowed and Native capacity is
    ///         reserved in the same transaction. A Native rejection reverts both.
    function acceptOffer(bytes32 jobId) external {
        Job storage job = _jobs[jobId];
        if (job.state == JobState.None) revert UnknownJob();
        if (msg.sender != job.buyer) revert NotBuyer();
        if (job.state != JobState.Created) revert InvalidState(job.state);
        if (block.timestamp >= job.endTime) revert SlotWindowInvalid();
        if (block.timestamp >= job.offerExpiration) revert ProviderOfferExpired();
        if (block.chainid != job.offerChainId) revert ProviderOfferWrongChain();
        if (consumedOffers[job.offerHash]) revert ProviderOfferAlreadyConsumed();

        consumedOffers[job.offerHash] = true;
        _escrowFunds(jobId);
        _reserveCapacity(jobId);
    }

    /// @notice EIP-712 digest providers sign for an offer.
    function offerDigest(ProviderOffer calldata offer) external view returns (bytes32) {
        return _offerDigest(offer);
    }

    function _offerDigest(ProviderOffer calldata offer) internal view returns (bytes32) {
        bytes32 domainSeparator = keccak256(
            abi.encode(
                EIP712_DOMAIN_TYPEHASH,
                keccak256("QoreLease"),
                keccak256("1"),
                block.chainid,
                address(this)
            )
        );
        bytes memory offerPrefix = abi.encode(
            PROVIDER_OFFER_TYPEHASH,
            keccak256(bytes(offer.providerId)),
            keccak256(bytes(offer.slotId)),
            offer.providerPayout,
            offer.pricePerUnit,
            offer.maxUnits,
            offer.termsHash
        );
        bytes memory offerSuffix = abi.encode(
            offer.slotTermsHash,
            offer.startTime,
            offer.endTime,
            offer.minSuccessBps,
            offer.maxP95LatencyMs,
            offer.expiration,
            offer.nonce
        );
        bytes32 structHash = keccak256(bytes.concat(offerPrefix, offerSuffix));
        return keccak256(abi.encodePacked("\x19\x01", domainSeparator, structHash));
    }

    /// @notice Reserves Native capacity for an already-escrowed job.
    /// @dev Public for isolated retries; only valid while the job is Funded.
    function reserveCapacity(bytes32 jobId) external {
        _reserveCapacity(jobId);
    }

    function _escrowFunds(bytes32 jobId) internal {
        Job storage job = _jobs[jobId];
        uint256 amount = uint256(job.units) * job.pricePerUnit;
        if (amount == 0) revert ZeroAmount();

        uint256 balanceBefore = fusd.balanceOf(address(this));
        _safeTransferFrom(fusd, job.buyer, address(this), amount);
        // Fail closed on fee-on-transfer / partial-delivery tokens.
        if (fusd.balanceOf(address(this)) - balanceBefore < amount) revert EscrowBalanceShortfall();

        job.totalEscrow = amount;
        escrowedTotal += amount;
        job.state = JobState.Funded;
        emit FundsEscrowed(jobId, job.buyer, amount);
    }

    function _reserveCapacity(bytes32 jobId) internal {
        Job storage job = _jobs[jobId];
        if (job.state == JobState.None) revert UnknownJob();
        if (job.state != JobState.Funded) revert InvalidState(job.state);
        if (block.timestamp >= job.endTime) revert SlotWindowInvalid();
        if (bytes(nativeRegistryAddress).length == 0) revert NativeRegistryNotConfigured();
        if (bridgeAddress == address(0)) revert BridgeNotConfigured();
        if (fusd.balanceOf(address(this)) < job.totalEscrow) revert EscrowBalanceShortfall();

        bytes memory response = CrossVMBridgeService.callNative(bridgeAddress, nativeRegistryAddress, _reservePayload(job));
        CrossVMResponseCodec.NativeResult memory result = CrossVMResponseCodec.decodeOperation(
            response,
            CrossVMResponseCodec.OP_RESERVE
        );

        if (result.jobId != jobId) revert WrongJobInResponse(jobId, result.jobId);
        if (result.termsHash != job.termsHash) revert TermsMismatch(job.termsHash, result.termsHash);
        if (result.reservedUnits != job.units) revert InvalidDeliveredUnits(result.reservedUnits, job.units);
        if (result.providerPayout == address(0)) revert ProviderPayoutZero();
        if (result.providerPayout != job.providerPayout) {
            revert ProviderPayoutMismatch(job.providerPayout, result.providerPayout);
        }
        job.state = JobState.Reserved;
        emit CapacityReserved(jobId, result.reservedUnits, result.availableUnits);
    }

    // ---------------------------------------------------------------- evidence

    function reportDigest(QoreLeaseDelivery.Report calldata report) external view returns (bytes32) {
        return QoreLeaseDelivery.digest(report);
    }

    /// @notice Relay a two-monitor quorum and settle in the same transaction.
    function settleWithEvidence(QoreLeaseDelivery.Report[2] calldata reports, bytes[2] calldata signatures) external {
        _acceptEvidence(reports, signatures);
        settle(reports[0].jobId);
    }

    function submitEvidence(QoreLeaseDelivery.Report[2] calldata reports, bytes[2] calldata signatures) external {
        _acceptEvidence(reports, signatures);
    }

    function _acceptEvidence(QoreLeaseDelivery.Report[2] calldata reports, bytes[2] calldata signatures) private {
        bytes32 jobId = reports[0].jobId;
        Job storage job = _jobs[jobId];
        if (job.state == JobState.None) revert UnknownJob();
        if (job.state != JobState.Reserved) revert InvalidState(job.state);
        if (job.evidenceAccepted) revert EvidenceAlreadyAccepted();
        if (reports[1].attemptedUnits != reports[0].attemptedUnits || reports[1].deliveredUnits != reports[0].deliveredUnits
            || reports[1].resultsHash != reports[0].resultsHash) {
            revert ConflictingReports();
        }
        (address monitorA, bytes32 digestA) = _validateReport(job, reports[0], signatures[0]);
        (address monitorB, bytes32 digestB) = _validateReport(job, reports[1], signatures[1]);
        if (monitorA == monitorB) revert DuplicateMonitor();

        job.deliveredUnits = reports[0].deliveredUnits;
        job.slaBreached = job.deliveredUnits * 10_000 < uint256(job.minSuccessBps) * job.units
            || reports[0].p95LatencyMs > job.maxP95LatencyMs || reports[1].p95LatencyMs > job.maxP95LatencyMs;
        job.evidenceHash = digestA < digestB ? keccak256(abi.encode(digestA, digestB)) : keccak256(abi.encode(digestB, digestA));
        job.evidenceAccepted = true;
        emit EvidenceSubmitted(jobId, monitorA, monitorB, job.evidenceHash, job.deliveredUnits, job.slaBreached);
    }

    function _validateReport(Job storage job, QoreLeaseDelivery.Report calldata report, bytes calldata signature)
        private view returns (address monitor, bytes32 digest)
    {
        if (report.jobId != job.jobId || report.termsHash != job.termsHash) revert ConflictingReports();
        if (block.timestamp >= job.endTime || report.observedFrom < job.startTime
            || report.observedTo < report.observedFrom || report.observedTo > block.timestamp) revert InvalidReportWindow();
        if (report.attemptedUnits == 0 || report.attemptedUnits > job.units
            || report.deliveredUnits > report.attemptedUnits || report.resultsHash == bytes32(0)) {
            revert InvalidReportMetrics();
        }
        digest = QoreLeaseDelivery.digest(report);
        monitor = QoreLeaseDelivery.recover(digest, signature);
        if (monitor == address(0)) revert InvalidEvidenceSignature();
        if (!authorizedMonitor[monitor]) revert UnknownMonitor(monitor);
    }

    // ---------------------------------------------------------------- settlement

    /// @notice Finalizes Native reservation, pays provider and refunds the remainder.
    /// @dev Duplicate settlement is blocked by the state check. If the Native call
    ///      fails or the response is malformed, the whole tx reverts and fUSD stays.
    function settle(bytes32 jobId) public {
        Job storage job = _jobs[jobId];
        if (job.state == JobState.None) revert UnknownJob();
        if (job.state != JobState.Reserved) revert InvalidState(job.state);
        if (!job.evidenceAccepted) revert EvidenceNotAccepted();
        if (bytes(nativeRegistryAddress).length == 0) revert NativeRegistryNotConfigured();
        if (bridgeAddress == address(0)) revert BridgeNotConfigured();

        job.state = JobState.Settled;
        bytes memory response = CrossVMBridgeService.callNative(bridgeAddress, nativeRegistryAddress, _finalizePayload(job));
        CrossVMResponseCodec.NativeResult memory result = CrossVMResponseCodec.decodeOperation(
            response,
            CrossVMResponseCodec.OP_FINALIZE
        );

        if (result.jobId != jobId) revert WrongJobInResponse(jobId, result.jobId);
        if (result.termsHash != job.termsHash) revert TermsMismatch(job.termsHash, result.termsHash);
        if (result.reservedUnits != job.units) revert InvalidDeliveredUnits(result.reservedUnits, job.units);
        if (result.deliveredUnits != job.deliveredUnits) {
            revert InvalidDeliveredUnits(result.deliveredUnits, job.deliveredUnits);
        }

        uint256 providerPaid = job.deliveredUnits * job.pricePerUnit;
        uint256 buyerRefund = job.totalEscrow - providerPaid;

        job.escrowPaidOut = providerPaid;
        job.escrowRefunded = buyerRefund;
        if (escrowedTotal >= providerPaid + buyerRefund) escrowedTotal -= (providerPaid + buyerRefund);

        if (providerPaid > 0) _safeTransfer(fusd, job.providerPayout, providerPaid);
        if (buyerRefund > 0) _safeTransfer(fusd, job.buyer, buyerRefund);
        emit JobSettled(jobId, job.providerPayout, providerPaid, buyerRefund, job.deliveredUnits);
    }

    /// @notice Releases Native reservation and refunds the buyer.
    /// @dev Reserved jobs can be cancelled by the buyer before work begins.
    ///      After endTime, anyone may refund a job that has not settled.
    function refund(bytes32 jobId) external {
        Job storage job = _jobs[jobId];
        if (job.state == JobState.None) revert UnknownJob();
        if (job.state != JobState.Funded && job.state != JobState.Reserved) revert InvalidState(job.state);
        if (job.state == JobState.Reserved && block.timestamp >= job.startTime) {
            if (block.timestamp < uint256(job.endTime) + TIMEOUT_GRACE_PERIOD) revert RefundWindowClosed();
            if (job.evidenceAccepted) {
                settle(jobId);
                return;
            }
            _timeout(jobId, job);
            return;
        }
        if (msg.sender != job.buyer) revert NotBuyer();
        if (bridgeAddress == address(0)) revert BridgeNotConfigured();
        if (bytes(nativeRegistryAddress).length == 0) revert NativeRegistryNotConfigured();

        bool wasReserved = job.state == JobState.Reserved;
        job.state = JobState.Refunded;
        if (wasReserved) {
            bytes memory response = CrossVMBridgeService.callNative(bridgeAddress, nativeRegistryAddress, _releasePayload(job));
            CrossVMResponseCodec.NativeResult memory result = CrossVMResponseCodec.decodeOperation(
                response,
                CrossVMResponseCodec.OP_RELEASE
            );
            if (result.jobId != jobId) revert WrongJobInResponse(jobId, result.jobId);
            if (result.termsHash != job.termsHash) revert TermsMismatch(job.termsHash, result.termsHash);
            if (result.reservedUnits != job.units) {
                revert InvalidDeliveredUnits(result.reservedUnits, job.units);
            }
            if (result.deliveredUnits != 0) revert InvalidDeliveredUnits(result.deliveredUnits, 0);
        }

        uint256 refundAmount = job.totalEscrow - job.escrowRefunded;
        job.escrowRefunded = job.totalEscrow;
        if (escrowedTotal >= refundAmount) escrowedTotal -= refundAmount;
        if (refundAmount > 0) _safeTransfer(fusd, job.buyer, refundAmount);
        emit JobRefunded(jobId, refundAmount);
    }

    /// @notice Resolve a provider default after the evidence cutoff and grace period.
    /// @dev Permissionless trigger; Native authorizes only this escrow and applies the agreed bond penalty.
    function finalizeTimeout(bytes32 jobId) external {
        Job storage job = _jobs[jobId];
        if (job.state == JobState.None) revert UnknownJob();
        if (job.state != JobState.Reserved) revert InvalidState(job.state);
        if (job.evidenceAccepted) revert EvidenceAlreadyAccepted();
        if (block.timestamp < uint256(job.endTime) + TIMEOUT_GRACE_PERIOD) revert TimeoutNotReached();
        _timeout(jobId, job);
    }

    function _timeout(bytes32 jobId, Job storage job) internal {
        if (job.evidenceAccepted) revert EvidenceAlreadyAccepted();
        if (bytes(nativeRegistryAddress).length == 0) revert NativeRegistryNotConfigured();
        if (bridgeAddress == address(0)) revert BridgeNotConfigured();
        job.state = JobState.TimedOut;
        bytes memory response = CrossVMBridgeService.callNative(
            bridgeAddress,
            nativeRegistryAddress,
            bytes(string.concat('{"timeout_reservation":{"job_id":"', CrossVMBridgeService.encodeBytes32(jobId), '"}}'))
        );
        CrossVMResponseCodec.NativeResult memory result = CrossVMResponseCodec.decodeOperation(
            response,
            CrossVMResponseCodec.OP_TIMEOUT
        );
        if (result.jobId != jobId) revert WrongJobInResponse(jobId, result.jobId);
        if (result.termsHash != job.termsHash) revert TermsMismatch(job.termsHash, result.termsHash);
        if (result.reservedUnits != job.units) revert InvalidDeliveredUnits(result.reservedUnits, job.units);
        if (result.deliveredUnits != 0) revert InvalidDeliveredUnits(result.deliveredUnits, 0);
        uint256 refundAmount = job.totalEscrow - job.escrowRefunded;
        job.escrowRefunded = job.totalEscrow;
        if (escrowedTotal >= refundAmount) escrowedTotal -= refundAmount;
        if (refundAmount > 0) _safeTransfer(fusd, job.buyer, refundAmount);
        emit JobRefunded(jobId, refundAmount);
        emit JobTimedOut(jobId, refundAmount);
    }

    // ---------------------------------------------------------------- views

    function getJobStatus(
        bytes32 jobId
    )
        external
        view
        returns (
            JobState state,
            address buyer,
            address providerPayout,
            uint32 units,
            uint256 totalEscrow,
            uint256 deliveredUnits,
            bool evidenceAccepted,
            bytes32 evidenceHash
        )
    {
        Job storage job = _jobs[jobId];
        return (
            job.state,
            job.buyer,
            job.providerPayout,
            job.units,
            job.totalEscrow,
            job.deliveredUnits,
            job.evidenceAccepted,
            job.evidenceHash
        );
    }

    function jobCount() external view returns (uint256) {
        return jobIds.length;
    }

    function jobIdAt(uint256 index) external view returns (bytes32) {
        return jobIds[index];
    }

    // ---------------------------------------------------------------- JSON execute payloads

    /// @dev No caller identity is included: the Native contract authorizes its own
    ///      `info.sender`, never a field supplied inside the JSON payload.
    function _reservePayload(Job storage job) internal view returns (bytes memory) {
        return
            bytes(
                string.concat(
                    '{"reserve":{"job_id":"',
                    CrossVMBridgeService.encodeBytes32(job.jobId),
                    '","provider_id":"',
                    job.providerId,
                    '","slot_id":"',
                    job.slotId,
                    '","start_time":',
                    _toString(job.startTime),
                    ',"end_time":',
                    _toString(job.endTime),
                    ',"units":"',
                    _toString(job.units),
                    '","terms_hash":"',
                    CrossVMBridgeService.encodeBytes32(job.termsHash),
                    '","slot_terms_hash":"',
                    CrossVMBridgeService.encodeBytes32(job.slotTermsHash),
                    '"}}'
                )
            );
    }

    function _finalizePayload(Job storage job) internal view returns (bytes memory) {
        return
            bytes(
                string.concat(
                    '{"finalize":{"job_id":"',
                    CrossVMBridgeService.encodeBytes32(job.jobId),
                    '","terms_hash":"',
                    CrossVMBridgeService.encodeBytes32(job.termsHash),
                    '","delivered_units":"',
                    _toString(job.deliveredUnits),
                    '","accepted_breach":',
                    job.slaBreached ? "true" : "false",
                    '}}'
                )
            );
    }

    function _releasePayload(Job storage job) internal view returns (bytes memory) {
        return
            bytes(
                string.concat(
                    '{"release":{"job_id":"',
                    CrossVMBridgeService.encodeBytes32(job.jobId),
                    '"}}'
                )
            );
    }

    function _toString(uint256 value) internal pure returns (string memory) {
        if (value == 0) return "0";
        uint256 temp = value;
        uint256 digits;
        while (temp != 0) {
            digits++;
            temp /= 10;
        }
        bytes memory buffer = new bytes(digits);
        while (value != 0) {
            digits--;
            buffer[digits] = bytes1(uint8(48 + (value % 10)));
            value /= 10;
        }
        return string(buffer);
    }

    // ---------------------------------------------------------------- ERC-20 safety

    function _safeTransfer(IERC20Like token, address to, uint256 amount) internal {
        (bool ok, bytes memory ret) = address(token).call(abi.encodeWithSelector(token.transfer.selector, to, amount));
        if (!ok || (ret.length != 0 && !_decodeBool(ret))) revert EscrowBalanceShortfall();
    }

    function _safeTransferFrom(IERC20Like token, address from, address to, uint256 amount) internal {
        (bool ok, bytes memory ret) = address(token).call(
            abi.encodeWithSelector(token.transferFrom.selector, from, to, amount)
        );
        if (!ok || (ret.length != 0 && !_decodeBool(ret))) revert EscrowBalanceShortfall();
    }

    function _decodeBool(bytes memory ret) internal pure returns (bool) {
        if (ret.length < 32) return false;
        uint256 value;
        assembly ("memory-safe") {
            value := mload(add(ret, 32))
        }
        return value != 0;
    }
}
