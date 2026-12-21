// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {ERC1155} from "@openzeppelin/contracts/token/ERC1155/ERC1155.sol";
import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {Base64} from "@openzeppelin/contracts/utils/Base64.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// One permanent, wallet-bound unlock per range. There is no admin mint,
/// expiry of ownership, metadata host, transfer, burn or upgrade path.
contract RangeFinishes is ERC1155, EIP712, ReentrancyGuard {
    string public constant name = "HyperStrike Range Finishes";
    uint256 public constant PRICE = 1 ether; // 1 native HYPE on HyperEVM
    uint256 public constant FAMILIES = 18;
    bytes32 private constant AWARD = keccak256("Award(address player,uint256 family,bytes32 run,uint256 deadline)");
    address public immutable verifier;
    address payable public immutable treasury;
    mapping(bytes32 => bool) public redeemed;
    // One mint per ID, with no transfer or burn path. Constant-time lookup for trades.
    mapping(address => uint256) public familyCount;

    error InvalidConfig();
    error WrongPrice();
    error InvalidFamily();
    error AlreadyOwned();
    error InvalidAward();
    error WalletBound();
    error PaymentFailed();

    event FamilyMinted(address indexed player, uint256 indexed family, bytes32 indexed run);

    constructor(address issuer, address payable recipient) ERC1155("") EIP712("HyperStrike Range Finishes", "1") {
        if (issuer == address(0) || recipient == address(0) || recipient == address(this)) revert InvalidConfig();
        verifier = issuer;
        treasury = recipient;
    }

    function mint(uint256 family, bytes32 run, uint256 deadline, bytes calldata signature)
        external
        payable
        nonReentrant
    {
        if (family == 0 || family > FAMILIES) revert InvalidFamily();
        if (msg.value != PRICE) revert WrongPrice();
        if (balanceOf(msg.sender, family) != 0) revert AlreadyOwned();
        if (deadline < block.timestamp || run == bytes32(0) || redeemed[run]) revert InvalidAward();
        bytes32 digest = _hashTypedDataV4(keccak256(abi.encode(AWARD, msg.sender, family, run, deadline)));
        if (ECDSA.recover(digest, signature) != verifier) revert InvalidAward();

        redeemed[run] = true;
        familyCount[msg.sender]++;
        _mint(msg.sender, family, 1, "");
        (bool paid,) = treasury.call{value: msg.value}("");
        if (!paid) revert PaymentFailed();
        emit FamilyMinted(msg.sender, family, run);
    }

    function _update(address from, address to, uint256[] memory ids, uint256[] memory values) internal override {
        if (from != address(0)) revert WalletBound();
        super._update(from, to, ids, values);
    }

    function uri(uint256 id) public pure override returns (string memory) {
        if (id == 0 || id > FAMILIES) revert InvalidFamily();
        string[18] memory titles = [
            "Molten Core",
            "Lapis",
            "Half-Life",
            "Rosso",
            "Afterglow",
            "Third Rail",
            "Riptide",
            "Test Pilot",
            "Saffron",
            "Frostbite",
            "Oxide",
            "Bullion",
            "Delft",
            "Quetzal",
            "Orchid",
            "Pressure",
            "Silver Screen",
            "Ticker Tape"
        ];
        string[18] memory colors = [
            "ff5414",
            "124b97",
            "a0fe22",
            "981e26",
            "ff429f",
            "ffbc22",
            "34dacf",
            "cedce8",
            "ff981f",
            "6da6cc",
            "d97532",
            "ffc553",
            "409bca",
            "115342",
            "fa94f5",
            "7be6ff",
            "680e26",
            "39f38c"
        ];
        string memory title = titles[id - 1];
        string memory svg = string.concat(
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400">',
            '<path fill="#101819" d="M0 0h640v400H0z"/><path fill="#',
            colors[id - 1],
            '" d="M0 0h640v36H0zM0 326l260-260h38L38 326zm70 0L330 66h38L108 326z"/>',
            '<g fill="white" font-family="monospace" text-anchor="end">',
            '<text x="605" y="126" font-size="21">HYPERSTRIKE / 08 OF 08</text>',
            '<text x="605" y="301" font-size="38">',
            title,
            "</text></g></svg>"
        );
        return string.concat(
            "data:application/json;base64,",
            Base64.encode(
                abi.encodePacked(
                    '{"name":"HyperStrike / ',
                    title,
                    '","description":"Wallet-bound finish family for the HyperStrike arsenal. Range qualification 8/8.",',
                    '"image":"data:image/svg+xml;base64,',
                    Base64.encode(bytes(svg)),
                    '"}'
                )
            )
        );
    }
}
