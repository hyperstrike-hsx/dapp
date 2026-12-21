// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {RangeFinishes} from "../src/RangeFinishes.sol";

interface VmFinish {
    function addr(uint256) external returns (address);
    function sign(uint256, bytes32) external returns (uint8, bytes32, bytes32);
    function deal(address, uint256) external;
    function prank(address) external;
    function expectRevert(bytes4) external;
    function warp(uint256) external;
    function chainId(uint256) external;
}

contract RangeFinishesTest {
    VmFinish constant vm = VmFinish(address(uint160(uint256(keccak256("hevm cheat code")))));
    uint256 constant KEY = 123456;
    address constant A = address(0xa11ce);
    address constant B = address(0xb0b);
    address payable constant TREASURY = payable(address(0xcafe));
    bytes32 constant RUN = keccak256("test run");
    RangeFinishes collection;
    uint256 deadline;

    function setUp() public {
        vm.chainId(999);
        deadline = block.timestamp + 600;
        collection = new RangeFinishes(vm.addr(KEY), TREASURY);
        vm.deal(A, 100 ether);
        vm.deal(B, 100 ether);
    }

    function permit(address player, uint256 family, bytes32 run) internal returns (bytes memory) {
        bytes32 separator = keccak256(
            abi.encode(
                keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"),
                keccak256("HyperStrike Range Finishes"),
                keccak256("1"),
                uint256(999),
                address(collection)
            )
        );
        bytes32 hash = keccak256(
            abi.encode(
                keccak256("Award(address player,uint256 family,bytes32 run,uint256 deadline)"),
                player,
                family,
                run,
                deadline
            )
        );
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(KEY, keccak256(abi.encodePacked(hex"1901", separator, hash)));
        return abi.encodePacked(r, s, v);
    }

    function attempt(address player, uint256 family, bytes32 run, uint256 price, bytes memory sig, bytes4 error)
        internal
    {
        if (error != bytes4(0)) vm.expectRevert(error);
        vm.prank(player);
        collection.mint{value: price}(family, run, deadline, sig);
    }

    function testAllFamiliesPermanent() public {
        for (uint256 id = 1; id <= 18; id++) {
            attempt(A, id, bytes32(id), 1 ether, permit(A, id, bytes32(id)), 0);
            require(collection.familyCount(A) == id);
            require(bytes(collection.uri(id)).length > 100);
        }
        vm.warp(deadline + 3650 days);
        for (uint256 id = 1; id <= 18; id++) {
            require(collection.balanceOf(A, id) == 1);
        }
        require(TREASURY.balance == 18 ether);
    }

    function testExactPaymentAndWalletBound() public {
        bytes memory sig = permit(A, 1, RUN);
        attempt(A, 1, RUN, 1 ether - 1, sig, RangeFinishes.WrongPrice.selector);
        attempt(A, 1, RUN, 1 ether + 1, sig, RangeFinishes.WrongPrice.selector);
        attempt(A, 1, RUN, 1 ether, sig, 0);
        attempt(A, 1, RUN, 1 ether, sig, RangeFinishes.AlreadyOwned.selector);
        attempt(B, 1, RUN, 1 ether, permit(B, 1, RUN), RangeFinishes.InvalidAward.selector);
        vm.expectRevert(RangeFinishes.WalletBound.selector);
        vm.prank(A);
        collection.safeTransferFrom(A, B, 1, 1, "");
        require(collection.familyCount(A) == 1 && collection.familyCount(B) == 0);
        require(TREASURY.balance == 1 ether && collection.balanceOf(B, 1) == 0);
    }

    function testCredentialScope() public {
        bytes memory sig = permit(A, 1, RUN);
        attempt(A, 0, RUN, 1 ether, sig, RangeFinishes.InvalidFamily.selector);
        attempt(A, 19, RUN, 1 ether, sig, RangeFinishes.InvalidFamily.selector);
        attempt(B, 1, RUN, 1 ether, sig, RangeFinishes.InvalidAward.selector);
        attempt(A, 2, RUN, 1 ether, sig, RangeFinishes.InvalidAward.selector);
        attempt(A, 1, bytes32(uint256(7)), 1 ether, sig, RangeFinishes.InvalidAward.selector);
        vm.chainId(998);
        attempt(A, 1, RUN, 1 ether, sig, RangeFinishes.InvalidAward.selector);
        vm.chainId(999);
        vm.warp(deadline + 1);
        attempt(A, 1, RUN, 1 ether, sig, RangeFinishes.InvalidAward.selector);
        require(TREASURY.balance == 0 && !collection.redeemed(RUN));
    }

    function testTreasuryFailureRevertsMint() public {
        collection = new RangeFinishes(vm.addr(KEY), payable(address(this)));
        attempt(A, 1, RUN, 1 ether, permit(A, 1, RUN), RangeFinishes.PaymentFailed.selector);
        require(collection.familyCount(A) == 0);
        require(collection.balanceOf(A, 1) == 0 && !collection.redeemed(RUN));
    }
}
