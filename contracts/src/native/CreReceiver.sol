// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {ProtocolAccess} from "./ProtocolAccess.sol";

/// A Chainlink CRE report receiver. The workflow's DON nodes agree on a value; the Keystone forwarder
/// verifies the DON's signatures and calls onReport. A receiver accepts reports only from the
/// configured forwarder, and only from the workflow owned by the configured address under the
/// configured name. Everything a protocol value depends on arrives this way: no key held by an
/// operator host can write one.
abstract contract CreReceiver {
    bytes4 private constant RECEIVER_INTERFACE = 0x805f2132; // IReceiver.onReport(bytes,bytes)
    ProtocolAccess public immutable access;
    /// Chainlink KeystoneForwarder for this chain: the only caller onReport accepts.
    address public forwarder;
    /// Address that owns the workflow in the CRE registry. Zero skips the check, which is only
    /// tolerable against a simulation forwarder: on a live forwarder any workflow could report.
    address public workflowOwner;
    /// First ten hex characters of sha256(workflow name), as ASCII. Zero accepts any name of the owner.
    bytes10 public workflowName;

    event WorkflowChanged(address forwarder, address workflowOwner, bytes10 workflowName);

    constructor(ProtocolAccess access_, address forwarder_, address owner_, bytes10 name_) {
        access = access_;
        _setWorkflow(forwarder_, owner_, name_);
    }

    /// Chainlink may redeploy its forwarder and the operator may move the workflow to another owner.
    function setWorkflow(address forwarder_, address owner_, bytes10 name_) external {
        require(access.hasRole(access.ORACLE_ADMIN_ROLE(), msg.sender), "role");
        _setWorkflow(forwarder_, owner_, name_);
    }

    function _setWorkflow(address forwarder_, address owner_, bytes10 name_) private {
        require(forwarder_ != address(0) && (name_ == bytes10(0) || owner_ != address(0)), "workflow");
        forwarder = forwarder_;
        workflowOwner = owner_;
        workflowName = name_;
        emit WorkflowChanged(forwarder_, owner_, name_);
    }

    /// metadata = workflowId (32) ‖ workflowName (10) ‖ workflowOwner (20) [‖ reportId (2)].
    function onReport(bytes calldata metadata, bytes calldata report) external {
        require(msg.sender == forwarder, "forwarder");
        bytes32 workflowId;
        if (metadata.length >= 62) {
            workflowId = bytes32(metadata[0:32]);
            require(
                (workflowOwner == address(0) || address(bytes20(metadata[42:62])) == workflowOwner)
                    && (workflowName == bytes10(0) || bytes10(metadata[32:42]) == workflowName),
                "workflow"
            );
        } else {
            require(workflowOwner == address(0), "metadata");
        }
        _receive(workflowId, report);
    }

    /// The forwarder does not bind a signed report to one receiver, so each receiver must refuse
    /// a report shaped for another.
    function _receive(bytes32 workflowId, bytes calldata report) internal virtual;

    function supportsInterface(bytes4 interfaceId) external pure returns (bool) {
        return interfaceId == RECEIVER_INTERFACE || interfaceId == 0x01ffc9a7;
    }
}
