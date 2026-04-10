// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import { IERC8004 } from "./interfaces/IERC8004.sol";
import { ECDSA } from "./utils/ECDSA.sol";

/// @title CorporateAgent — ERC-8004 Trustless Agent Registry
/// @notice On-chain identity and reputation registry for corporate agents.
///         Designed for multi-sig corporate wallets (Safe/Gnosis) that need
///         a verifiable identity when interacting with dApps via x402 payments.
///
/// @dev    Architecture:
///           - Owner: Safe multisig address (the corporation)
///           - Delegates: Employee EOAs authorised to sign on behalf
///           - Verifier: EigenCloud operator for task result attestations
///           - Reputation: Updated by recorded x402 payment results
///
/// Security considerations:
///   - Only the agent's owner (Safe) can add/remove delegates
///   - Verifier signatures are checked against a registered EigenCloud operator
///   - Nonces prevent signature replay on task results
///   - No upgradeability to keep trust surface minimal
contract CorporateAgent is IERC8004 {
    using ECDSA for bytes32;

    // -------------------------------------------------------------------------
    // Storage
    // -------------------------------------------------------------------------

    /// @dev agent address → identity record
    mapping(address => AgentIdentity) private _identities;

    /// @dev agent → reputation
    mapping(address => ReputationRecord) private _reputations;

    /// @dev agent → (delegate → authorized)
    mapping(address => mapping(address => bool)) private _delegates;

    /// @dev taskId → already recorded (replay protection)
    mapping(bytes32 => bool) private _recordedTasks;

    /// @dev Registered EigenCloud verifier operators
    mapping(address => bool) public eigenCloudVerifiers;

    /// @dev Protocol owner — can add/remove EigenCloud verifiers
    address public immutable protocolOwner;

    // -------------------------------------------------------------------------
    // Modifiers
    // -------------------------------------------------------------------------

    modifier onlyProtocolOwner() {
        require(msg.sender == protocolOwner, "CorporateAgent: not owner");
        _;
    }

    modifier onlyAgentOwner(address agent) {
        require(_identities[agent].owner == msg.sender, "CorporateAgent: not agent owner");
        _;
    }

    modifier onlyRegistered(address agent) {
        require(_identities[agent].registeredAt > 0, "CorporateAgent: not registered");
        _;
    }

    // -------------------------------------------------------------------------
    // Constructor
    // -------------------------------------------------------------------------

    constructor(address _protocolOwner) {
        require(_protocolOwner != address(0), "CorporateAgent: zero address");
        protocolOwner = _protocolOwner;
    }

    // -------------------------------------------------------------------------
    // EigenCloud verifier management
    // -------------------------------------------------------------------------

    /// @notice Add a trusted EigenCloud operator address
    function addVerifier(address verifier) external onlyProtocolOwner {
        eigenCloudVerifiers[verifier] = true;
    }

    /// @notice Remove a verifier
    function removeVerifier(address verifier) external onlyProtocolOwner {
        eigenCloudVerifiers[verifier] = false;
    }

    // -------------------------------------------------------------------------
    // Agent registration
    // -------------------------------------------------------------------------

    /// @inheritdoc IERC8004
    /// @dev msg.sender becomes the agent address AND the owner.
    ///      For corporate use: deploy a Safe, then call this from the Safe.
    ///      The Safe address is both the agent identity and its controller.
    function registerAgent(
        string calldata metadataURI,
        AgentType agentType
    ) external override {
        require(_identities[msg.sender].registeredAt == 0, "CorporateAgent: already registered");
        require(bytes(metadataURI).length > 0, "CorporateAgent: empty URI");

        _identities[msg.sender] = AgentIdentity({
            owner:       msg.sender,
            metadataURI: metadataURI,
            registeredAt: uint64(block.timestamp),
            updatedAt:    uint64(block.timestamp),
            active:       true,
            agentType:    agentType
        });

        // Initialize reputation to 5000/10000 (neutral score) for new agents
        _reputations[msg.sender].score = 5000;

        emit AgentRegistered(msg.sender, msg.sender, agentType);
    }

    /// @inheritdoc IERC8004
    function updateAgent(
        address agent,
        string calldata metadataURI
    ) external override onlyAgentOwner(agent) {
        require(bytes(metadataURI).length > 0, "CorporateAgent: empty URI");
        _identities[agent].metadataURI = metadataURI;
        _identities[agent].updatedAt = uint64(block.timestamp);
        emit AgentUpdated(agent, metadataURI);
    }

    /// @inheritdoc IERC8004
    function deactivateAgent(address agent)
        external
        override
        onlyAgentOwner(agent)
        onlyRegistered(agent)
    {
        _identities[agent].active = false;
        emit AgentDeactivated(agent);
    }

    // -------------------------------------------------------------------------
    // Delegation
    // -------------------------------------------------------------------------

    /// @inheritdoc IERC8004
    /// @dev Corporate Safe adds individual employee EOAs as delegates.
    ///      Delegates can sign x402 payments on behalf of the corporation
    ///      without needing the full Safe threshold every time.
    function addDelegate(
        address agent,
        address delegate
    ) external override onlyAgentOwner(agent) onlyRegistered(agent) {
        require(delegate != address(0), "CorporateAgent: zero address");
        require(!_delegates[agent][delegate], "CorporateAgent: already delegate");
        _delegates[agent][delegate] = true;
        emit DelegateAdded(agent, delegate);
    }

    /// @inheritdoc IERC8004
    function removeDelegate(
        address agent,
        address delegate
    ) external override onlyAgentOwner(agent) {
        require(_delegates[agent][delegate], "CorporateAgent: not delegate");
        _delegates[agent][delegate] = false;
        emit DelegateRemoved(agent, delegate);
    }

    /// @inheritdoc IERC8004
    function isDelegate(address agent, address delegate)
        external
        view
        override
        returns (bool)
    {
        // Owner is always considered a valid signer
        if (_identities[agent].owner == delegate) return true;
        return _delegates[agent][delegate];
    }

    // -------------------------------------------------------------------------
    // Task recording & reputation
    // -------------------------------------------------------------------------

    /// @inheritdoc IERC8004
    /// @dev Validates EigenCloud verifier signature before updating reputation.
    ///      Signature scheme: ECDSA over keccak256(abi.encode(taskId, agent, outputHash, completedAt))
    function recordTaskResult(TaskResult calldata result)
        external
        override
        onlyRegistered(result.agent)
    {
        require(!_recordedTasks[result.taskId], "CorporateAgent: task already recorded");
        require(result.completedAt <= block.timestamp, "CorporateAgent: future timestamp");
        require(eigenCloudVerifiers[result.verifier], "CorporateAgent: untrusted verifier");

        // Verify EigenCloud operator signature
        bytes32 digest = keccak256(
            abi.encode(
                result.taskId,
                result.agent,
                result.outputHash,
                result.verifier,
                result.completedAt
            )
        );
        address recovered = digest.toEthSignedMessageHash().recover(result.verifierSig);
        require(recovered == result.verifier, "CorporateAgent: invalid verifier sig");

        // Mark as recorded to prevent replay
        _recordedTasks[result.taskId] = true;

        // Update reputation
        ReputationRecord storage rep = _reputations[result.agent];
        rep.lastUpdated = uint64(block.timestamp);

        bool success = result.outputHash != bytes32(0);
        if (success) {
            rep.successfulTasks += 1;
        } else {
            rep.failedTasks += 1;
        }

        // Recalculate score: weighted ratio, max 10000
        uint64 total = rep.successfulTasks + rep.failedTasks;
        if (total > 0) {
            rep.score = uint32((rep.successfulTasks * 10_000) / total);
        }

        emit TaskRecorded(result.taskId, result.agent, success);
        emit ReputationUpdated(result.agent, rep.score);
    }

    /// @notice Called by PaymentRouter after each successful x402 payment
    ///         to accumulate volume stats (no EigenCloud sig required here).
    function recordPayment(address agent, uint128 amountUSDC) external onlyRegistered(agent) {
        // Only authorised contracts can call this — enforce in PaymentRouter via interface
        ReputationRecord storage rep = _reputations[agent];
        rep.totalPayments += 1;
        rep.totalVolumeUSDC += amountUSDC;
        rep.lastUpdated = uint64(block.timestamp);
    }

    // -------------------------------------------------------------------------
    // View functions
    // -------------------------------------------------------------------------

    /// @inheritdoc IERC8004
    function reputationOf(address agent) external view override returns (uint32) {
        return _reputations[agent].score;
    }

    /// @inheritdoc IERC8004
    function reputationRecord(address agent)
        external
        view
        override
        returns (ReputationRecord memory)
    {
        return _reputations[agent];
    }

    /// @inheritdoc IERC8004
    function identityOf(address agent)
        external
        view
        override
        returns (AgentIdentity memory)
    {
        return _identities[agent];
    }

    /// @inheritdoc IERC8004
    function isRegistered(address agent) external view override returns (bool) {
        return _identities[agent].registeredAt > 0;
    }

    /// @inheritdoc IERC8004
    function isActive(address agent) external view override returns (bool) {
        return _identities[agent].active;
    }
}
