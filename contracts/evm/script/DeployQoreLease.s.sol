// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {QoreLeaseEscrow} from "../src/QoreLeaseEscrow.sol";

/// @title DeployQoreLease
/// @notice Deploys QoreLeaseEscrow using explicit environment variables so no
///         addresses or keys are hardcoded.
/// @dev Required env:
///        - FUSD_ADDRESS (address)
///      Optional env:
///        - BRIDGE_ADDRESS (address, default 0x0000000000000000000000000000000000000901)
///        - ADMIN_ADDRESS (address, default tx.origin / broadcaster)
///        - NATIVE_REGISTRY_ADDRESS (string, default "")
///        - ESCROW_NATIVE_IDENTITY (string, default "")
///        - MONITOR_1 (address, default address(0))
///        - MONITOR_2 (address, default address(0))
contract DeployQoreLease is Script {
    address internal constant DIANA_CROSSVM_PRECOMPILE =
        0x0000000000000000000000000000000000000901;

    function run() external returns (QoreLeaseEscrow escrow) {
        address fusd = vm.envAddress("FUSD_ADDRESS");
        address bridge = vm.envOr("BRIDGE_ADDRESS", DIANA_CROSSVM_PRECOMPILE);
        address admin = vm.envOr("ADMIN_ADDRESS", msg.sender);
        string memory nativeRegistry = vm.envOr("NATIVE_REGISTRY_ADDRESS", string(""));
        string memory escrowNativeId = vm.envOr("ESCROW_NATIVE_IDENTITY", string(""));
        address monitor1 = vm.envOr("MONITOR_1", address(0));
        address monitor2 = vm.envOr("MONITOR_2", address(0));

        vm.startBroadcast();
        escrow = new QoreLeaseEscrow(
            fusd,
            admin,
            bridge,
            nativeRegistry,
            escrowNativeId
        );

        if (monitor1 != address(0)) {
            escrow.authorizeMonitor(monitor1, true);
        }
        if (monitor2 != address(0)) {
            escrow.authorizeMonitor(monitor2, true);
        }
        vm.stopBroadcast();

        console2.log("chainId:", block.chainid);
        console2.log("QoreLeaseEscrow:", address(escrow));
        console2.log("fUSD:", fusd);
        console2.log("bridge:", bridge);
        console2.log("admin:", admin);
    }
}
