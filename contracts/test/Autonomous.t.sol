// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {ForkRehearsalTest} from "./ForkRehearsal.t.sol";
import {CreReport} from "./CreReport.sol";
import {MockOraclePx} from "./HsxPriceSources.t.sol";
import {ProtocolTypes as T} from "../src/native/ProtocolTypes.sol";
import {NativeBinaryMarket} from "../src/native/NativeBinaryMarket.sol";
import {StrikeMinter} from "../src/native/StrikeMinter.sol";
import {HyperStrikeMarkets, HyperStrikeToken, HyperStrikeOracle} from "../src/native/Autonomous.sol";

contract AutonomousTest is ForkRehearsalTest {
    address constant FORWARDER = 0x9eF6468C5f37b976E57d52054c693269479A784d;

    function write(uint64 slot, uint192 level) internal {
        vm.warp(slot);
        vm.prank(FORWARDER);
        oracle.onReport(
            CreReport.metadata(CreReport.OWNER, 0x64373638373365326262),
            CreReport.single(T.Observation(CS50, VERSION, slot, level, 9500, ROOT, ROOT, ++seq))
        );
    }

    function deployHub() internal returns (HyperStrikeMarkets hub) {
        string memory rpc = vm.envOr("HS_FORK_RPC", string(""));
        if (bytes(rpc).length == 0) {
            vm.skip(true);
            revert();
        }
        vm.createSelectFork(rpc);
        vm.etch(PRECOMPILE, address(new MockOraclePx()).code);
        MockOraclePx(PRECOMPILE).set(597120);
        clock = uint64((block.timestamp / 300 + 1) * 300);
        vm.warp(clock);
        uint256 gas = gasleft();
        HyperStrikeOracle feed = new HyperStrikeOracle(
            FORWARDER,
            CreReport.OWNER,
            CreReport.WORKFLOW_ID,
            [VERSION, VERSION, VERSION, VERSION, VERSION],
            [ROOT, ROOT, ROOT, ROOT, ROOT],
            ROOT
        );
        emit Evidence("oracle gas", gas - gasleft());
        gas = gasleft();
        HyperStrikeToken token = new HyperStrikeToken(feed, treasury);
        emit Evidence("token gas", gas - gasleft());
        gas = gasleft();
        hub = new HyperStrikeMarkets(token, address(0));
        emit Evidence("markets gas", gas - gasleft());
        oracle = feed;
        strike = token;
        minter = StrikeMinter(token.minter());
    }

    function testAutonomousAllIndexes() public {
        HyperStrikeMarkets hub = deployHub();
        uint64 friday = hub.config().expiry(T.Expiry.WEEKLY, clock);
        bytes32[5] memory ids =
            [CS50, keccak256("HS-KNIFE20"), keccak256("HS-GLOVE10"), keccak256("HS-BLUE20"), keccak256("HS-CASE20")];
        (uint256 hsxIn, uint256 hypeIn,) = minter.quote(5e18);
        give(HSX, alice, hsxIn);
        give(USDC, alice, 500e6);
        vm.deal(alice, hypeIn);
        vm.startPrank(alice);
        HSX.approve(address(minter), hsxIn);
        minter.mintStrike{value: hypeIn}(5e18, hsxIn, hypeIn, clock + 60);
        strike.approve(address(hub), 5e18);
        USDC.approve(address(hub), 500e6);
        for (uint256 i; i < 5; ++i) {
            T.Definition memory d = T.Definition(
                T.Template.LEVEL,
                ids[i],
                T.Direction.UP,
                1001e8,
                0,
                0,
                friday - 900,
                friday,
                hub.config().SETTLEMENT_POLICY()
            );
            hub.create(d, T.Expiry.WEEKLY, 100e6);
            require(hub.dueMask(friday) == (1 << (i + 1)) - 1, "due bits");
        }
        vm.stopPrank();
        require(hub.totalExposure() == 500e6);
        for (uint64 slot = friday - 300; slot <= friday + 300; slot += 300) {
            vm.warp(slot);
            require(hub.dueMask(slot) == 31, "all indexes due");
            T.Observation[] memory batch = new T.Observation[](5);
            for (uint256 i; i < 5; ++i) {
                batch[i] = T.Observation(ids[i], VERSION, slot, uint192((999 + i) * 1e8), 9500, ROOT, ROOT, slot / 300);
            }
            vm.prank(FORWARDER);
            oracle.onReport(CreReport.metadata(CreReport.OWNER, 0x64373638373365326262), abi.encode(batch));
        }
        vm.warp(friday + 541);
        require(hub.dueMask(friday + 900) == 0 && hub.dueMask(friday + 3600) == 0, "redundant recovery");
        for (uint256 i; i < 5; ++i) {
            NativeBinaryMarket market = NativeBinaryMarket(hub.allMarkets(i));
            hub.settle(market);
            require(market.state() == (i < 2 ? T.State.RESOLVED_NO : T.State.RESOLVED_YES), "wrong basket");
            vm.prank(alice);
            market.redeemPool();
        }
        require(hub.totalExposure() == 0);
    }

    function testAutonomous() public {
        HyperStrikeMarkets hub = deployHub();
        HyperStrikeToken token = HyperStrikeToken(address(strike));
        HyperStrikeOracle feed = HyperStrikeOracle(address(oracle));
        (uint192 price,) = minter.priceOracle().twap().consult();
        bytes memory metadata = CreReport.metadata(CreReport.OWNER, 0x64373638373365326262);
        vm.expectRevert();
        feed.onReport(metadata, CreReport.hsx(price, clock));
        vm.expectRevert();
        vm.prank(FORWARDER);
        feed.onReport(
            abi.encodePacked(ROOT, bytes10(0x64373638373365326262), CreReport.OWNER), CreReport.hsx(price, clock)
        );
        vm.expectRevert();
        vm.prank(FORWARDER);
        feed.onReport(metadata, CreReport.hsx(price, clock));
        vm.expectRevert();
        feed.setWorkflow(address(this), address(this), bytes10(0));

        mintCapacity();
        give(USDC, alice, 2000e6);
        give(USDC, bob, 1000e6);
        uint64 friday = hub.config().expiry(T.Expiry.WEEKLY, clock);
        require(hub.dueMask(friday) == 0);
        T.Definition memory d = T.Definition(
            T.Template.LEVEL, CS50, T.Direction.UP, 1001e8, 0, 0, friday - 900, friday, hub.config().SETTLEMENT_POLICY()
        );
        vm.startPrank(alice);
        token.approve(address(hub), 2e18);
        USDC.approve(address(hub), 2000e6);
        NativeBinaryMarket m = NativeBinaryMarket(hub.create(d, T.Expiry.WEEKLY, 1000e6));
        vm.expectRevert();
        hub.create(d, T.Expiry.WEEKLY, 1000e6);
        vm.stopPrank();
        require(hub.count() == 1 && hub.totalExposure() == 1000e6 && m.definition().thresholdE8 == 1001e8);
        vm.expectRevert();
        hub.sync(0);
        vm.expectRevert();
        vm.prank(address(m));
        hub.sync(50001e6);
        vm.startPrank(bob);
        USDC.approve(address(m), 100e6);
        uint256 yes = m.buy(0, 100e6, 1, clock + 60);
        m.sell(0, yes / 2, 1, clock + 60);
        yes -= yes / 2;
        vm.stopPrank();
        require(hub.totalExposure() == m.lockedCollateral());
        require(hub.page(0, 32)[0].market == address(m) && hub.recent(CS50)[0].valueE8 == 0);
        require(hub.dueMask(friday - 300) == 1 && hub.dueMask(friday - 600) == 0);
        require(hub.dueMask(friday + 86400) == 0);
        vm.warp(clock + 541);
        vm.startPrank(bob);
        USDC.approve(address(m), 10e6);
        if (clock + 541 < friday - 900) yes += m.buy(0, 10e6, 1, clock + 700);
        vm.stopPrank();
        write(friday - 300, 1010e8);
        write(friday, 950e8);
        write(friday + 300, 1020e8);
        vm.expectRevert();
        hub.settle(m);
        vm.warp(friday + 541);
        require(hub.dueMask(friday + 900) == 0);
        vm.prank(address(0x1234));
        hub.settle(m);
        require(m.state() == T.State.RESOLVED_YES);
        vm.expectRevert();
        hub.settle(m);
        vm.prank(bob);
        require(m.redeem() == yes);
        vm.prank(alice);
        m.redeemPool();
        m.sweepDust();
        require(hub.totalExposure() == 0);
    }
}
