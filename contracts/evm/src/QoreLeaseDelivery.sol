// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

library QoreLeaseDelivery {
    struct Report {
        bytes32 jobId;
        bytes32 termsHash;
        uint64 observedFrom;
        uint64 observedTo;
        uint32 attemptedUnits;
        uint32 deliveredUnits;
        uint32 p95LatencyMs;
        bytes32 resultsHash;
    }

    bytes32 private constant DOMAIN_TYPE = keccak256(
        "EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"
    );
    bytes32 private constant REPORT_TYPE = keccak256(
        "DeliveryReport(bytes32 jobId,bytes32 termsHash,uint64 observedFrom,uint64 observedTo,uint32 attemptedUnits,uint32 deliveredUnits,uint32 p95LatencyMs,bytes32 resultsHash)"
    );
    uint256 private constant HALF_CURVE_ORDER =
        0x7fffffffffffffffffffffffffffffff5d576e7357a4501ddfe92f46681b20a0;

    function digest(Report calldata report) internal view returns (bytes32) {
        bytes32 domain = keccak256(abi.encode(DOMAIN_TYPE, keccak256("QoreLease"), keccak256("1"), block.chainid, address(this)));
        return keccak256(abi.encodePacked("\x19\x01", domain, keccak256(abi.encode(REPORT_TYPE, report))));
    }

    function recover(bytes32 reportDigest, bytes calldata signature) internal pure returns (address) {
        if (signature.length != 65) return address(0);
        bytes32 r;
        bytes32 s;
        uint8 v;
        assembly ("memory-safe") {
            r := calldataload(signature.offset)
            s := calldataload(add(signature.offset, 32))
            v := byte(0, calldataload(add(signature.offset, 64)))
        }
        if (uint256(s) > HALF_CURVE_ORDER || (v != 27 && v != 28)) return address(0);
        return ecrecover(reportDigest, v, r, s);
    }
}
