// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {ProtocolTypes as T} from "../src/native/ProtocolTypes.sol";

/// What the Keystone forwarder hands a receiver: the test contract plays the forwarder.
library CreReport {
    address internal constant OWNER = address(0xC0FFEE);
    bytes10 internal constant NAME = bytes10("6873696e64");
    bytes32 internal constant WORKFLOW_ID = keccak256("workflow");

    function metadata(address owner, bytes10 name) internal pure returns (bytes memory) {
        return abi.encodePacked(WORKFLOW_ID, name, owner, bytes2(0x0001));
    }

    function metadata() internal pure returns (bytes memory) {
        return metadata(OWNER, NAME);
    }

    function single(T.Observation memory o) internal pure returns (bytes memory) {
        T.Observation[] memory batch = new T.Observation[](1);
        batch[0] = o;
        return abi.encode(batch);
    }

    /// The HSX/USD reference report HsxCreReference accepts.
    function hsx(uint192 usdE8, uint64 observedAt) internal pure returns (bytes memory) {
        return abi.encode(usdE8, observedAt);
    }
}
