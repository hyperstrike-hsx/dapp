// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {IndexRegistry} from "./IndexRegistry.sol";
import {CreReceiver} from "./CreReceiver.sol";
import {ProtocolTypes as T} from "./ProtocolTypes.sol";

/// Observations arrive as Chainlink CRE reports. The workflow's DON nodes each read the
/// independent reporter hosts, take the median per index and agree on it; the Keystone forwarder
/// verifies the DON's signatures and calls onReport. This contract accepts nothing else.
contract IndexOracle is CreReceiver {
    // Reporter calculation, DON consensus and inclusion must all fit in here. Slots can never be
    // back-filled, so this is deliberately generous relative to the five-minute cadence.
    uint256 public constant PUBLICATION_WINDOW = 240;
    IndexRegistry public immutable registry;
    mapping(bytes32 => T.Observation) private latestObservation;
    mapping(bytes32 => mapping(uint64 => T.Observation)) private observations;

    event Published(
        bytes32 indexed indexId, uint64 indexed observedAt, uint64 sequence, bytes32 workflowId, uint192 valueE8, uint32 confidenceBps
    );
    /// An observation inside an otherwise valid report that was not recorded, and why.
    event Skipped(bytes32 indexed indexId, uint64 indexed observedAt, string reason);

    constructor(IndexRegistry r, address forwarder_, address owner_, bytes10 name_)
        CreReceiver(r.access(), forwarder_, owner_, name_)
    {
        registry = r;
    }

    /// report = abi.encode(Observation[]). One report carries every index of a slot, and an
    /// observation that fails its checks is skipped so that it cannot block the others. A report
    /// shaped for another receiver (two static words) does not decode as an array and reverts.
    function _receive(bytes32 workflowId, bytes calldata report) internal virtual override {
        T.Observation[] memory batch = abi.decode(report, (T.Observation[]));
        require(batch.length > 0 && batch.length <= 5, "batch");
        for (uint256 i; i < batch.length; i++) {
            T.Observation memory o = batch[i];
            string memory reason = _reject(o);
            if (bytes(reason).length > 0) {
                emit Skipped(o.indexId, o.observedAt, reason);
                continue;
            }
            latestObservation[o.indexId] = o;
            observations[o.indexId][o.observedAt] = o;
            emit Published(o.indexId, o.observedAt, o.sequence, workflowId, o.valueE8, o.confidenceBps);
        }
    }

    function _reject(T.Observation memory o) private view returns (string memory) {
        if (
            !registry.canonical(o.indexId) || o.versionId == bytes32(0)
                || registry.versionAt(o.indexId, o.observedAt) != o.versionId
                || registry.compositionAt(o.indexId, o.observedAt) != o.constituentRoot
        ) return "index/version";
        if (
            o.valueE8 == 0 || o.confidenceBps > 10000 || o.constituentRoot == bytes32(0)
                || o.sourceDataRoot == bytes32(0)
        ) return "observation";
        if (
            o.observedAt > block.timestamp || block.timestamp - o.observedAt > PUBLICATION_WINDOW
                || o.observedAt % 300 != 0
        ) return "cadence/freshness";
        if (
            o.sequence <= latestObservation[o.indexId].sequence
                || o.observedAt <= latestObservation[o.indexId].observedAt
        ) return "replay";
        return "";
    }

    function latest(bytes32 indexId) external view returns (T.Observation memory) {
        return latestObservation[indexId];
    }

    function at(bytes32 indexId, uint64 timestamp) external view returns (T.Observation memory) {
        return observations[indexId][timestamp];
    }
}
