// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {CreReceiver} from "./CreReceiver.sol";
import {ProtocolAccess} from "./ProtocolAccess.sol";
import {IHsxTwap} from "./HsxPriceOracle.sol";

/// HSX/USD reference delivered by the Chainlink CRE workflow: the DON reads the HSX/WHYPE pool's
/// spot price on chain, each node reads Hyperliquid's HYPE mid, and the DON agrees on the median.
/// HsxPriceOracle requires it to agree with the pool's 30-minute TWAP before STRIKE can be minted.
contract HsxCreReference is CreReceiver, IHsxTwap {
    /// DON consensus and inclusion must fit in here.
    uint256 public constant PUBLICATION_WINDOW = 240;

    struct Reference {
        uint192 usdE8;
        uint64 observedAt;
    }

    Reference public latest;

    event ReferencePublished(uint192 usdE8, uint64 observedAt, bytes32 workflowId);

    constructor(ProtocolAccess access_, address forwarder_, address owner_, bytes10 name_)
        CreReceiver(access_, forwarder_, owner_, name_)
    {}

    /// report = abi.encode(uint192 usdE8, uint64 observedAt): exactly two words, which an index
    /// report (a dynamic array) can never be.
    function _receive(bytes32 workflowId, bytes calldata report) internal override {
        require(report.length == 64, "report");
        (uint192 usdE8, uint64 observedAt) = abi.decode(report, (uint192, uint64));
        require(
            usdE8 > 0 && observedAt <= block.timestamp && block.timestamp - observedAt <= PUBLICATION_WINDOW,
            "value/freshness"
        );
        require(observedAt > latest.observedAt, "replay");
        latest = Reference(usdE8, observedAt);
        emit ReferencePublished(usdE8, observedAt, workflowId);
    }

    function consult() external view returns (uint192 usdE8, uint64 observedAt) {
        return (latest.usdE8, latest.observedAt);
    }
}
