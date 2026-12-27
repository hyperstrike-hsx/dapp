// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {RangeFinishes} from "../src/RangeFinishes.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {IERC20Metadata} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Metadata.sol";
import {ProtocolTypes as T} from "../src/native/ProtocolTypes.sol";
import {ProtocolAccess} from "../src/native/ProtocolAccess.sol";
import {IndexRegistry} from "../src/native/IndexRegistry.sol";
import {CreReport} from "./CreReport.sol";
import {IndexOracle} from "../src/native/IndexOracle.sol";
import {ProtocolConfig} from "../src/native/ProtocolConfig.sol";
import {STRIKEToken} from "../src/native/STRIKEToken.sol";
import {StrikeMinter, IHSX} from "../src/native/StrikeMinter.sol";
import {HsxPriceOracle, IHsxTwap} from "../src/native/HsxPriceOracle.sol";
import {NativeBinaryMarket} from "../src/native/NativeBinaryMarket.sol";
import {MarketFactory} from "../src/native/MarketFactory.sol";
import {SettlementManager} from "../src/native/SettlementManager.sol";
import {FeeVault} from "../src/native/FeeVault.sol";
import {Clones} from "@openzeppelin/contracts/proxy/Clones.sol";

interface VmNative {
    function warp(uint256) external;
    function addr(uint256) external returns (address);
    function sign(uint256, bytes32) external returns (uint8, bytes32, bytes32);
    function prank(address) external;
    function startPrank(address) external;
    function stopPrank() external;
    function deal(address, uint256) external;
    function expectRevert() external;
    function computeCreateAddress(address, uint256) external pure returns (address);
    function getNonce(address) external view returns (uint64);
}

contract PilotCollateral is ERC20 {
    constructor() ERC20("Pilot USD", "PUSD") {}

    function decimals() public pure override returns (uint8) {
        return 6;
    }

    function mint(address a, uint256 v) external {
        _mint(a, v);
    }
}

contract PreviousFinishes {
    uint256 public constant FAMILIES = 22;
    mapping(address => uint256) public familyCount;

    function setCount(address wallet, uint256 count) external {
        familyCount[wallet] = count;
    }
}

contract NativeProtocolTest {
    VmNative vm = VmNative(address(uint160(uint256(keccak256("hevm cheat code")))));
    ProtocolAccess access;
    IndexRegistry registry;
    IndexOracle oracle;
    ProtocolConfig config;
    RangeFinishes collection;
    STRIKEToken strike;
    PilotCollateral usd;
    FeeVault fees;
    SettlementManager settlement;
    MarketFactory factory;
    address alice = address(0xA11CE);
    address treasury = address(0x777);
    bytes32 indexId = keccak256("HS-CS50");
    bytes32 versionId = keccak256("v1");
    uint64 seq;

    function setUp() public {
        vm.warp(1790341200);
        access = new ProtocolAccess(address(this));
        access.grantRole(access.ORACLE_ADMIN_ROLE(), address(this));
        access.grantRole(access.PAUSER_ROLE(), address(this));
        access.grantRole(access.RESOLUTION_ROLE(), address(this));
        bytes32[5] memory ids = [versionId, versionId, versionId, versionId, versionId];
        bytes32 c = keccak256("composition");
        registry = new IndexRegistry(access, ids, [c, c, c, c, c], keccak256("methodology"));
        oracle = new IndexOracle(registry, address(this), CreReport.OWNER, CreReport.NAME);
        publish(uint64(block.timestamp), 1000e8, 9800);
        usd = new PilotCollateral();
        collection = new RangeFinishes(payable(treasury));
        config = new ProtocolConfig(IERC20Metadata(address(usd)), oracle, 100000e6, address(collection));
        strike = new STRIKEToken(address(this));
        strike.setMinter(address(this));
        strike.mint(alice, 100e18);
        fees = new FeeVault(usd, treasury);
        settlement = new SettlementManager(oracle, access, payable(treasury));
        factory = new MarketFactory(access, config, strike, settlement, fees, address(new NativeBinaryMarket()));
        usd.mint(alice, 1_000_000e6);
        vm.startPrank(alice);
        strike.approve(address(factory), type(uint256).max);
        usd.approve(address(factory), type(uint256).max);
        vm.stopPrank();
    }

    function publish(uint64 at_, uint192 value, uint32 confidence) private {
        vm.warp(at_);
        seq++;
        T.Observation memory o = T.Observation(
            indexId, versionId, at_, value, confidence, keccak256("composition"), keccak256("sources"), seq
        );
        oracle.onReport(CreReport.metadata(), CreReport.single(o));
    }

    function definition() private view returns (T.Definition memory) {
        uint64 t = config.expiry(T.Expiry.DAILY, block.timestamp);
        return T.Definition(
            T.Template.LEVEL, indexId, T.Direction.UP, 1000e8, 0, 0, t - 900, t, config.SETTLEMENT_POLICY()
        );
    }

    function createMarket() private returns (NativeBinaryMarket m) {
        T.Definition memory d = definition();
        vm.prank(alice);
        m = NativeBinaryMarket(factory.create(d, T.Expiry.DAILY, 1000e6));
        vm.prank(alice);
        usd.approve(address(m), type(uint256).max);
    }

    function resolve(NativeBinaryMarket m, uint192 price) private {
        T.Definition memory d = m.definition();
        publish(d.resolutionTime - 300, price, 9500);
        publish(d.resolutionTime, price, 9500);
        publish(d.resolutionTime + 300, price, 9500);
        vm.warp(block.timestamp + 240); // the oracle publication window must have closed
        settlement.propose(m);
        vm.warp(block.timestamp + 1 hours);
        settlement.finalize(m);
    }

    function mintFamily(uint256 id) private {
        vm.prank(alice);
        collection.mint{value: 1 ether}(id);
    }

    function testWalletFeeTiersAndExecution() public {
        NativeBinaryMarket m = createMarket();
        vm.deal(alice, 24 ether);
        uint8[25] memory rates = [20,19,19,18,18,18,16,16,16,16,14,14,14,14,12,12,12,12,10,10,10,10,10,10,10];
        for (uint256 i; i <= 24; i++) {
            if (i != 0) mintFamily(i);
            (,, uint256 fee, uint256 bps, uint256 count, bool enabled) = m.quoteFor(alice, true, 1, 10001);
            require(enabled && count == i && bps == rates[i] && fee == bps + 1, "tier/rounding");
        }
        (,, uint256 base) = m.quoteBuy(1, 100e6);
        require(base == 200000, "preview cannot change caller rate");
        (uint256 expected, uint256 net, uint256 buyFee,,,) = m.quoteFor(alice, true, 1, 100e6);
        vm.startPrank(alice);
        uint64 deadline = uint64(block.timestamp + 1);
        uint256 bought = m.buy(1, 100e6, expected, deadline);
        require(bought == expected && buyFee == 100000 && m.lockedCollateral() == 1000e6 + net);
        (uint256 output, uint256 merged, uint256 sellFee) = m.quoteSell(1, bought);
        require(sellFee == (merged + 999) / 1000 && output == merged - sellFee, "discounted sell");
        require(m.sell(1, bought, output, deadline) == output);
        vm.stopPrank();
        require(m.lockedCollateral() == 1000e6 + net - merged);
        require(usd.balanceOf(address(m)) == m.lockedCollateral());
        require(fees.accrued(alice) == buyFee * 3 / 10 + sellFee * 3 / 10);
        require(fees.accrued(treasury) == buyFee + sellFee - fees.accrued(alice));
    }

    function testExistingCollectionKeepsItsOwnFamilyLimit() public {
        PreviousFinishes previous = new PreviousFinishes();
        ProtocolConfig legacy = new ProtocolConfig(IERC20Metadata(address(usd)), oracle, 100000e6, address(previous));
        previous.setCount(alice, 22);
        (uint256 rate, uint256 count, bool enabled) = legacy.tradingFee(alice);
        require(rate == 10 && count == 22 && enabled);
        previous.setCount(alice, 23);
        vm.expectRevert();
        legacy.tradingFee(alice);
    }

    function testFlatFeeDeployment() public {
        ProtocolConfig flat = new ProtocolConfig(IERC20Metadata(address(usd)), oracle, 100000e6, address(0));
        (uint256 rate, uint256 count, bool enabled) = flat.tradingFee(alice);
        require(rate == 20 && count == 0 && !enabled);
    }

    function testExactCreationBurnAndUniqueness() public {
        uint256 supply = strike.totalSupply();
        NativeBinaryMarket m = createMarket();
        require(strike.totalSupply() == supply - 1e18, "burn");
        require(factory.markets(m.marketKey()) == address(m), "registry");
        T.Definition memory d = definition();
        vm.startPrank(alice);
        vm.expectRevert();
        factory.create(d, T.Expiry.DAILY, 1000e6);
        vm.stopPrank();
        require(strike.totalSupply() == supply - 1e18, "reverted burn");
    }

    function testRevertedSeedRollsBackBurn() public {
        T.Definition memory d = definition();
        uint256 supply = strike.totalSupply();
        vm.startPrank(alice);
        usd.approve(address(factory), 0);
        vm.expectRevert();
        factory.create(d, T.Expiry.DAILY, 1000e6);
        vm.stopPrank();
        require(strike.totalSupply() == supply, "atomic burn");
        require(factory.markets(T.key(d)) == address(0), "atomic registry");
    }

    function testRejectsConstituentAndArbitraryStrike() public {
        T.Definition memory d = definition();
        d.indexId = keccak256("AWP Dragon Lore");
        vm.startPrank(alice);
        vm.expectRevert();
        factory.create(d, T.Expiry.DAILY, 1000e6);
        d.indexId = indexId;
        d.thresholdE8 = 100012345678;
        vm.expectRevert();
        factory.create(d, T.Expiry.DAILY, 1000e6);
        vm.stopPrank();
    }

    function testNoTradeAfterLockAndPauseDoesNotPreventRedemption() public {
        NativeBinaryMarket m = createMarket();
        vm.prank(alice);
        m.buy(0, 100e6, 1, uint64(block.timestamp + 60));
        T.Definition memory d = m.definition();
        vm.warp(d.tradeCloseTime);
        vm.startPrank(alice);
        vm.expectRevert();
        m.buy(0, 1e6, 1, uint64(block.timestamp + 60));
        vm.stopPrank();
        resolve(m, 1100e8);
        access.pause(true, true, true);
        uint256 balance = usd.balanceOf(alice);
        vm.prank(alice);
        uint256 payout = m.redeem();
        require(usd.balanceOf(alice) == balance + payout, "payout");
        vm.startPrank(alice);
        vm.expectRevert();
        m.redeem();
        vm.stopPrank();
        vm.expectRevert();
        settlement.finalize(m);
    }

    function testInvalidRedemptionPreservesCompleteSetBacking() public {
        NativeBinaryMarket m = createMarket();
        vm.startPrank(alice);
        m.buy(0, 100e6, 1, uint64(block.timestamp + 60));
        m.buy(1, 75e6, 1, uint64(block.timestamp + 60));
        vm.stopPrank();
        T.Definition memory d = m.definition();
        vm.warp(d.resolutionTime + 1 days);
        settlement.propose(m);
        vm.warp(block.timestamp + 1 hours);
        settlement.finalize(m);
        require(m.state() == T.State.INVALID, "invalid");
        uint256 expected = (m.balanceOf(alice, 0) + m.balanceOf(alice, 1)) / 2;
        vm.prank(alice);
        require(m.redeem() == expected, "half payout");
        vm.prank(alice);
        m.redeemPool();
        require(m.totalClaims(0) == 0 && m.totalClaims(1) == 0, "liability zero");
        m.sweepDust();
        require(usd.balanceOf(address(m)) == 0, "dust");
    }

    function testFeesCannotTouchBackingAndClaimsArePullBased() public {
        NativeBinaryMarket m = createMarket();
        vm.prank(alice);
        m.buy(0, 100e6, 1, uint64(block.timestamp + 60));
        require(fees.accrued(alice) == 60000, "creator 30%");
        require(fees.accrued(treasury) == 140000, "protocol 70%");
        uint256 backing = usd.balanceOf(address(m));
        vm.prank(alice);
        fees.claim();
        require(usd.balanceOf(address(m)) == backing, "backing separated");
        vm.startPrank(alice);
        vm.expectRevert();
        fees.claim();
        vm.stopPrank();
    }

    function testFuzzBuySellSolvency(uint64 raw, uint8 sideRaw) public {
        NativeBinaryMarket m = createMarket();
        uint256 amount = uint256(raw) % 200e6 + 2;
        uint8 side = sideRaw % 2;
        uint256 beforeBalance = usd.balanceOf(alice);
        vm.startPrank(alice);
        uint256 tokens = m.buy(side, amount, 1, uint64(block.timestamp + 60));
        require(m.reserve(0) * m.reserve(1) >= 1000e6 * 1000e6, "k decreases");
        if (tokens > 5) m.sell(side, tokens, 1, uint64(block.timestamp + 60));
        vm.stopPrank();
        require(usd.balanceOf(alice) <= beforeBalance, "printed collateral");
        require(usd.balanceOf(address(m)) >= m.liability(), "solvency");
    }

    function testOracleAcceptsOnlyItsForwarderAndWorkflow() public {
        T.Observation memory o = oracle.latest(indexId);
        o.observedAt += 300;
        o.sequence++;
        o.valueE8 = 1234e8;
        vm.warp(o.observedAt);
        bytes memory report = CreReport.single(o);
        vm.prank(alice);
        vm.expectRevert();
        oracle.onReport(CreReport.metadata(), report);
        vm.expectRevert(); // another owner's workflow on the same DON
        oracle.onReport(CreReport.metadata(alice, CreReport.NAME), report);
        vm.expectRevert(); // the owner's other workflow
        oracle.onReport(CreReport.metadata(CreReport.OWNER, bytes10("0000000000")), report);
        vm.expectRevert(); // no metadata while an owner is pinned
        oracle.onReport("", report);
        vm.expectRevert(); // the same workflow's HSX reference report is not an index report
        oracle.onReport(CreReport.metadata(), CreReport.hsx(1886, o.observedAt));
        require(oracle.latest(indexId).valueE8 == 1000e8, "recorded");
        oracle.onReport(CreReport.metadata(), report);
        require(oracle.latest(indexId).valueE8 == 1234e8 && oracle.at(indexId, o.observedAt).sequence == o.sequence, "not recorded");
        require(oracle.supportsInterface(0x805f2132) && oracle.supportsInterface(0x01ffc9a7), "erc165");
        vm.prank(alice);
        vm.expectRevert();
        oracle.setWorkflow(alice, alice, bytes10(0));
        oracle.setWorkflow(alice, CreReport.OWNER, bytes10(0));
        vm.expectRevert();
        oracle.onReport(CreReport.metadata(), report);
    }

    function testOracleSkipsReplayAndStaleWithoutBlockingTheBatch() public {
        T.Observation memory replayed = oracle.latest(indexId);
        uint64 next = replayed.observedAt + 300;
        vm.warp(next);
        T.Observation[] memory batch = new T.Observation[](3);
        batch[0] = replayed; // same slot and sequence again
        batch[1] = T.Observation(keccak256("HS-KNIFE20"), versionId, next, 2000e8, 9700, keccak256("composition"), keccak256("sources"), 1);
        batch[2] = T.Observation(keccak256("HS-GLOVE10"), versionId, next - 300, 3000e8, 9700, keccak256("composition"), keccak256("sources"), 1);
        vm.warp(next + 200); // batch[2] is now 500 s old: outside the publication window
        oracle.onReport(CreReport.metadata(), abi.encode(batch));
        require(oracle.latest(indexId).observedAt == replayed.observedAt, "replay recorded");
        require(oracle.latest(keccak256("HS-KNIFE20")).valueE8 == 2000e8, "valid observation blocked");
        require(oracle.latest(keccak256("HS-GLOVE10")).valueE8 == 0, "stale recorded");
        vm.expectRevert();
        oracle.onReport(CreReport.metadata(), abi.encode(new T.Observation[](0)));
    }

    function testUnsafeConfidenceBlocksCreation() public {
        publish(uint64(block.timestamp + 300), 1000e8, 7400);
        T.Definition memory d = definition();
        vm.startPrank(alice);
        vm.expectRevert();
        factory.create(d, T.Expiry.DAILY, 1000e6);
        vm.stopPrank();
    }

    function testSettlementIsTheMedianSoOneBadPrintCannotFlipTheResult() public {
        NativeBinaryMarket m = createMarket(); // LEVEL UP 1000
        T.Definition memory d = m.definition();
        publish(d.resolutionTime - 300, 1010e8, 9500);
        publish(d.resolutionTime, 100e8, 9500); // one manipulated slot
        publish(d.resolutionTime + 300, 1020e8, 9500);
        vm.warp(block.timestamp + 240);
        (bool ok, uint192 v) = settlement.windowValue(indexId, d.resolutionTime, 300);
        require(ok && v == 1010e8, "median");
        settlement.propose(m);
        vm.warp(block.timestamp + 1 hours);
        settlement.finalize(m);
        require(m.state() == T.State.RESOLVED_YES, "bad print decided the market");
    }

    function testEarlyFinalityAndChallengeBond() public {
        NativeBinaryMarket m = createMarket();
        vm.expectRevert();
        settlement.propose(m);
        T.Definition memory d = m.definition();
        publish(d.resolutionTime - 300, 1100e8, 9500);
        publish(d.resolutionTime, 1100e8, 9500);
        publish(d.resolutionTime + 300, 1100e8, 9500);
        vm.warp(block.timestamp + 240); // the oracle publication window must have closed
        settlement.propose(m);
        vm.expectRevert();
        settlement.finalize(m);
        vm.deal(alice, 1 ether);
        vm.prank(alice);
        settlement.challenge{value: 0.1 ether}(m, 0, keccak256("evidence"));
        // Absolute times: via-IR may cache block.timestamp across warps within one function.
        vm.warp(uint256(d.resolutionTime) + 2 hours);
        vm.expectRevert();
        settlement.finalize(m);
        settlement.adjudicate(m, false, keccak256("report"));
        vm.warp(uint256(d.resolutionTime) + 4 hours);
        settlement.finalize(m);
        require(m.state() == T.State.RESOLVED_YES, "final");
        require(settlement.bondRefund(treasury) == 0.1 ether, "slashed bond");
    }

    function testFallbackCanBridgeMissingPrimaryObservation() public {
        NativeBinaryMarket m = createMarket();
        T.Definition memory d = m.definition();
        publish(d.resolutionTime - 900, 1000e8, 9500);
        publish(d.resolutionTime, 1100e8, 9500);
        publish(d.resolutionTime + 900, 1200e8, 9500);
        vm.warp(block.timestamp + 240); // the oracle publication window must have closed
        (uint192 value, uint8 result) = settlement.compute(m);
        require(value == 1100e8 && result == uint8(T.State.RESOLVED_YES), "fallback median");
    }

    function testVoidedSlotIsSkippedInsteadOfInvalidatingTheMarket() public {
        NativeBinaryMarket m = createMarket();
        T.Definition memory d = m.definition();
        publish(d.resolutionTime - 900, 1100e8, 9500);
        publish(d.resolutionTime - 300, 1100e8, 9500);
        publish(d.resolutionTime, 9000e8, 9500); // a bad print the resolution committee voids
        publish(d.resolutionTime + 300, 1100e8, 9500);
        publish(d.resolutionTime + 900, 1100e8, 9500);
        vm.warp(uint256(d.resolutionTime) + 900 + 240);
        registry.voidSlots(indexId, d.resolutionTime, d.resolutionTime, keccak256("report"));
        (uint192 value, uint8 result) = settlement.compute(m);
        require(value == 1100e8 && result == uint8(T.State.RESOLVED_YES), "voided slot skipped");
        // A pauser-declared incident no longer rewrites history.
        registry.setIncident(indexId, true, keccak256("incident"));
        (value, result) = settlement.compute(m);
        require(value == 1100e8 && result == uint8(T.State.RESOLVED_YES), "incident is not retroactive");
        vm.prank(alice);
        vm.expectRevert();
        registry.voidSlots(indexId, d.resolutionTime, d.resolutionTime, keccak256("report"));
    }

    function testHourWindowSurvivesAnOracleOutageAtResolution() public {
        NativeBinaryMarket m = createMarket();
        T.Definition memory d = m.definition();
        publish(d.resolutionTime - 3600, 1000e8, 9500);
        publish(d.resolutionTime - 1800, 1100e8, 9500);
        // One hour without any observation around the resolution instant.
        publish(d.resolutionTime + 1800, 1100e8, 9500);
        publish(d.resolutionTime + 3600, 1100e8, 9500);
        vm.expectRevert(); // publication window still open
        settlement.compute(m);
        vm.warp(uint256(d.resolutionTime) + 3600 + 240);
        (uint192 value, uint8 result) = settlement.compute(m);
        require(value == 1100e8 && result == uint8(T.State.RESOLVED_YES), "hour fallback");
    }

    function testPauserCanOnlyPauseAndAdminUnpauses() public {
        address bob = address(0xB0B);
        access.grantRole(access.PAUSER_ROLE(), bob);
        vm.prank(bob);
        access.pause(false, true, false);
        vm.prank(bob);
        access.pause(false, false, false); // cannot clear a flag
        require(access.creationPaused() && !access.tradingPaused(), "sticky");
        vm.prank(bob);
        vm.expectRevert();
        access.unpause(false, true, false);
        access.unpause(false, true, false);
        require(!access.creationPaused(), "admin unpause");
    }

    function testSeedAboveQuarterOfPilotCapIsRejected() public {
        T.Definition memory d = definition();
        vm.prank(alice);
        vm.expectRevert();
        factory.create(d, T.Expiry.DAILY, 25_001e6);
        vm.prank(alice);
        factory.create(d, T.Expiry.DAILY, 25_000e6);
    }

    function testCanonicalCalendar() public view {
        require(config.expiry(T.Expiry.WEEKLY, 1790344500) % 1 days == 16 hours, "UTC");
        require(config.expiry(T.Expiry.MONTHLY, 1832976000) == 1835452800, "leap month");
    }

    function testOracleSkipsUnscheduledComposition() public {
        uint64 next = uint64(block.timestamp + 300);
        vm.warp(next);
        T.Observation memory o=T.Observation(indexId,versionId,next,1000e8,9800,keccak256("unauthorized basket"),keccak256("sources"),seq+1);
        oracle.onReport(CreReport.metadata(), CreReport.single(o));
        require(oracle.latest(indexId).observedAt < next, "unscheduled composition recorded");
    }

    function testGenesisVersionsAreLiveAndLaterVersionsNeedNotice() public {
        require(registry.versionAt(keccak256("HS-CASE20"), uint64(block.timestamp)) == versionId, "genesis");
        require(registry.compositionAt(indexId, uint64(block.timestamp)) == keccak256("composition"), "root");
        IndexRegistry.Version memory v =
            IndexRegistry.Version(keccak256("v2"), uint64(block.timestamp + 6 days), keccak256("m"), keccak256("c2"));
        vm.expectRevert();
        registry.schedule(indexId, v);
        v.activatesAt = uint64(block.timestamp + 7 days);
        registry.schedule(indexId, v);
        require(registry.versionAt(indexId, uint64(block.timestamp + 7 days - 1)) == versionId, "old until activation");
        require(registry.versionAt(indexId, uint64(block.timestamp + 7 days)) == keccak256("v2"), "activated");
        bytes32[5] memory ids = [versionId, versionId, bytes32(0), versionId, versionId];
        bytes32 c = keccak256("composition");
        vm.expectRevert();
        new IndexRegistry(access, ids, [c, c, c, c, c], keccak256("methodology"));
    }

    function testDonationToPredictedMarketAddressCannotBlockCreation() public {
        address predicted = Clones.predictDeterministicAddress(
            factory.marketImplementation(), T.key(definition()), address(factory)
        );
        usd.mint(predicted, 1);
        NativeBinaryMarket m = createMarket();
        require(address(m) == predicted && m.lockedCollateral() == 1000e6, "created despite donation");
        vm.prank(alice);
        m.buy(0, 100e6, 1, uint64(block.timestamp + 60));
        resolve(m, 1100e8);
        vm.prank(alice);
        m.redeem();
        vm.prank(alice);
        m.redeemPool();
        m.sweepDust();
        require(usd.balanceOf(address(m)) == 0 && usd.balanceOf(treasury) >= 1, "donation swept");
    }

    function proposed() private returns (NativeBinaryMarket m) {
        m = createMarket();
        T.Definition memory d = m.definition();
        publish(d.resolutionTime - 300, 1100e8, 9500);
        publish(d.resolutionTime, 1100e8, 9500);
        publish(d.resolutionTime + 300, 1100e8, 9500);
        vm.warp(block.timestamp + 240); // the oracle publication window must have closed
        settlement.propose(m);
        vm.deal(alice, 1 ether);
        vm.prank(alice);
        settlement.challenge{value: 0.1 ether}(m, 0, keccak256("evidence"));
    }

    function testUnadjudicatedChallengeExpiresAndCannotBeRepeated() public {
        NativeBinaryMarket m = proposed();
        uint256 t = block.timestamp;
        vm.warp(t + 3 days - 1);
        vm.expectRevert();
        settlement.expireChallenge(m);
        vm.expectRevert();
        settlement.finalize(m);
        vm.warp(t + 3 days);
        vm.prank(address(0xBEEF)); // permissionless
        settlement.expireChallenge(m);
        require(settlement.bondRefund(treasury) == 0.1 ether, "bond to treasury");
        vm.expectRevert();
        settlement.expireChallenge(m);
        vm.startPrank(alice);
        vm.expectRevert();
        settlement.challenge{value: 0.1 ether}(m, 0, keccak256("again"));
        vm.stopPrank();
        vm.expectRevert(); // fresh one-hour window
        settlement.finalize(m);
        vm.warp(t + 3 days + 1 hours);
        settlement.finalize(m);
        require(m.state() == T.State.RESOLVED_YES, "final");
        vm.prank(treasury);
        settlement.withdrawBond();
        require(treasury.balance == 0.1 ether, "withdrawn");
    }

    function testNoSecondChallengeAfterAdjudication() public {
        NativeBinaryMarket m = proposed();
        settlement.adjudicate(m, true, keccak256("report"));
        require(settlement.bondRefund(alice) == 0.1 ether, "upheld refund");
        vm.startPrank(alice);
        vm.expectRevert();
        settlement.challenge{value: 0.1 ether}(m, 1, keccak256("again"));
        vm.stopPrank();
        vm.expectRevert();
        settlement.expireChallenge(m);
        vm.warp(block.timestamp + 1 hours);
        settlement.finalize(m);
    }

    function testMarketsAreCheapClonesAndCannotBeReinitialized() public {
        NativeBinaryMarket m = createMarket();
        T.Definition memory d = definition();
        vm.expectRevert(); // already initialized by the factory
        m.initialize(d, access, config, fees, address(this), address(this));
        NativeBinaryMarket impl = NativeBinaryMarket(factory.marketImplementation());
        vm.expectRevert(); // implementation is locked
        impl.initialize(d, access, config, fees, address(this), address(this));
        vm.expectRevert();
        impl.seed(1);
        require(address(m).code.length == 45, "EIP-1167 clone");
        require(m.creator() == alice && m.factory() == address(factory) && m.settlement() == address(settlement), "wiring");
        // Creation must fit comfortably inside a 3M-gas HyperEVM small block, wallet buffer included.
        publish(uint64(block.timestamp / 300 * 300 + 300), 1000e8, 9800);
        d = definition();
        d.direction = T.Direction.DOWN;
        vm.prank(alice);
        uint256 g = gasleft();
        factory.create(d, T.Expiry.DAILY, 1000e6);
        require(g - gasleft() < 700_000, "creation gas");
    }
}
