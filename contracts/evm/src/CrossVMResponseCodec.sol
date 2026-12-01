// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title CrossVMResponseCodec
/// @notice Strict decoder for the v2 Native bridge response layout.
/// @dev IMPORTANT: the layout below (eight 32-byte ABI words, no dynamic offset)
///      is the format implemented by `qorelease-registry`'s `wire_response`.
///      The QoreChain Diana precompile's actual passthrough encoding of a
///      CosmWasm `Response.data` is NOT VERIFIED. Until G0-D evidence exists,
///      every consumer must fail closed on length or field mismatch instead of
///      assuming a different encoding. See docs/INTERFACES.md and
///      docs/decisions/ADR-0007-crossvm-response-encoding.md.
library CrossVMResponseCodec {
    uint256 internal constant RESPONSE_BYTES = 8 * 32;
    uint8 internal constant VERSION_2 = 2;

    /// Operation codes shared with the Native contract.
    uint8 internal constant OP_RESERVE = 1;
    uint8 internal constant OP_FINALIZE = 2;
    uint8 internal constant OP_RELEASE = 3;
    uint8 internal constant OP_TIMEOUT = 4;

    struct NativeResult {
        uint8 version;
        uint8 operation;
        bytes32 jobId;
        bytes32 termsHash;
        uint256 reservedUnits;
        uint256 deliveredUnits;
        uint256 availableUnits;
        address providerPayout;
    }

    error MalformedBridgeResponse(uint256 length);
    error UnsupportedResponseVersion(uint8 version);
    error UnexpectedBridgeOperation(uint8 operation);

    function decode(bytes memory data) internal pure returns (NativeResult memory result) {
        if (data.length != RESPONSE_BYTES) {
            revert MalformedBridgeResponse(data.length);
        }
        uint256 versionWord = uint256(word(data, 0));
        uint256 operationWord = uint256(word(data, 1));
        if (versionWord > type(uint8).max || operationWord > type(uint8).max) {
            revert MalformedBridgeResponse(data.length);
        }
        result.version = uint8(versionWord);
        result.operation = uint8(operationWord);
        result.jobId = word(data, 2);
        result.termsHash = word(data, 3);
        result.reservedUnits = uint256(word(data, 4));
        result.deliveredUnits = uint256(word(data, 5));
        result.availableUnits = uint256(word(data, 6));
        bytes32 payoutWord = word(data, 7);
        if (uint256(payoutWord) >> 160 != 0) revert MalformedBridgeResponse(data.length);
        result.providerPayout = address(uint160(uint256(payoutWord)));

        if (result.version != VERSION_2) {
            revert UnsupportedResponseVersion(result.version);
        }
    }

    function decodeOperation(bytes memory data, uint8 expected) internal pure returns (NativeResult memory result) {
        result = decode(data);
        if (result.operation != expected) {
            revert UnexpectedBridgeOperation(result.operation);
        }
    }

    function word(bytes memory data, uint256 index) private pure returns (bytes32 out) {
        uint256 offset = 32 + index * 32;
        assembly ("memory-safe") {
            out := mload(add(data, offset))
        }
    }
}
