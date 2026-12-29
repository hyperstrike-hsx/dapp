// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {ProtocolTypes as T} from "./ProtocolTypes.sol";
import {ProtocolAccess} from "./ProtocolAccess.sol";
import {IndexOracle} from "./IndexOracle.sol";
import {IndexRegistry} from "./IndexRegistry.sol";
import {HsxPriceOracle} from "./HsxPriceOracle.sol";
import {HsxV3Twap, IV3PoolOracle} from "./HsxV3Twap.sol";
import {STRIKEToken} from "./STRIKEToken.sol";
import {StrikeMinter, IHSX} from "./StrikeMinter.sol";
import {MarketFactory} from "./MarketFactory.sol";
import {ProtocolConfig} from "./ProtocolConfig.sol";
import {SettlementManager, SettlementMath} from "./SettlementManager.sol";
import {NativeBinaryMarket} from "./NativeBinaryMarket.sol";
import {FeeVault} from "./FeeVault.sol";
import {IERC20Metadata} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Metadata.sol";

/// Fixed-policy deployment. Only the pause getters exist. All role lookups revert.
/// No transaction can replace the workflow, edit a basket, void a slot or set an outcome.
contract HyperStrikeOracle is IndexOracle {
    bytes32 public immutable pinnedWorkflow;
    bool public constant mintPaused = false;
    bool public constant creationPaused = false;
    bool public constant tradingPaused = false;

    constructor(
        address forwarder_,
        address owner_,
        bytes32 workflowId,
        bytes32[5] memory versions,
        bytes32[5] memory roots,
        bytes32 methodology
    )
        IndexOracle(
            new IndexRegistry(ProtocolAccess(address(this)), versions, roots, methodology),
            forwarder_,
            owner_,
            0x64373638373365326262
        )
    {
        require(forwarder_.code.length > 0 && owner_ != address(0) && workflowId != 0, "CRE identity");
        if (block.chainid == 999) {
            require(forwarder_ == 0x9eF6468C5f37b976E57d52054c693269479A784d, "mainnet forwarder");
        }
        pinnedWorkflow = workflowId;
    }

    function _receive(bytes32 workflowId, bytes calldata report) internal override {
        require(workflowId == pinnedWorkflow, "workflow ID");
        super._receive(workflowId, report);
    }
}

// Second horizon on the same pool. This checks short-term divergence, not venue independence.
contract ShortHsxTwap is HsxV3Twap {
    constructor(HsxV3Twap source)
        HsxV3Twap(source.pool(), source.pool().token1(), source.pool().token0(), source.perpIndex(), source.pxScaleE8())
    {
        require(source.hsxIsToken1(), "pool order");
    }

    function lookback() public pure override returns (uint32) {
        return 10 minutes;
    }
}

contract SettlementOnlyConfig is ProtocolConfig {
    constructor(IERC20Metadata c, IndexOracle o, uint256 cap, address collection)
        ProtocolConfig(c, o, cap, collection)
    {}

    function _validatePrice(T.Definition calldata d, T.Expiry) internal pure override {
        require(
            d.template == T.Template.LEVEL && d.creationReferenceTime == 0 && d.creationReferenceValueE8 == 0,
            "fixed level"
        );
        require(d.thresholdE8 % 1e6 == 0 && d.thresholdE8 < 1e18, "level precision");
    }
}

/// Bootstrap is this contract, with no external setup call or privileged minter.
contract HyperStrikeToken is STRIKEToken {
    HyperStrikeOracle public immutable feed;
    address payable public immutable recipient;

    constructor(HyperStrikeOracle o, address payable treasury) STRIKEToken(address(this)) {
        feed = o;
        recipient = treasury;
        address hsx = 0xAb5DbC5A6070d066697d8e55471877eA4343eCe3;
        HsxV3Twap twap = new HsxV3Twap(
            IV3PoolOracle(0xA92AB5ed3041025B844233b109216c6C3c0bC63c),
            hsx,
            0x5555555555555555555555555555555555555555,
            159,
            10000
        );
        HsxPriceOracle prices = new HsxPriceOracle(o.access(), twap, new ShortHsxTwap(twap));
        minter = address(new StrikeMinter(this, IHSX(hsx), o.access(), prices, treasury));
        emit MinterSet(minter);
    }
}

contract CappedMarket is NativeBinaryMarket {
    function _syncExposure() internal override {
        HyperStrikeMarkets(factory).sync(lockedCollateral);
    }
}

/// The only source of outcomes is the sealed CRE history. Anyone may pay gas to settle.
contract HyperStrikeMarkets is MarketFactory, SettlementMath {
    address[] public allMarkets;
    mapping(address => bool) public registered;
    mapping(address => uint256) public exposure;
    uint256 public totalExposure;
    mapping(uint64 => uint8) private scheduled;

    event Settled(address indexed market, uint192 value, uint8 result);

    constructor(HyperStrikeToken token, address finishes)
        MarketFactory(
            token.feed().access(),
            new SettlementOnlyConfig(
                IERC20Metadata(0xb88339CB7199b77E23DB6E890353E22632Ba630f), token.feed(), 50_000e6, finishes
            ),
            token,
            SettlementManager(address(this)),
            new FeeVault(IERC20Metadata(0xb88339CB7199b77E23DB6E890353E22632Ba630f), token.recipient()),
            address(new CappedMarket())
        )
        SettlementMath(token.feed())
    {}

    function _register(address market) internal override {
        registered[market] = true;
        allMarkets.push(market);
        T.Definition memory d = NativeBinaryMarket(market).definition();
        scheduled[d.resolutionTime] |= bit(d.indexId);
    }

    function bit(bytes32 id) private pure returns (uint8) {
        if (id == keccak256("HS-CS50")) return 1;
        if (id == keccak256("HS-KNIFE20")) return 2;
        if (id == keccak256("HS-GLOVE10")) return 4;
        if (id == keccak256("HS-BLUE20")) return 8;
        require(id == keccak256("HS-CASE20"), "index");
        return 16;
    }

    // One bit per basket, independent of how many markets share that expiry.
    function dueMask(uint64 slot) external view returns (uint8 mask) {
        uint64 expiry = slot / 1 days * 1 days + 16 hours;
        uint64 offset = slot > expiry ? slot - expiry : expiry - slot;
        if (offset != 0 && offset != 300 && offset != 900 && offset != 3600) return 0;
        mask = scheduled[expiry];
        if (mask == 0 || slot < expiry + 900) return mask;
        bytes32[5] memory ids = [
            keccak256("HS-CS50"),
            keccak256("HS-KNIFE20"),
            keccak256("HS-GLOVE10"),
            keccak256("HS-BLUE20"),
            keccak256("HS-CASE20")
        ];
        for (uint256 i; i < ids.length; ++i) {
            uint8 flag = bit(ids[i]);
            if (mask & flag == 0) continue;
            (bool ok,) = windowValue(ids[i], expiry, 300);
            if (!ok && offset == 3600) (ok,) = windowValue(ids[i], expiry, 900);
            if (ok || oracle.at(ids[i], expiry - offset).confidenceBps < 8500) mask &= ~flag;
        }
    }

    function count() external view returns (uint256) {
        return allMarkets.length;
    }

    struct Listing {
        address market;
        address creator;
        T.Definition definition;
    }

    function page(uint256 start, uint256 size) external view returns (Listing[] memory rows) {
        require(size <= 32 && start <= allMarkets.length, "page");
        if (size > allMarkets.length - start) size = allMarkets.length - start;
        rows = new Listing[](size);
        for (uint256 i; i < size; i++) {
            NativeBinaryMarket m = NativeBinaryMarket(allMarkets[start + i]);
            rows[i] = Listing(address(m), m.creator(), m.definition());
        }
    }

    function recent(bytes32 id) external view returns (T.Observation[24] memory rows) {
        uint64 last = oracle.latest(id).observedAt;
        for (uint64 i; i < 24 && last >= 300 * i; i++) {
            rows[i] = oracle.at(id, last - 300 * i);
        }
    }

    function sync(uint256 amount) external {
        require(registered[msg.sender], "market");
        totalExposure = totalExposure - exposure[msg.sender] + amount;
        require(totalExposure <= config.pilotCap(), "aggregate cap");
        exposure[msg.sender] = amount;
    }

    function settle(NativeBinaryMarket market) external {
        require(registered[address(market)], "market");
        (uint192 value, uint8 result) = compute(market);
        market.setState(T.State(result));
        emit Settled(address(market), value, result);
    }
}
