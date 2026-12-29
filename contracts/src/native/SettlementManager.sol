// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {ProtocolTypes as T} from "./ProtocolTypes.sol";
import {NativeBinaryMarket} from "./NativeBinaryMarket.sol";
import {IndexOracle} from "./IndexOracle.sol";
import {ProtocolAccess} from "./ProtocolAccess.sol";

abstract contract SettlementMath {
    IndexOracle public immutable oracle;

    constructor(IndexOracle o) {
        oracle = o;
    }
    /// The median of the usable observations within `radius` of `time`: one bad five-minute print
    /// cannot move the result. Each observation is itself the median across reporter hosts agreed
    /// by the Chainlink DON. An even count takes the mean of the two middle values.

    function windowValue(bytes32 indexId, uint64 time, uint64 radius)
        public
        view
        returns (bool usable, uint192 value)
    {
        // The last sample may land up to the oracle's publication window after its slot.
        if (block.timestamp < time + radius + oracle.PUBLICATION_WINDOW()) return (false, 0);
        uint192[] memory sorted = new uint192[](radius / 150 + 1);
        uint64 previousSequence;
        uint64 previousTime;
        uint256 count;
        for (uint64 ts = time - radius; ts <= time + radius; ts += 300) {
            T.Observation memory o = oracle.at(indexId, ts);
            if (o.valueE8 == 0 || o.confidenceBps < 8500 || oracle.registry().voided(indexId, ts)) {
                if (ts == time - radius || ts == time + radius) return (false, 0);
                continue;
            }
            if (o.sequence <= previousSequence || (count > 0 && ts - previousTime > radius)) return (false, 0);
            previousSequence = o.sequence;
            previousTime = ts;
            uint256 i = count++;
            for (; i > 0 && sorted[i - 1] > o.valueE8; i--) {
                sorted[i] = sorted[i - 1];
            }
            sorted[i] = o.valueE8;
        }
        if (count < 3) return (false, 0);
        return (
            true, count % 2 == 1 ? sorted[count / 2] : uint192((uint256(sorted[count / 2 - 1]) + sorted[count / 2]) / 2)
        );
    }

    function compute(NativeBinaryMarket m) public view returns (uint192 value, uint8 result) {
        require(address(m.settlement()) == address(this), "foreign market");
        T.Definition memory d = m.definition();
        (bool ok, uint192 v) = windowValue(d.indexId, d.resolutionTime, 300);
        if (!ok) (ok, v) = windowValue(d.indexId, d.resolutionTime, 900);
        // Last resort before INVALID: an hour either side, so a short oracle outage at the
        // resolution instant cannot by itself void every expiring market.
        if (!ok) (ok, v) = windowValue(d.indexId, d.resolutionTime, 3600);
        if (!ok) {
            require(block.timestamp >= d.resolutionTime + 1 days, "awaiting oracle");
            return (0, uint8(T.State.INVALID));
        }
        return (v, uint8(T.yes(d, v) ? T.State.RESOLVED_YES : T.State.RESOLVED_NO));
    }
}

contract SettlementManager is ReentrancyGuard, SettlementMath {
    ProtocolAccess public immutable access;
    address payable public immutable treasury;
    uint256 public constant CHALLENGE_WINDOW = 1 hours;
    uint256 public constant CHALLENGE_BOND = 0.1 ether;
    uint256 public constant ADJUDICATION_TIMEOUT = 3 days;

    struct Proposal {
        uint192 valueE8;
        uint64 proposedAt;
        uint8 result;
        bool challenged;
        address challenger;
        bytes32 evidenceHash;
    }

    mapping(address => Proposal) public proposals;
    mapping(address => uint256) public bondRefund;
    // One challenge per market: results are a deterministic function of oracle data, so repeated
    // challenges could only delay finality.
    mapping(address => uint64) public challengedAt;

    event Proposed(address indexed market, uint192 valueE8, uint8 result, uint64 proposedAt);
    event Challenged(address indexed market, address challenger, uint8 reason, bytes32 evidence);
    event Adjudicated(address indexed market, bool upheld, bytes32 report);
    event ChallengeExpired(address indexed market, address challenger);
    event Finalized(address indexed market, uint8 result);

    constructor(IndexOracle o, ProtocolAccess a, address payable t) SettlementMath(o) {
        require(t != address(0), "treasury");
        access = a;
        treasury = t;
    }

    function propose(NativeBinaryMarket market) external {
        require(proposals[address(market)].proposedAt == 0, "proposed");
        (uint192 value, uint8 result) = compute(market);
        proposals[address(market)] = Proposal(value, uint64(block.timestamp), result, false, address(0), 0);
        market.setState(T.State.PROPOSED);
        emit Proposed(address(market), value, result, uint64(block.timestamp));
    }

    function challenge(NativeBinaryMarket market, uint8 reason, bytes32 evidence) external payable {
        Proposal storage p = proposals[address(market)];
        require(
            p.proposedAt > 0 && !p.challenged && challengedAt[address(market)] == 0
                && block.timestamp < p.proposedAt + CHALLENGE_WINDOW && msg.value == CHALLENGE_BOND && reason < 5
                && evidence != bytes32(0),
            "challenge"
        );
        p.challenged = true;
        challengedAt[address(market)] = uint64(block.timestamp);
        p.challenger = msg.sender;
        p.evidenceHash = evidence;
        emit Challenged(address(market), msg.sender, reason, evidence);
    }

    function adjudicate(NativeBinaryMarket market, bool upheld, bytes32 report) external {
        require(access.hasRole(access.RESOLUTION_ROLE(), msg.sender) && report != bytes32(0), "role/report");
        Proposal storage p = proposals[address(market)];
        require(p.challenged, "no challenge");
        (uint192 value, uint8 result) = compute(market); // committee cannot choose a price
        p.valueE8 = value;
        p.result = result;
        p.challenged = false;
        p.proposedAt = uint64(block.timestamp);
        bondRefund[upheld ? p.challenger : treasury] += CHALLENGE_BOND;
        p.challenger = address(0);
        emit Adjudicated(address(market), upheld, report);
    }

    /// Liveness: an unadjudicated challenge lapses after ADJUDICATION_TIMEOUT; anyone may clear it.
    function expireChallenge(NativeBinaryMarket market) external {
        Proposal storage p = proposals[address(market)];
        require(
            p.challenged && block.timestamp >= uint256(challengedAt[address(market)]) + ADJUDICATION_TIMEOUT,
            "not expired"
        );
        (uint192 value, uint8 result) = compute(market);
        p.valueE8 = value;
        p.result = result;
        p.challenged = false;
        p.proposedAt = uint64(block.timestamp);
        bondRefund[treasury] += CHALLENGE_BOND;
        emit ChallengeExpired(address(market), p.challenger);
        p.challenger = address(0);
        emit Proposed(address(market), value, result, p.proposedAt);
    }

    function withdrawBond() external nonReentrant {
        uint256 amount = bondRefund[msg.sender];
        require(amount > 0, "empty");
        bondRefund[msg.sender] = 0;
        (bool ok,) = msg.sender.call{value: amount}("");
        require(ok, "refund");
    }

    function finalize(NativeBinaryMarket market) external {
        Proposal storage p = proposals[address(market)];
        require(
            p.proposedAt > 0 && !p.challenged && block.timestamp >= p.proposedAt + CHALLENGE_WINDOW, "challenge window"
        );
        (uint192 value, uint8 result) = compute(market);
        require(value == p.valueE8 && result == p.result, "re-proposal required");
        market.setState(T.State(result));
        emit Finalized(address(market), result);
    }

    function refresh(NativeBinaryMarket market) external {
        Proposal storage p = proposals[address(market)];
        require(p.proposedAt > 0 && !p.challenged && market.state() == T.State.PROPOSED, "proposal");
        (uint192 value, uint8 result) = compute(market);
        require(value != p.valueE8 || result != p.result, "unchanged");
        p.valueE8 = value;
        p.result = result;
        p.proposedAt = uint64(block.timestamp);
        emit Proposed(address(market), value, result, p.proposedAt);
    }
}
