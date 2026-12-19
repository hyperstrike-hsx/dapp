// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {ProtocolAccess} from "../src/native/ProtocolAccess.sol";
import {HsxV3Twap, IV3PoolOracle} from "../src/native/HsxV3Twap.sol";
import {HsxCreReference} from "../src/native/HsxCreReference.sol";
import {HsxPriceOracle, IHsxTwap} from "../src/native/HsxPriceOracle.sol";
import {ProtocolTypes as T} from "../src/native/ProtocolTypes.sol";
import {CreReport} from "./CreReport.sol";

interface VmPx {
    function warp(uint256) external;
    function addr(uint256) external returns (address);
    function etch(address, bytes calldata) external;
    function expectRevert() external;
    function expectRevert(bytes calldata) external;
    function prank(address) external;
}

contract Token18 is ERC20 {
    constructor(string memory s) ERC20(s, s) {}
}

contract MockV3Pool {
    address public token0;
    address public token1;
    int56 public perSecond;
    bool public old;

    constructor(address a, address b) {
        (token0, token1) = (a, b);
    }

    function set(int56 cumulativeDeltaOver1800, bool tooOld) external {
        perSecond = cumulativeDeltaOver1800;
        old = tooOld;
    }

    function observe(uint32[] calldata ago) external view returns (int56[] memory c, uint160[] memory l) {
        require(!old && ago.length == 2 && ago[0] == 1800 && ago[1] == 0, "OLD");
        c = new int56[](2);
        l = new uint160[](2);
        c[0] = 1_000_000;
        c[1] = 1_000_000 + perSecond;
    }
}

/// Stand-in for the HyperCore oracle read precompile: returns one stored word for any input.
contract MockOraclePx {
    uint256 public raw;

    function set(uint256 v) external {
        raw = v;
    }

    fallback(bytes calldata) external returns (bytes memory) {
        return abi.encode(raw);
    }
}

contract HsxPriceSourcesTest {
    VmPx vm = VmPx(address(uint160(uint256(keccak256("hevm cheat code")))));
    address constant PRECOMPILE = 0x0000000000000000000000000000000000000807;
    Token18 whype;
    Token18 hsx;
    MockV3Pool pool;
    HsxV3Twap twap;
    ProtocolAccess access;
    HsxCreReference ref;

    function setUp() public {
        vm.warp(1795263000);
        whype = new Token18("WHYPE");
        hsx = new Token18("HSX");
        pool = new MockV3Pool(address(whype), address(hsx));
        vm.etch(PRECOMPILE, address(new MockOraclePx()).code);
        MockOraclePx(PRECOMPILE).set(597120);
        twap = new HsxV3Twap(IV3PoolOracle(address(pool)), address(hsx), address(whype), 159, 1e4);
        access = new ProtocolAccess(address(this));
        // The test contract plays the Keystone forwarder.
        ref = new HsxCreReference(access, address(this), CreReport.OWNER, CreReport.NAME);
    }

    function testTickMathMatchesUniswapReferenceValues() public view {
        require(twap.getSqrtRatioAtTick(0) == 79228162514264337593543950336, "tick 0");
        require(twap.getSqrtRatioAtTick(-887272) == 4295128739, "min");
        require(twap.getSqrtRatioAtTick(887272) == 1461446703485210103287273052203988822378723970342, "max");
        // Live pool at fork time: tick 149686 <-> sqrtPriceX96 1.4097e32 (same tick bucket).
        uint256 live = 140970247759676520281042271956412;
        require(twap.getSqrtRatioAtTick(149686) <= live && twap.getSqrtRatioAtTick(149687) > live, "live tick");
    }

    function testLiveNumbersGiveExpectedUsdPrice() public {
        pool.set(int56(149686) * 1800, false);
        require(twap.meanTick() == 149686, "mean tick");
        (uint192 usdE8, uint64 at_) = twap.consult();
        // $59.712 per HYPE / ~3.166M HSX per HYPE = ~$0.0000189
        require(usdE8 >= 1880 && usdE8 <= 1892 && at_ == block.timestamp, "live HSX price");
    }

    function testNegativeMeanTickRoundsDownAndOrderIsRespected() public {
        MockV3Pool flipped = new MockV3Pool(address(hsx), address(whype));
        HsxV3Twap t = new HsxV3Twap(IV3PoolOracle(address(flipped)), address(hsx), address(whype), 159, 1e4);
        flipped.set(-int56(149686) * 1800 - 1, false);
        require(t.meanTick() == -149687, "floor");
        flipped.set(-int56(149686) * 1800, false);
        (uint192 a,) = t.consult();
        pool.set(int56(149686) * 1800, false);
        (uint192 b,) = twap.consult();
        require(a >= b - 1 && a <= b + 1, "token order symmetric");
    }

    function testRejectsBadPrecompileShortHistoryAndForeignPool() public {
        pool.set(int56(149686) * 1800, false);
        MockOraclePx(PRECOMPILE).set(0);
        vm.expectRevert();
        twap.consult();
        vm.etch(PRECOMPILE, hex"");
        vm.expectRevert(); // empty return data from a missing precompile
        twap.consult();
        vm.etch(PRECOMPILE, address(new MockOraclePx()).code);
        MockOraclePx(PRECOMPILE).set(597120);
        pool.set(int56(149686) * 1800, true);
        vm.expectRevert();
        twap.consult();
        Token18 other = new Token18("X");
        vm.expectRevert();
        new HsxV3Twap(IV3PoolOracle(address(pool)), address(hsx), address(other), 159, 1e4);
    }

    function report(uint192 usdE8, uint64 observedAt) private {
        ref.onReport(CreReport.metadata(), CreReport.hsx(usdE8, observedAt));
    }

    function testCreReferenceAcceptsOnlyItsWorkflowFreshAndInOrder() public {
        uint64 t0 = 1795263000; // explicit clock: via-IR may cache block.timestamp across warps
        bytes memory good = CreReport.hsx(1886, t0);
        vm.prank(address(0xBAD));
        vm.expectRevert(bytes("forwarder"));
        ref.onReport(CreReport.metadata(), good);
        vm.expectRevert(bytes("workflow")); // another owner's workflow
        ref.onReport(CreReport.metadata(address(0xBAD), CreReport.NAME), good);
        vm.expectRevert(bytes("workflow")); // the owner's other workflow
        ref.onReport(CreReport.metadata(CreReport.OWNER, bytes10("0000000000")), good);
        vm.expectRevert(bytes("metadata"));
        ref.onReport("", good);
        // An index report signed by the same workflow cannot be routed here.
        T.Observation memory o = T.Observation(keccak256("HS-CS50"), bytes32(uint256(1)), t0, 1886, 9600, bytes32(uint256(2)), bytes32(uint256(3)), 1);
        vm.expectRevert(bytes("report"));
        ref.onReport(CreReport.metadata(), CreReport.single(o));
        report(1886, t0);
        (uint192 v, uint64 t) = ref.consult();
        require(v == 1886 && t == t0, "latest");
        vm.expectRevert(bytes("replay"));
        report(1890, t0);
        vm.warp(t0 + 300);
        vm.expectRevert(bytes("value/freshness"));
        report(1900, t0 + 300 - 241);
        vm.expectRevert(bytes("value/freshness"));
        report(0, t0 + 300);
        vm.expectRevert(bytes("value/freshness")); // not yet observed
        report(1900, t0 + 301);
        report(1900, t0 + 300 - 240);
        report(1900, t0 + 300);
        (v, t) = ref.consult();
        require(v == 1900 && t == t0 + 300, "advanced");
    }

    function testOnlyTheOracleAdminMovesTheWorkflow() public {
        vm.expectRevert(bytes("role"));
        ref.setWorkflow(address(0xF0), address(0xC0), bytes10("abcdefabcd"));
        access.grantRole(access.ORACLE_ADMIN_ROLE(), address(this));
        vm.expectRevert(bytes("workflow")); // a name without an owner
        ref.setWorkflow(address(0xF0), address(0), bytes10("abcdefabcd"));
        ref.setWorkflow(address(0xF0), address(0xC0), bytes10("abcdefabcd"));
        require(ref.forwarder() == address(0xF0) && ref.workflowOwner() == address(0xC0), "moved");
        vm.expectRevert(bytes("forwarder")); // the old forwarder is no longer accepted
        report(1886, 1795263000);
    }

    function testCombinedOracleUsesConservativePriceAndRejectsDeviation() public {
        pool.set(int56(149686) * 1800, false);
        HsxPriceOracle prices = new HsxPriceOracle(access, twap, IHsxTwap(address(ref)));
        vm.expectRevert(); // reference never published
        prices.price();
        uint64 t0 = 1795263000;
        report(1950, t0);
        (uint192 p,) = prices.price();
        (uint192 t,) = twap.consult();
        require(p == t && p < 1950, "min of sources");
        vm.warp(t0 + 60);
        report(2500, t0 + 60);
        vm.expectRevert(); // >10% apart
        prices.price();
        vm.warp(t0 + 61);
        report(1900, t0 + 61);
        prices.price();
        vm.warp(t0 + 61 + 16 minutes);
        vm.expectRevert(); // stale reference
        prices.price();
    }
}
