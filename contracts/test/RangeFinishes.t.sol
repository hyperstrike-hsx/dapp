// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {RangeFinishes} from "../src/RangeFinishes.sol";

interface VmFinish {
    function deal(address, uint256) external;
    function prank(address) external;
    function expectRevert(bytes4) external;
    function warp(uint256) external;
    function chainId(uint256) external;
}

contract RangeFinishesTest {
    VmFinish constant vm = VmFinish(address(uint160(uint256(keccak256("hevm cheat code")))));
    address constant A = address(0xa11ce);
    address constant B = address(0xb0b);
    address payable constant TREASURY = payable(address(0xcafe));
    RangeFinishes collection;

    function setUp() public {
        vm.chainId(999);
        collection = new RangeFinishes(TREASURY);
        vm.deal(A, 100 ether);
        vm.deal(B, 100 ether);
    }

    function attempt(address player, uint256 family, uint256 price, bytes4 error) internal {
        if (error != bytes4(0)) vm.expectRevert(error);
        vm.prank(player);
        collection.mint{value: price}(family);
    }

    function testAllFamiliesPermanent() public {
        for (uint256 id = 1; id <= 22; id++) {
            attempt(A, id, 1 ether, 0);
            require(collection.familyCount(A) == id);
            require(bytes(collection.uri(id)).length > 100);
        }
        vm.warp(block.timestamp + 3650 days);
        for (uint256 id = 1; id <= 22; id++) {
            require(collection.balanceOf(A, id) == 1);
        }
        require(TREASURY.balance == 22 ether);
    }

    function testExactPaymentAndWalletBound() public {
        attempt(A, 1, 1 ether - 1, RangeFinishes.WrongPrice.selector);
        attempt(A, 1, 1 ether + 1, RangeFinishes.WrongPrice.selector);
        attempt(A, 1, 1 ether, 0);
        attempt(A, 1, 1 ether, RangeFinishes.AlreadyOwned.selector);
        vm.expectRevert(RangeFinishes.WalletBound.selector);
        vm.prank(A);
        collection.safeTransferFrom(A, B, 1, 1, "");
        require(collection.familyCount(A) == 1 && collection.familyCount(B) == 0);
        require(TREASURY.balance == 1 ether && collection.balanceOf(B, 1) == 0);
    }

    function testDirectMintIndependentWalletsAndBounds() public {
        attempt(A, 0, 1 ether, RangeFinishes.InvalidFamily.selector);
        attempt(A, 23, 1 ether, RangeFinishes.InvalidFamily.selector);
        attempt(A, 1, 1 ether, 0);
        attempt(B, 1, 1 ether, 0);
        require(collection.familyCount(A) == 1 && collection.familyCount(B) == 1);
        require(TREASURY.balance == 2 ether);
        vm.expectRevert(RangeFinishes.InvalidConfig.selector);
        new RangeFinishes(payable(address(0)));
    }

    function testTreasuryFailureRevertsMint() public {
        collection = new RangeFinishes(payable(address(this)));
        attempt(A, 1, 1 ether, RangeFinishes.PaymentFailed.selector);
        require(collection.familyCount(A) == 0 && collection.balanceOf(A, 1) == 0);
    }
}
